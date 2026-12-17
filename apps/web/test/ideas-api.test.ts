/** docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md AC-1 to AC-6: Idea Lab on the test database. Needs TEST_DATABASE_URL (not run in the pure suite). */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { adminGetIdea, adminListIdeas, adminSetIdeaHidden, adminSetIdeaStatus, createIdea, getIdea, listIdeas, mergeIdeas, similarIdeasFor, unvoteIdea, voteIdea } from '@/lib/domain/ideas';
import { person, goodIdea } from './helpers/feedbackFixture';

let asha: Ctx, ravi: Ctx, meena: Ctx, admin: Ctx, otherTenant: Ctx;
const list = (c: Ctx, over = {}) => listIdeas(c, { sort: 'new', mine: false, page: 1, ...over } as Parameters<typeof listIdeas>[1]);

beforeAll(async () => {
  asha = await person('ideas.asha'); ravi = await person('ideas.ravi'); meena = await person('ideas.meena', { birthYear: 2010 }); admin = await person('ideas.admin', { admin: true });
  const t = await prisma.tenant.create({ data: { name: 'Ideas Other', slug: 'ideas-other', code: 'IDEOTH', type: 'company', status: 'active' } });
  otherTenant = { ...ravi, tenantId: t.id, tenantSlug: t.slug, tenantName: t.name };
});

describe('submitting an idea', () => {
  it('AC-1: saves the idea, the first event and the author’s cohort; the author sees "You"', async () => {
    const r = await createIdea(asha, goodIdea('Dark mode for lessons'));
    expect(r.idea).toMatchObject({ title: 'Dark mode for lessons', status: 'new', mine: true, author: 'You', voteCount: 0, canVote: false });
    expect(await prisma.ideaStatusEvent.count({ where: { ideaId: r.idea.id, toStatus: 'new' } })).toBe(1);
  });
  it('AC-11: emails and phone numbers in the text are replaced before saving, and the reply says so', async () => {
    const r = await createIdea(asha, goodIdea('Reach me at asha@example.com', { body: 'Call 9876543210 or mail asha@example.com about this idea please.' }));
    expect(r.redacted).toBe(true);
    const row = await prisma.idea.findUniqueOrThrow({ where: { id: r.idea.id } });
    expect(row.title + row.body).not.toMatch(/asha@example\.com|9876543210/);
  });
  it('AC-11: a title or description that is too short is refused, and the same title twice in a day is a conflict', async () => {
    await expect(createIdea(asha, goodIdea('abc'))).rejects.toMatchObject({ status: 400 });
    await expect(createIdea(asha, { ...goodIdea('A fine title here'), body: 'short' })).rejects.toMatchObject({ status: 400 });
    await createIdea(asha, goodIdea('Same title twice'));
    await expect(createIdea(asha, goodIdea('same TITLE twice'))).rejects.toMatchObject({ status: 409 });
  });
  it('AC-5: a similar title finds the existing idea', async () => {
    await createIdea(ravi, goodIdea('Add a certificate download button'));
    const s = await similarIdeasFor(asha, 'Certificate download');
    expect(s.similar.map(x => x.title)).toContain('Add a certificate download button');
    expect((await similarIdeasFor(asha, 'quantum telescope')).similar).toEqual([]);
  });
});

describe('voting', () => {
  it('AC-2: a vote counts once, the author cannot vote, and the count equals the vote rows', async () => {
    const { idea } = await createIdea(asha, goodIdea('Voting test idea one'));
    await expect(voteIdea(asha, idea.id)).rejects.toMatchObject({ status: 400 });
    expect(await voteIdea(ravi, idea.id)).toEqual({ voted: true, voteCount: 1 });
    expect(await voteIdea(ravi, idea.id)).toEqual({ voted: true, voteCount: 1 }); // second tap changes nothing
    expect(await voteIdea(meena, idea.id)).toMatchObject({ voteCount: 2 });
    expect(await unvoteIdea(ravi, idea.id)).toEqual({ voted: false, voteCount: 1 });
    expect(await unvoteIdea(ravi, idea.id)).toEqual({ voted: false, voteCount: 1 }); // nothing to remove
    const row = await prisma.idea.findUniqueOrThrow({ where: { id: idea.id } });
    expect(row.voteCount).toBe(await prisma.ideaVote.count({ where: { ideaId: idea.id } }));
  });
  it('AC-2: ten votes at the same moment make ten votes, not more or fewer', async () => {
    const { idea } = await createIdea(asha, goodIdea('Voting test idea concurrent'));
    const voters = await Promise.all(Array.from({ length: 10 }, (_, i) => person(`ideas.v${i}`)));
    await Promise.all(voters.flatMap(v => [voteIdea(v, idea.id), voteIdea(v, idea.id)])); // every voter taps twice
    const row = await prisma.idea.findUniqueOrThrow({ where: { id: idea.id } });
    expect(row.voteCount).toBe(10);
    expect(await prisma.ideaVote.count({ where: { ideaId: idea.id } })).toBe(10);
  });
  it('AC-2: a shipped idea closes for votes', async () => {
    const { idea } = await createIdea(asha, goodIdea('Voting closes when shipped'));
    await adminSetIdeaStatus(admin, idea.id, { status: 'shipped', shippedNote: 'Live now' });
    await expect(voteIdea(ravi, idea.id)).rejects.toMatchObject({ status: 400 });
  });
});

describe('what a learner may see', () => {
  it('AC-6: a minor or private author is "A learner"; a public adult shows by name; admins see real names', async () => {
    const m = await createIdea(meena, goodIdea('Idea from a minor learner'));
    const seen = (await list(ravi, { q: 'minor learner' })).ideas.find(i => i.id === m.idea.id)!;
    expect(seen.author).toBe('A learner');
    const adm = (await adminListIdeas(admin, { sort: 'new', mine: false, page: 1, q: 'minor learner' } as Parameters<typeof adminListIdeas>[1])).ideas.find(i => i.id === m.idea.id)!;
    expect(adm.author).toBe('FB ideas.meena');
  });
  it('AC-6: the learner list carries no internal field and no voter list', async () => {
    const json = JSON.stringify((await list(ravi)).ideas);
    for (const k of ['authorId', 'cohortId', 'tenantId', 'votes', 'userId', '@test.in']) expect(json).not.toContain(k);
  });
  it('AC-3: a declined idea is shown to its author and staff only, with its reason', async () => {
    const { idea } = await createIdea(asha, goodIdea('Idea that will be declined'));
    await expect(adminSetIdeaStatus(admin, idea.id, { status: 'declined' })).rejects.toMatchObject({ status: 400 }); // a reason is needed
    await adminSetIdeaStatus(admin, idea.id, { status: 'declined', reason: 'Out of scope this year' });
    expect((await list(ravi)).ideas.some(i => i.id === idea.id)).toBe(false);
    await expect(getIdea(ravi, idea.id)).rejects.toMatchObject({ status: 404 });
    expect((await list(asha)).ideas.find(i => i.id === idea.id)).toMatchObject({ status: 'declined', declineReason: 'Out of scope this year' });
  });
  it('AC-10: another institution never sees these ideas, in lists, by id, or when voting', async () => {
    const { idea } = await createIdea(asha, goodIdea('Visible only in its own institution'));
    expect((await list(otherTenant)).ideas.some(i => i.id === idea.id)).toBe(false);
    await expect(getIdea(otherTenant, idea.id)).rejects.toMatchObject({ status: 404 });
    await expect(voteIdea(otherTenant, idea.id)).rejects.toMatchObject({ status: 404 });
    await expect(adminSetIdeaStatus({ ...admin, tenantId: otherTenant.tenantId }, idea.id, { status: 'planned' })).rejects.toMatchObject({ status: 404 });
  });
  it('a learner cannot use the admin functions', async () => {
    await expect(adminListIdeas(ravi, { sort: 'new', mine: false, page: 1 } as Parameters<typeof adminListIdeas>[1])).rejects.toMatchObject({ status: 403 });
    await expect(adminSetIdeaStatus(ravi, 'x', { status: 'planned' })).rejects.toMatchObject({ status: 403 });
    await expect(mergeIdeas(ravi, 'a', 'b')).rejects.toMatchObject({ status: 403 });
  });
});

describe('triage', () => {
  it('AC-3: a status move is recorded with its history, notifies the author, and an illegal move is refused', async () => {
    const { idea } = await createIdea(asha, goodIdea('Triage walk through idea'));
    await adminSetIdeaStatus(admin, idea.id, { status: 'under_review' });
    await adminSetIdeaStatus(admin, idea.id, { status: 'planned', publicNote: 'Coming in January' });
    const g = await getIdea(ravi, idea.id) as { idea: { status: string; publicNote: string | null }; history: { to: string }[] };
    expect(g.idea).toMatchObject({ status: 'planned', publicNote: 'Coming in January' });
    expect(g.history.map(h => h.to)).toEqual(['new', 'under_review', 'planned']);
    expect(await prisma.notification.count({ where: { userId: asha.userId, template: 'idea_status' } })).toBeGreaterThanOrEqual(2);
    await adminSetIdeaStatus(admin, idea.id, { status: 'shipped' });
    await expect(adminSetIdeaStatus(admin, idea.id, { status: 'new' as never })).rejects.toBeTruthy(); // nothing leaves Shipped
    await expect(adminSetIdeaStatus(admin, idea.id, { status: 'planned' })).rejects.toMatchObject({ status: 400 });
  });
  it('AC-4: merging moves the votes once, skips the survivor’s own author, keeps counts equal to rows, and follows chains', async () => {
    const a = (await createIdea(asha, goodIdea('Merge survivor idea'))).idea;
    const b = (await createIdea(ravi, goodIdea('Merge duplicate idea'))).idea;
    const c = (await createIdea(meena, goodIdea('Merge third duplicate'))).idea;
    const v1 = await person('ideas.mv1'), v2 = await person('ideas.mv2');
    await voteIdea(v1, b.id); await voteIdea(v2, b.id); await voteIdea(asha, b.id); // asha is the survivor's author: her vote is not copied
    await voteIdea(v1, a.id); // already on the survivor: not doubled
    await mergeIdeas(admin, b.id, a.id);
    const A = await prisma.idea.findUniqueOrThrow({ where: { id: a.id } });
    expect(A.voteCount).toBe(2); // v1 (already there) + v2
    expect(await prisma.ideaVote.count({ where: { ideaId: a.id, userId: asha.userId } })).toBe(0); // the survivor's author never gets a vote on her own idea
    expect(await prisma.ideaVote.count({ where: { ideaId: a.id } })).toBe(2);
    expect(await getIdea(ravi, b.id)).toEqual({ redirectTo: a.id });
    expect((await list(ravi)).ideas.some(i => i.id === b.id)).toBe(false);
    await expect(voteIdea(v1, b.id)).rejects.toMatchObject({ status: 400 });
    await mergeIdeas(admin, c.id, b.id); // into an idea that was merged: goes to the survivor
    expect(await getIdea(ravi, c.id)).toEqual({ redirectTo: a.id });
    await expect(mergeIdeas(admin, a.id, c.id)).rejects.toMatchObject({ status: 400 }); // a loop
    await expect(mergeIdeas(admin, a.id, a.id)).rejects.toMatchObject({ status: 400 });
    const detail = await adminGetIdea(admin, a.id);
    expect(detail.mergedIdeas.map(m => m.id).sort()).toEqual([b.id, c.id].sort());
  });
});

describe('Reviewer fixes M4, M7, L8: other institutions, hidden ideas, the similar pool', () => {
  it('M4: child tables have no institution column, so voting, unvoting and merging load the idea with the caller\'s institution first', async () => {
    const home = (await createIdea(asha, goodIdea('Home institution idea one'))).idea;
    const home2 = (await createIdea(ravi, goodIdea('Home institution idea two'))).idea;
    const away = (await createIdea(otherTenant, goodIdea('Away institution idea one'))).idea;
    const adminAway = { ...admin, tenantId: otherTenant.tenantId, tenantSlug: otherTenant.tenantSlug, tenantName: otherTenant.tenantName };
    await voteIdea(meena, home.id);
    const votes = () => prisma.ideaVote.count({ where: { ideaId: { in: [home.id, home2.id, away.id] } } });
    const before = await votes();
    await expect(voteIdea(otherTenant, home.id)).rejects.toMatchObject({ status: 404 });
    await expect(unvoteIdea(otherTenant, home.id)).rejects.toMatchObject({ status: 404 });
    await expect(mergeIdeas(adminAway, home2.id, away.id)).rejects.toMatchObject({ status: 404 }); // "from" belongs to another institution
    await expect(mergeIdeas(admin, home2.id, away.id)).rejects.toMatchObject({ status: 404 }); // "into" belongs to another institution
    await expect(mergeIdeas(admin, away.id, home2.id)).rejects.toMatchObject({ status: 404 });
    expect(await votes()).toBe(before);
    expect((await prisma.idea.findUniqueOrThrow({ where: { id: home.id } })).voteCount).toBe(1);
    expect(await prisma.idea.findMany({ where: { id: { in: [home.id, home2.id, away.id] }, mergedIntoId: { not: null } } })).toHaveLength(0);
  });
  it('M7: a hidden idea is gone from every learner query, even its author\'s, and staff can still see and restore it', async () => {
    const { idea } = await createIdea(asha, goodIdea('Idea an admin will hide'));
    await voteIdea(ravi, idea.id);
    await expect(adminSetIdeaHidden(ravi, idea.id, true)).rejects.toMatchObject({ status: 403 });
    expect(await adminSetIdeaHidden(admin, idea.id, true)).toMatchObject({ ok: true, hidden: true });
    for (const who of [asha, ravi]) {
      expect((await list(who)).ideas.some(i => i.id === idea.id)).toBe(false);
      await expect(getIdea(who, idea.id)).rejects.toMatchObject({ status: 404 });
    }
    expect((await list(asha, { mine: true })).ideas.some(i => i.id === idea.id)).toBe(false);
    await expect(voteIdea(meena, idea.id)).rejects.toMatchObject({ status: 404 });
    await expect(unvoteIdea(ravi, idea.id)).rejects.toMatchObject({ status: 404 });
    expect((await similarIdeasFor(asha, 'Idea an admin will hide')).similar.some(s => s.id === idea.id)).toBe(false);
    expect((await adminGetIdea(admin, idea.id)).idea).toMatchObject({ hidden: true });
    await expect(adminSetIdeaHidden({ ...admin, tenantId: otherTenant.tenantId }, idea.id, false)).rejects.toMatchObject({ status: 404 });
    expect(await adminSetIdeaHidden(admin, idea.id, false)).toMatchObject({ ok: true, hidden: false });
    expect((await list(ravi)).ideas.some(i => i.id === idea.id)).toBe(true);
    const actions = (await prisma.auditLog.findMany({ where: { resourceType: 'Idea', resourceId: idea.id }, select: { action: true } })).map(a => a.action);
    expect(actions).toEqual(expect.arrayContaining(['idea.hide', 'idea.unhide']));
  });
  it('M7: a hidden idea cannot be the target of a merge', async () => {
    const a = (await createIdea(asha, goodIdea('Hidden merge target idea'))).idea, b = (await createIdea(ravi, goodIdea('Merge into hidden one'))).idea;
    await adminSetIdeaHidden(admin, a.id, true);
    await expect(mergeIdeas(admin, b.id, a.id)).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/hidden/) }); // staff can see hidden ideas, so they get the reason, not a 404
  });
  it('M7: the reason for a decline is not shown to the rest of the institution after the idea is looked at again', async () => {
    const { idea } = await createIdea(asha, goodIdea('Idea declined then reopened'));
    await adminSetIdeaStatus(admin, idea.id, { status: 'declined', reason: 'PRIVATE-REASON-TEXT' });
    await adminSetIdeaStatus(admin, idea.id, { status: 'under_review' });
    const seen = async (c: Ctx) => JSON.stringify(await getIdea(c, idea.id));
    expect(await seen(ravi)).not.toMatch(/PRIVATE-REASON-TEXT/);
    expect(await seen(asha)).toMatch(/PRIVATE-REASON-TEXT/);
    expect(await seen(admin)).toMatch(/PRIVATE-REASON-TEXT/);
  });
  it('L8: a declined idea is left out of the similar-ideas check', async () => {
    const live = (await createIdea(asha, goodIdea('Offline lesson downloads please'))).idea;
    const gone = (await createIdea(asha, goodIdea('Offline lesson downloads wanted'))).idea;
    await adminSetIdeaStatus(admin, gone.id, { status: 'declined', reason: 'Not now' });
    const ids = (await similarIdeasFor(ravi, 'Offline lesson downloads')).similar.map(s => s.id);
    expect(ids).toContain(live.id);
    expect(ids).not.toContain(gone.id);
    expect((await similarIdeasFor(asha, 'Offline lesson downloads')).similar.map(s => s.id)).not.toContain(gone.id); // not even the author's own declined idea
  });
});

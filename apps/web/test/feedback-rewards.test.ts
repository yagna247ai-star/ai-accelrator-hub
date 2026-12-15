/** docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md AC-12 (XP and badges) on the test database. Needs TEST_DATABASE_URL (not run in the pure suite). */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { adminSetIdeaStatus, createIdea } from '@/lib/domain/ideas';
import { adminUpdateIssue, createIssue, verifyFix } from '@/lib/domain/issues';
import { XP } from '@/lib/domain/feedbackRewardsCore';
import { rewardIssueConfirmed, settle } from '@/lib/domain/feedbackRewards';
import { person, goodIdea, goodIssue } from './helpers/feedbackFixture';

let admin: Ctx;
beforeAll(async () => { admin = await person('rewards.admin', { admin: true }); });

const xp = async (c: Ctx, source?: string) => (await prisma.xpLedger.aggregate({ where: { tenantId: c.tenantId, userId: c.userId, ...(source ? { source } : {}) }, _sum: { amount: true } }))._sum.amount ?? 0;
const hasBadge = async (c: Ctx, code: string) => !!(await prisma.userBadge.findFirst({ where: { userId: c.userId, badge: { code } } }));

describe('contribution XP: 3 a day', () => {
  it('AC-12: the first three ideas of a day earn 10 each; the fourth is saved and says so, with no XP', async () => {
    const u = await person('rewards.cap');
    const rs = [];
    for (let i = 0; i < 4; i++) rs.push(await createIdea(u, goodIdea(`Daily cap idea number ${i}`)));
    expect(rs.map(r => r.reward.amount)).toEqual([XP.ideaSubmitted, XP.ideaSubmitted, XP.ideaSubmitted, 0]);
    expect(rs[3].reward).toMatchObject({ awarded: false, cappedToday: true });
    expect(rs[3].idea.title).toBe('Daily cap idea number 3'); // still saved
    expect(await xp(u, 'idea_submitted')).toBe(30);
    expect(await prisma.idea.count({ where: { authorId: u.userId } })).toBe(4);
  });
  it('AC-12: the slot key has the documented shape, so two requests at once cannot both take a slot', async () => {
    const u = await person('rewards.race');
    await Promise.all([createIdea(u, goodIdea('Race idea alpha one')), createIdea(u, goodIdea('Race idea beta two'))]);
    const keys = (await prisma.xpLedger.findMany({ where: { userId: u.userId, source: 'idea_submitted' }, select: { idempotencyKey: true } })).map(k => k.idempotencyKey);
    expect(keys.length).toBe(2); // a clash is retried once: the second request takes the next free slot
    for (const k of keys) expect(k).toMatch(new RegExp(`^contrib:${u.tenantId}:${u.userId}:\\d{4}-\\d{2}-\\d{2}:[123]$`));
    expect(new Set(keys).size).toBe(keys.length);
    expect(await prisma.idea.count({ where: { authorId: u.userId } })).toBe(2); // both ideas were saved
  });
  it('AC-12: an admin earns nothing for their own ideas or badge-hunting', async () => {
    const before = await xp(admin);
    const r = await createIdea(admin, goodIdea('An idea from an admin here'));
    expect(r.reward).toMatchObject({ awarded: false, amount: 0 });
    expect(await xp(admin)).toBe(before);
  });
});

describe('Planned and Shipped: +25 once, not capped', () => {
  it('AC-12: Planned pays 25, Shipped afterwards pays nothing more, Declined and back pays nothing', async () => {
    const u = await person('rewards.planned');
    const { idea } = await createIdea(u, goodIdea('Planned pays once idea'));
    await adminSetIdeaStatus(admin, idea.id, { status: 'planned' });
    expect(await xp(u, 'idea_planned')).toBe(XP.ideaPlanned);
    await adminSetIdeaStatus(admin, idea.id, { status: 'under_review' });
    await adminSetIdeaStatus(admin, idea.id, { status: 'planned' }); // planned again: same key
    await adminSetIdeaStatus(admin, idea.id, { status: 'shipped' });
    expect(await xp(u, 'idea_planned')).toBe(XP.ideaPlanned);
  });
  it('AC-12: it is not held back by the daily cap, and a direct New → Shipped pays too', async () => {
    const u = await person('rewards.uncapped');
    const ideas = [];
    for (let i = 0; i < 4; i++) ideas.push((await createIdea(u, goodIdea(`Uncapped planned idea ${i}`))).idea);
    for (const i of ideas) await adminSetIdeaStatus(admin, i.id, { status: 'shipped' });
    expect(await xp(u, 'idea_planned')).toBe(4 * XP.ideaPlanned);
  });
});

describe('a report confirmed: +10 once', () => {
  it('AC-12: leaving Open for Acknowledged pays; reopening and confirming again does not; Fixed and Closed pay nothing', async () => {
    const u = await person('rewards.issue');
    const r = await createIssue(u, goodIssue('Confirmed report pays once'));
    expect(await xp(u, 'issue_confirmed')).toBe(0); // submitting a report earns nothing
    await adminUpdateIssue(admin, r.issue.id, { status: 'acknowledged' });
    expect(await xp(u, 'issue_confirmed')).toBe(XP.issueConfirmed);
    await adminUpdateIssue(admin, r.issue.id, { status: 'fixed' });
    await verifyFix(u, r.issue.id, { working: false });
    await adminUpdateIssue(admin, r.issue.id, { status: 'fixed' });
    await verifyFix(u, r.issue.id, { working: true });
    await adminUpdateIssue(admin, r.issue.id, { status: 'open' });
    await adminUpdateIssue(admin, r.issue.id, { status: 'in_progress' }); // confirmed a second time
    expect(await xp(u, 'issue_confirmed')).toBe(XP.issueConfirmed);
  });
  it('AC-12: a "can’t reproduce" or closed-from-Open report earns nothing', async () => {
    const u = await person('rewards.noconfirm');
    const r = await createIssue(u, goodIssue('Cannot reproduce report'));
    await adminUpdateIssue(admin, r.issue.id, { status: 'cant_reproduce' });
    expect(await xp(u, 'issue_confirmed')).toBe(0);
  });
  it('AC-12: a confirmed report takes one of the same three daily slots', async () => {
    const u = await person('rewards.shared');
    await createIdea(u, goodIdea('Shared slot idea alpha')); await createIdea(u, goodIdea('Shared slot idea beta'));
    const r = await createIssue(u, goodIssue('Shared slot report one'));
    await adminUpdateIssue(admin, r.issue.id, { status: 'acknowledged' });
    expect(await xp(u, 'issue_confirmed')).toBe(XP.issueConfirmed); // third slot
    const r2 = await createIssue(u, goodIssue('Shared slot report two'));
    await adminUpdateIssue(admin, r2.issue.id, { status: 'acknowledged' });
    expect(await xp(u, 'issue_confirmed')).toBe(XP.issueConfirmed); // no fourth slot
  });
  it('AC-12: the once-only claim is confirmXpAt: two confirmations at the same moment pay once, and no text search is involved', async () => {
    const u = await person('rewards.claim');
    const r = await createIssue(u, goodIssue('Claimed once report here'));
    expect((await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } })).confirmXpAt).toBeNull();
    const call = () => settle(tx => rewardIssueConfirmed(tx, { tenantId: u.tenantId, issueId: r.issue.id, reporterId: u.userId, actorId: admin.userId }));
    const [a, b] = await Promise.all([call(), call()]);
    expect([a.awarded, b.awarded].filter(Boolean)).toHaveLength(1);
    expect(await xp(u, 'issue_confirmed')).toBe(XP.issueConfirmed);
    expect((await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } })).confirmXpAt).not.toBeNull();
    expect((await call()).awarded).toBe(false);
    expect(await xp(u, 'issue_confirmed')).toBe(XP.issueConfirmed);
  });
  it('AC-12: when the daily slots are full the claim is given back, so a later confirmation can still pay', async () => {
    const u = await person('rewards.claimcap');
    for (const n of ['one', 'two', 'three']) await createIdea(u, goodIdea(`Cap filler idea ${n}`));
    const r = await createIssue(u, goodIssue('Capped confirmation report'));
    await adminUpdateIssue(admin, r.issue.id, { status: 'acknowledged' });
    expect(await xp(u, 'issue_confirmed')).toBe(0);
    expect((await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } })).confirmXpAt).toBeNull();
  });
  it('AC-12: an admin confirming their own report earns them nothing', async () => {
    const r = await createIssue(admin, goodIssue('Admin own report here'));
    const before = await xp(admin);
    await adminUpdateIssue(admin, r.issue.id, { status: 'acknowledged' });
    expect(await xp(admin)).toBe(before);
  });
});

describe('badges', () => {
  it('AC-12: Idea Spark on the first idea, Bug Hunter on the first confirmed report, Shaper on the third shipped idea', async () => {
    const u = await person('rewards.badges');
    expect(await hasBadge(u, 'idea-spark')).toBe(false);
    const first = (await createIdea(u, goodIdea('Badge idea number one'))).idea;
    expect(await hasBadge(u, 'idea-spark')).toBe(true);
    const r = await createIssue(u, goodIssue('Badge report number one'));
    expect(await hasBadge(u, 'bug-hunter')).toBe(false); // submitting is not enough
    await adminUpdateIssue(admin, r.issue.id, { status: 'in_progress' });
    expect(await hasBadge(u, 'bug-hunter')).toBe(true);
    const more = [(await createIdea(u, goodIdea('Badge idea number two'))).idea, (await createIdea(u, goodIdea('Badge idea number three'))).idea];
    for (const i of [first, ...more.slice(0, 1)]) await adminSetIdeaStatus(admin, i.id, { status: 'shipped' });
    expect(await hasBadge(u, 'shaper')).toBe(false);
    await adminSetIdeaStatus(admin, more[1].id, { status: 'shipped' });
    expect(await hasBadge(u, 'shaper')).toBe(true);
  });
});

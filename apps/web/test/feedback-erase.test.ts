/** docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md section 5 "Export and erase": the person's data export and the erase rule. Needs TEST_DATABASE_URL (not run in the pure suite). */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { exportMyData } from '@/lib/domain/account';
import { anonymiseFeedback } from '@/lib/domain/feedbackErase';
import { ERASED } from '@/lib/domain/feedbackCore';
import { createIdea, voteIdea, getIdea } from '@/lib/domain/ideas';
import { createIssue, addIssueNote, adminUpdateIssue } from '@/lib/domain/issues';
import { person, goodIdea, goodIssue, imageFile } from './helpers/feedbackFixture';

let admin: Ctx;
beforeAll(async () => { admin = await person('erase.admin', { admin: true }); });

describe('export my data includes ideas, votes and reports', () => {
  it('lists the person\'s own ideas, votes and reports, with public history only', async () => {
    const u = await person('erase.export'), other = await person('erase.exportother');
    const mine = (await createIdea(u, goodIdea('Exported idea title'))).idea;
    const theirs = (await createIdea(other, goodIdea('Someone else idea title'))).idea;
    await voteIdea(u, theirs.id);
    const r = await createIssue(u, goodIssue('Exported report title'));
    await addIssueNote(admin, r.issue.id, { body: 'INTERNAL-NOTE-FOR-STAFF-ONLY' });
    await adminUpdateIssue(admin, r.issue.id, { status: 'acknowledged', publicNote: 'We are looking' });
    const out = await exportMyData(u);
    expect(out.ideas.map(i => i.id)).toEqual([mine.id]);
    expect(out.ideaVotes.map(v => v.ideaId)).toEqual([theirs.id]);
    expect(out.issueReports.map(x => x.id)).toEqual([r.issue.id]);
    expect(out.issueReports[0].events.map(e => e.toStatus)).toEqual(['open', 'acknowledged']);
    const text = JSON.stringify(out);
    expect(text).not.toMatch(/INTERNAL-NOTE-FOR-STAFF-ONLY/);
    expect(JSON.stringify(await exportMyData(other))).not.toMatch(/Exported idea title|Exported report title/);
  });
});

describe('erase rule: votes removed, ideas and reports kept but anonymous', () => {
  it('removes votes and lowers the counts, anonymises ideas and reports, drops device facts, and leaves other people alone', async () => {
    const u = await person('erase.me'), other = await person('erase.bystander');
    const mine = (await createIdea(u, goodIdea('Erase me idea title'))).idea;
    const theirs = (await createIdea(other, goodIdea('Bystander idea title'))).idea;
    await voteIdea(u, theirs.id); await voteIdea(other, mine.id);
    const r = await createIssue(u, goodIssue('Erase me report title', { pageUrl: '/levels', device: { browser: 'Chrome', version: '1', os: 'Windows', screen: '1366x768' }, lastError: 'TypeError boom' }));
    const f = await imageFile(u); await prisma.feedbackFile.create({ data: { kind: 'issue', parentId: r.issue.id, fileId: f.id } });
    const counts = await prisma.$transaction(tx => anonymiseFeedback(tx, u.tenantId, u.userId));
    expect(counts).toEqual({ votes: 1, ideas: 1, reports: 1, screenshots: 1 });
    expect(await prisma.ideaVote.count({ where: { userId: u.userId } })).toBe(0);
    expect((await prisma.idea.findUniqueOrThrow({ where: { id: theirs.id } })).voteCount).toBe(0);
    const idea = await prisma.idea.findUniqueOrThrow({ where: { id: mine.id } });
    expect(idea).toMatchObject({ authorId: ERASED, title: 'Erase me idea title', voteCount: 1 }); // the bystander's vote stays
    expect(((await getIdea(other, mine.id)) as { idea: { author: string } }).idea.author).toBe('A learner');
    const rep = await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } });
    expect(rep).toMatchObject({ reporterId: ERASED, pageUrl: null, device: null, lastError: null });
    expect(await prisma.feedbackFile.count({ where: { parentId: r.issue.id } })).toBe(0);
    expect(await prisma.issueStatusEvent.count({ where: { issueId: r.issue.id, actorId: u.userId } })).toBe(0);
    // an admin acting on an erased author's items sends and pays nothing, and does not fail
    await expect(adminUpdateIssue(admin, r.issue.id, { status: 'acknowledged' })).resolves.toMatchObject({ ok: true });
    expect(await prisma.notification.count({ where: { userId: ERASED } })).toBe(0);
    expect(await prisma.xpLedger.count({ where: { userId: ERASED } })).toBe(0);
    expect(await anonymiseFeedback(prisma, u.tenantId, u.userId)).toEqual({ votes: 0, ideas: 0, reports: 0, screenshots: 0 }); // running it twice is harmless
  });
});

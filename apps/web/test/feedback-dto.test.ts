import { describe, it, expect } from 'vitest';
import { toLearnerIssue, toLearnerIdea, toAdminIssue, toAdminIdea } from '@/lib/domain/feedbackDto';

const SECRET = 'INTERNAL-ONLY-7731';
const issueRow = {
  id: 'i1', tenantId: 'T-SECRET', reporterId: 'u1', title: 'Next button dead', actual: 'Nothing happens', expected: 'Opens day 4', severity: 'major', status: 'fixed',
  pageUrl: '/levels', role: 'learner', device: JSON.stringify({ browser: 'Chrome', version: '126', os: 'Windows', screen: '1366x768' }), lastError: 'TypeError: x is undefined',
  assigneeId: 'staff-9', releaseRef: 'abc1234', fixedAt: new Date('2026-12-02'), verifiedAt: null, reopenCount: 1, blockerAlertedAt: new Date(), createdAt: new Date('2026-12-01'), updatedAt: new Date('2026-12-02'),
  internalNote: SECRET, notes: [{ id: 'n1', body: SECRET, authorId: 'staff-9' }], assignee: { id: 'staff-9', name: SECRET }, ip: '10.0.0.1',
  events: [{ id: 'e1', actorId: 'staff-9', fromStatus: 'open', toStatus: 'fixed', note: 'Fixed in today’s release', createdAt: new Date('2026-12-02') }],
};
const ideaRow = {
  id: 'd1', tenantId: 'T-SECRET', authorId: 'u1', title: 'Dark mode', body: 'Please', area: 'tools', status: 'declined', declineReason: 'Too big for now', publicNote: null, shippedNote: null, shippedAt: null,
  mergedIntoId: null, voteCount: 4, cohortId: 'COHORT-SECRET', createdAt: new Date('2026-12-01'), updatedAt: new Date('2026-12-01'), votes: [{ userId: 'u2' }], authorEmail: 'a@b.co',
};
const FORBIDDEN_ISSUE = ['internalNote', 'notes', 'assignee', 'assigneeId', 'releaseRef', 'blockerAlertedAt', 'reporterId', 'tenantId', 'ip', 'actorId'];

describe('Learner responses are built field by field (AC-9)', () => {
  it('AC-9: a learner issue has no internal note, note list, assignee, release or tenant, and no internal text anywhere', () => {
    const dto = toLearnerIssue(issueRow);
    const json = JSON.stringify(dto);
    for (const k of FORBIDDEN_ISSUE) expect(json, k).not.toContain(`"${k}"`);
    expect(json).not.toContain(SECRET); expect(json).not.toContain('staff-9'); expect(json).not.toContain('T-SECRET'); expect(json).not.toContain('abc1234');
    expect(dto).toMatchObject({ id: 'i1', title: 'Next button dead', status: 'fixed', severity: 'major', reopenCount: 1, canVerify: true, pageUrl: '/levels' });
    expect(dto.device).toEqual({ browser: 'Chrome', version: '126', os: 'Windows', screen: '1366x768' });
    expect(dto.history).toEqual([{ from: 'open', to: 'fixed', note: 'Fixed in today’s release', at: new Date('2026-12-02') }]);
  });
  it('AC-10: only a Fixed report can be verified', () => {
    expect(toLearnerIssue({ ...issueRow, status: 'open' }).canVerify).toBe(false);
    expect(toLearnerIssue({ ...issueRow, status: 'closed' }).canVerify).toBe(false);
  });
  it('a broken device value does not break the page', () => {
    expect(toLearnerIssue({ ...issueRow, device: 'not json' }).device).toBeNull();
    expect(toLearnerIssue({ ...issueRow, device: null }).device).toBeNull();
  });
  it('AC-1/AC-2: a learner idea shows a label, never the author id, email, voters or cohort', () => {
    const dto = toLearnerIdea(ideaRow, { viewerId: 'u2', viewerIsAdmin: false, author: { name: 'Asha Rao', leaderboardVisibility: 'private', ageBand: 'adult' }, voted: true });
    const json = JSON.stringify(dto);
    for (const k of ['authorId', 'authorEmail', 'votes', 'cohortId', 'tenantId', 'mergedIntoId']) expect(json, k).not.toContain(`"${k}"`);
    expect(json).not.toContain('COHORT-SECRET'); expect(json).not.toContain('a@b.co'); expect(json).not.toContain('Asha');
    expect(dto).toMatchObject({ id: 'd1', author: 'A learner', mine: false, voted: true, voteCount: 4, declineReason: 'Too big for now', canVote: true });
    expect(toLearnerIdea(ideaRow, { viewerId: 'u1', viewerIsAdmin: false, author: null, voted: false })).toMatchObject({ mine: true, canVote: false }); // the author cannot vote
  });
  it('AC-4: a merged idea points to its survivor', () => {
    expect(toLearnerIdea({ ...ideaRow, mergedIntoId: 'd9' }, { viewerId: 'u2', viewerIsAdmin: false, author: null, voted: false }).mergedInto).toBe('d9');
  });
  it('M7: the learner idea carries no hidden flag even when the row has one', () => {
    const dto = toLearnerIdea({ ...ideaRow, hiddenAt: new Date('2026-12-03') }, { viewerId: 'u2', viewerIsAdmin: false, author: null, voted: false });
    expect(JSON.stringify(dto)).not.toMatch(/hidden/i);
  });
  it('admins see the real name, the cohort, the assignee and the internal notes', () => {
    const idea = toAdminIdea(ideaRow, { name: 'Asha Rao', leaderboardVisibility: 'private', ageBand: 'minor' });
    expect(idea).toMatchObject({ author: 'Asha Rao', cohortId: 'COHORT-SECRET', hidden: false });
    expect(toAdminIdea({ ...ideaRow, hiddenAt: new Date('2026-12-03') }, null).hidden).toBe(true);
    const issue = toAdminIssue(issueRow, { reporter: 'Asha Rao', assignee: 'Ravi', notes: [{ id: 'n1', body: SECRET, authorId: 'staff-9', authorName: 'Ravi', createdAt: new Date('2026-12-02') }] });
    expect(issue).toMatchObject({ reporter: 'Asha Rao', assignee: 'Ravi', assigneeId: 'staff-9', releaseRef: 'abc1234' });
    expect(issue.notes[0].body).toBe(SECRET);
  });
});

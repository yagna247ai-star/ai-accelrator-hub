/** docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md AC-7 to AC-11: Report a Problem on the test database. Needs TEST_DATABASE_URL (not run in the pure suite). */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { addIssueNote, adminGetIssue, adminListIssues, adminUpdateIssue, alertBlocker, blockerRecipients, createIssue, myIssue, myIssues, verifyFix } from '@/lib/domain/issues';
import { person, goodIssue } from './helpers/feedbackFixture';

let asha: Ctx, ravi: Ctx, admin: Ctx, admin2: Ctx, otherTenant: Ctx;
const SECRET = 'INTERNAL-ONLY-NOTE-4471';
const listAll = (c: Ctx, over = {}) => adminListIssues(c, { page: 1, ...over } as Parameters<typeof adminListIssues>[1]);

beforeAll(async () => {
  asha = await person('issues.asha'); ravi = await person('issues.ravi'); admin = await person('issues.admin', { admin: true }); admin2 = await person('issues.admin2', { admin: true });
  const t = await prisma.tenant.create({ data: { name: 'Issues Other', slug: 'issues-other', code: 'ISSOTH', type: 'company', status: 'active' } });
  otherTenant = { ...asha, tenantId: t.id, tenantSlug: t.slug, tenantName: t.name };
});

describe('reporting', () => {
  it('AC-7: stores the page path without query or fragment, device facts only, and refuses token pages', async () => {
    const r = await createIssue(asha, goodIssue('Next button does nothing', { pageUrl: '/levels/DA02/days/3?token=abc#top', device: { browser: 'Chrome', version: '126', os: 'Windows', screen: '1366x768', ip: '1.2.3.4', ua: 'Mozilla/5.0 full string' } }));
    expect(r.issue).toMatchObject({ status: 'open', pageUrl: '/levels/DA02/days/3', device: { browser: 'Chrome', version: '126', os: 'Windows', screen: '1366x768' } });
    const row = await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } });
    expect(row.device).not.toMatch(/1\.2\.3\.4|Mozilla/);
    expect(row.role).toBe('learner');
    const t = await createIssue(asha, goodIssue('Reset page problem here', { pageUrl: '/reset-password?token=zzz' }));
    expect(t.issue.pageUrl).toBeNull();
  });
  it('AC-7/AC-11: the last error is redacted and cut to 500; nothing is saved when the reporter did not send it', async () => {
    const long = 'TypeError at asha@example.com key sk-ant-api03-abcdefghijklmnopqrstuvwxyz ' + 'x'.repeat(900);
    const r = await createIssue(asha, goodIssue('Error text redaction', { lastError: long }));
    const row = await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } });
    expect(row.lastError!.length).toBeLessThanOrEqual(500);
    expect(row.lastError).not.toMatch(/asha@example\.com|sk-ant-api03/);
    expect((await createIssue(asha, goodIssue('No error text sent'))).issue.lastError).toBeNull();
  });
  it('AC-7/AC-11: addresses inside the last error lose their query string and fragment', async () => {
    const r = await createIssue(asha, goodIssue('Error text with address', { lastError: 'Failed to fetch https://hub.example.in/api/v1/me?token=SECRETVALUE123&x=1#frag and /levels/DA02?session=abc999' }));
    const row = await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } });
    expect(row.lastError).toContain('https://hub.example.in/api/v1/me');
    expect(row.lastError).not.toMatch(/SECRETVALUE123|abc999|#frag/);
  });
  it('AC-11: short text is refused, and a person cannot have more than 20 open reports', async () => {
    await expect(createIssue(asha, goodIssue('abc'))).rejects.toMatchObject({ status: 400 });
    const busy = await person('issues.busy');
    for (let i = 0; i < 20; i++) await createIssue(busy, goodIssue(`Report number ${i} here`));
    await expect(createIssue(busy, goodIssue('One report too many'))).rejects.toMatchObject({ status: 409 });
  });
});

describe('what the reporter sees', () => {
  it('AC-8: own reports only; a stranger gets 404; internal notes, assignee and release never reach the reporter', async () => {
    const r = await createIssue(asha, goodIssue('Privacy check report'));
    await addIssueNote(admin, r.issue.id, { body: SECRET });
    await adminUpdateIssue(admin, r.issue.id, { status: 'acknowledged', assigneeId: admin2.userId, releaseRef: 'v1.2.3-secret', publicNote: 'We are looking' });
    const mine = JSON.stringify([await myIssue(asha, r.issue.id), await myIssues(asha)]);
    for (const leak of [SECRET, admin2.userId, 'v1.2.3-secret', 'blockerAlertedAt', 'assignee', 'FB issues.admin2']) expect(mine).not.toContain(leak);
    expect(mine).toContain('We are looking');
    await expect(myIssue(ravi, r.issue.id)).rejects.toMatchObject({ status: 404 });
    expect((await myIssues(ravi)).issues.some(i => i.id === r.issue.id)).toBe(false);
    await expect(myIssue(otherTenant, r.issue.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe('triage', () => {
  it('AC-8: the board shows blockers first; staff see notes and real names; a learner is refused', async () => {
    const minor = await createIssue(asha, goodIssue('Board order minor one', { severity: 'minor' }));
    const block = await createIssue(asha, goodIssue('Board order blocker one', { severity: 'blocker' }));
    const board = (await listAll(admin, { q: 'Board order' })).issues;
    expect(board.map(i => i.id).indexOf(block.issue.id)).toBeLessThan(board.map(i => i.id).indexOf(minor.issue.id));
    await addIssueNote(admin, minor.issue.id, { body: SECRET });
    const d = (await adminGetIssue(admin, minor.issue.id)).issue;
    expect(d.notes[0]).toMatchObject({ body: SECRET, authorName: 'FB issues.admin' });
    expect(d.reporter).toBe('FB issues.asha');
    await expect(listAll(asha)).rejects.toMatchObject({ status: 403 });
    await expect(adminGetIssue(asha, minor.issue.id)).rejects.toMatchObject({ status: 403 });
    await expect(addIssueNote(asha, minor.issue.id, { body: 'x' })).rejects.toMatchObject({ status: 403 });
    await expect(adminGetIssue({ ...admin, tenantId: otherTenant.tenantId }, minor.issue.id)).rejects.toMatchObject({ status: 404 });
  });
  it('AC-8: an assignee must be active staff of this institution, and illegal moves are refused', async () => {
    const r = await createIssue(asha, goodIssue('Assignee rules report'));
    await expect(adminUpdateIssue(admin, r.issue.id, { assigneeId: ravi.userId })).rejects.toMatchObject({ status: 400 }); // a learner
    await expect(adminUpdateIssue(admin, r.issue.id, { assigneeId: 'no-such-user' })).rejects.toMatchObject({ status: 400 });
    await adminUpdateIssue(admin, r.issue.id, { assigneeId: admin2.userId });
    expect((await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } })).assigneeId).toBe(admin2.userId);
    await expect(adminUpdateIssue(admin, r.issue.id, { status: 'fixed' })).rejects.toMatchObject({ status: 400 }); // open → fixed is not a move
    await expect(adminUpdateIssue(admin, r.issue.id, {})).rejects.toMatchObject({ status: 400 });
  });
  it('AC-9: Fixed → reporter checks. "Working" closes it; "still broken" reopens it once more and tells the assignee', async () => {
    const r = await createIssue(asha, goodIssue('Verify the fix report'));
    await adminUpdateIssue(admin, r.issue.id, { status: 'in_progress', assigneeId: admin2.userId });
    await expect(verifyFix(asha, r.issue.id, { working: true })).rejects.toMatchObject({ status: 409 }); // not Fixed yet
    await adminUpdateIssue(admin, r.issue.id, { status: 'fixed', publicNote: 'Fixed in the last release' });
    expect((await myIssue(asha, r.issue.id)).issue.canVerify).toBe(true);
    await expect(verifyFix(ravi, r.issue.id, { working: true })).rejects.toMatchObject({ status: 404 });
    await verifyFix(asha, r.issue.id, { working: false, note: 'Still broken on my phone' });
    let row = await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } });
    expect(row).toMatchObject({ status: 'in_progress', reopenCount: 1, verifiedAt: null });
    expect(await prisma.notification.count({ where: { userId: admin2.userId, template: 'issue_reopened' } })).toBe(1);
    await adminUpdateIssue(admin, r.issue.id, { status: 'fixed' });
    await verifyFix(asha, r.issue.id, { working: true });
    row = await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } });
    expect(row.status).toBe('closed'); expect(row.verifiedAt).not.toBeNull();
    await expect(verifyFix(asha, r.issue.id, { working: true })).rejects.toMatchObject({ status: 409 }); // already closed
  });
  it('AC-8: every change is in the audit log', async () => {
    const r = await createIssue(asha, goodIssue('Audit trail report'));
    await adminUpdateIssue(admin, r.issue.id, { status: 'acknowledged' });
    const actions = (await prisma.auditLog.findMany({ where: { resourceType: 'IssueReport', resourceId: r.issue.id }, select: { action: true } })).map(a => a.action);
    expect(actions).toEqual(expect.arrayContaining(['issue.create', 'issue.update']));
  });
});

describe('Blocker alert', () => {
  it('AC-8: tenant admins and Super Admins are told once, never the reporter, and not twice', async () => {
    const sup = await person('issues.super');
    await prisma.user.update({ where: { id: sup.userId }, data: { globalRole: 'super_admin' } });
    const { home: recipients } = await blockerRecipients(asha.tenantId);
    expect(recipients).toEqual(expect.arrayContaining([admin.userId, admin2.userId, sup.userId]));
    expect(recipients).not.toContain(asha.userId);
    const r = await createIssue(asha, goodIssue('A blocker for the alert', { severity: 'blocker' }));
    const count = () => prisma.notification.count({ where: { template: 'issue_blocker', tenantId: asha.tenantId, payload: { contains: r.issue.id } } });
    expect(await count()).toBe(recipients.length);
    expect(await alertBlocker(asha.tenantId, r.issue.id)).toBe(false); // already alerted
    await adminUpdateIssue(admin, r.issue.id, { severity: 'blocker' }); // same severity: no second alert
    expect(await count()).toBe(recipients.length);
    expect((await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } })).blockerAlertedAt).not.toBeNull();
  });
  it('AC-15: a Super Admin working in another institution still sees the blocker, without a link; their home alert has the link', async () => {
    const supRole = await prisma.user.update({ where: { id: (await person('issues.super3')).userId }, data: { globalRole: 'super_admin' } });
    const viaMember = await person('issues.supermember');
    await prisma.membership.updateMany({ where: { userId: viaMember.userId, tenantId: viaMember.tenantId }, data: { roleId: (await prisma.role.findUniqueOrThrow({ where: { code: 'super_admin' } })).id } });
    const r = await createIssue(asha, goodIssue('Blocker seen across institutions', { severity: 'blocker' }));
    // The home alert links to the issue; the alert in other institutions has no link or id, so it is found by the issue title.
    const at = (tenantId: string, userId: string) => prisma.notification.findMany({ where: { template: 'issue_blocker', tenantId, userId, payload: { contains: tenantId === asha.tenantId ? r.issue.id : 'Blocker seen across institutions' } } });
    for (const sup of [supRole.id, viaMember.userId]) {
      const home = await at(asha.tenantId, sup); expect(home).toHaveLength(1);
      expect(JSON.parse(home[0].payload ?? '{}').href).toBe(`/admin/issues/${r.issue.id}`);
      const away = await at(otherTenant.tenantId, sup); expect(away).toHaveLength(1);
      const p = JSON.parse(away[0].payload ?? '{}');
      expect(p.href).toBeUndefined();
      expect(p.title).toContain(asha.tenantName);
      expect(p.body).toMatch(/Switch to/);
    }
    // an ordinary institution admin is told in their own institution only, and never in another one
    expect(await at(asha.tenantId, admin.userId)).toHaveLength(1);
    expect(await at(otherTenant.tenantId, admin.userId)).toHaveLength(0);
    expect(await at(asha.tenantId, asha.userId)).toHaveLength(0);
    expect(await alertBlocker(asha.tenantId, r.issue.id)).toBe(false);
    expect(await at(otherTenant.tenantId, supRole.id)).toHaveLength(1); // no second copy
  });
  it('AC-8: raising a report to Blocker later alerts once', async () => {
    const r = await createIssue(asha, goodIssue('Raised to blocker later', { severity: 'minor' }));
    expect((await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } })).blockerAlertedAt).toBeNull();
    await adminUpdateIssue(admin, r.issue.id, { severity: 'blocker' });
    expect((await prisma.issueReport.findUniqueOrThrow({ where: { id: r.issue.id } })).blockerAlertedAt).not.toBeNull();
  });
});

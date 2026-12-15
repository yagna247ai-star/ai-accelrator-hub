/**
 * Report a Problem: learners report, admins triage, the reporter checks the fix (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md).
 * Every query is scoped by the tenant in `ctx`. The reporter's view (toLearnerIssue) never carries notes, assignee or release.
 * Page, device and last error are cleaned and redacted on the server; nothing a browser sends is stored as it came.
 */
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hasPerm, type Ctx } from '@/lib/server/context';
import { badRequest, conflict, forbidden, notFound } from '@/lib/server/errors';
import { audit, notify, notifyMany } from '@/lib/server/audit';
import { ERASED, ISSUE_LABEL, ISSUE_SEVERITIES, ISSUE_STATUSES, LIMITS, canMoveIssue, cleanDevice, cleanPath, stripUrlQueries } from './feedbackCore';
import { cleanFields, cleanSubmission } from './feedbackText';
import { toAdminIssue, toLearnerIssue } from './feedbackDto';
import { attachFiles, filesFor } from './feedbackFiles';
import { namesOf } from './feedbackPeople';
import { isConfirming } from './feedbackRewardsCore';
import { rewardIssueConfirmed, settle, userIsStaff } from './feedbackRewards';

const PAGE = 25;
const isStaff = (ctx: Ctx) => hasPerm(ctx, 'institute:manage');
function needStaff(ctx: Ctx) { if (!isStaff(ctx)) throw forbidden(); }
const RANK: Record<string, number> = { blocker: 0, major: 1, minor: 2 };

export const createIssueSchema = z.object({
  title: z.string().max(LIMITS.issueTitle[1]),
  actual: z.string().max(LIMITS.issueActual[1]),
  expected: z.string().max(LIMITS.issueExpected).optional(),
  severity: z.enum(ISSUE_SEVERITIES).default('minor'),
  pageUrl: z.string().max(2000).optional(),
  device: z.unknown().optional(),
  lastError: z.string().max(5000).optional(), // cleaned and cut to 500 on the server; sent only when the reporter left the box ticked
  fileIds: z.array(z.string().max(60)).max(LIMITS.files).optional(),
});
export const verifyFixSchema = z.object({ working: z.boolean(), // true: the fix works
  note: z.string().max(LIMITS.publicNote).optional() });
export const adminListIssuesSchema = z.object({
  status: z.enum(ISSUE_STATUSES).optional(), severity: z.enum(ISSUE_SEVERITIES).optional(), assigneeId: z.string().max(60).optional(),
  q: z.string().max(100).optional(), page: z.coerce.number().int().min(1).max(500).default(1),
});
export const updateIssueSchema = z.object({
  status: z.enum(ISSUE_STATUSES).optional(), severity: z.enum(ISSUE_SEVERITIES).optional(),
  assigneeId: z.string().max(60).nullable().optional(), releaseRef: z.string().max(LIMITS.releaseRef).nullable().optional(),
  publicNote: z.string().max(LIMITS.publicNote).optional(),
});
export const issueNoteSchema = z.object({ body: z.string().min(1).max(LIMITS.note) });

const eventSelect = { fromStatus: true, toStatus: true, note: true, createdAt: true } as const;

export async function createIssue(ctx: Ctx, input: z.infer<typeof createIssueSchema>) {
  const { values, removed } = cleanFields({
    title: { value: input.title, max: LIMITS.issueTitle[1] }, actual: { value: input.actual, max: LIMITS.issueActual[1] },
    expected: { value: input.expected, max: LIMITS.issueExpected }, lastError: { value: input.lastError, max: LIMITS.lastError },
  });
  if (values.title.length < LIMITS.issueTitle[0]) throw badRequest(`Give the report a title of at least ${LIMITS.issueTitle[0]} characters.`, { title: 'Too short.' });
  if (values.actual.length < LIMITS.issueActual[0]) throw badRequest(`Say what happened in at least ${LIMITS.issueActual[0]} characters.`, { actual: 'Too short.' });
  const open = await prisma.issueReport.count({ where: { tenantId: ctx.tenantId, reporterId: ctx.userId, status: 'open' } });
  if (open >= LIMITS.openReports) throw conflict(`You have ${LIMITS.openReports} reports waiting. We will get to them; please wait before sending more.`);
  const device = cleanDevice(input.device);
  const issue = await prisma.$transaction(async tx => {
    const created = await tx.issueReport.create({
      data: {
        tenantId: ctx.tenantId, reporterId: ctx.userId, title: values.title, actual: values.actual, expected: values.expected || null, severity: input.severity,
        pageUrl: cleanPath(input.pageUrl), role: ctx.role, device: device ? JSON.stringify(device) : null, lastError: stripUrlQueries(values.lastError) || null,
      },
    });
    await tx.issueStatusEvent.create({ data: { issueId: created.id, actorId: ctx.userId, fromStatus: null, toStatus: 'open' } });
    await attachFiles(tx, ctx, 'issue', created.id, input.fileIds);
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'issue.create', resourceType: 'IssueReport', resourceId: created.id, after: { severity: input.severity } });
    return created;
  });
  if (issue.severity === 'blocker') await alertBlocker(ctx.tenantId, issue.id).catch(e => console.error('[feedback] blocker alert failed', e));
  return { issue: toLearnerIssue({ ...issue, events: [] }), redacted: removed > 0 };
}

/**
 * Blocker alert (spec AC-15): the institution's admins and every Super Admin hear once about each blocker (blockerAlertedAt is the once-only mark).
 * A notification belongs to one (institution, person) pair and a link cannot switch institution, so:
 *  - in the report's own institution, the admins and the Super Admins get it with a link to the report;
 *  - in every other active institution, the Super Admins get a copy that names the institution and has no link, so a Super Admin
 *    working in another institution still sees it in their bell.
 * A Super Admin is a user whose global role is super_admin, or who holds an active super_admin membership.
 * Written as a named query so it can be tested on its own.
 */
export async function blockerRecipients(tenantId: string): Promise<{ home: string[]; supers: string[]; otherTenantIds: string[] }> {
  const [admins, supersByRole, supersByMembership, others] = await Promise.all([
    prisma.membership.findMany({ where: { tenantId, status: 'active', role: { code: 'tenant_admin' } }, select: { userId: true } }),
    prisma.user.findMany({ where: { globalRole: 'super_admin', mergedIntoId: null }, select: { id: true } }),
    prisma.membership.findMany({ where: { status: 'active', role: { code: 'super_admin' }, user: { mergedIntoId: null } }, select: { userId: true } }),
    prisma.tenant.findMany({ where: { status: 'active', id: { not: tenantId } }, select: { id: true } }),
  ]);
  const supers = [...new Set([...supersByRole.map(s => s.id), ...supersByMembership.map(m => m.userId)])];
  return { home: [...new Set([...admins.map(a => a.userId), ...supers])], supers, otherTenantIds: others.map(o => o.id) };
}

export async function alertBlocker(tenantId: string, issueId: string): Promise<boolean> {
  return prisma.$transaction(async tx => {
    const marked = await tx.issueReport.updateMany({ where: { id: issueId, tenantId, severity: 'blocker', blockerAlertedAt: null }, data: { blockerAlertedAt: new Date() } });
    if (marked.count !== 1) return false;
    const issue = await tx.issueReport.findFirstOrThrow({ where: { id: issueId, tenantId }, select: { title: true } });
    const home = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { name: true } });
    const to = await blockerRecipients(tenantId);
    await notifyMany(tx, tenantId, to.home, 'issue_blocker', { title: 'Blocker reported', body: issue.title.slice(0, 120), href: `/admin/issues/${issueId}`, tone: 'warn' });
    for (const other of to.otherTenantIds) {
      await notifyMany(tx, other, to.supers, 'issue_blocker', { title: `Blocker reported in ${home.name}`.slice(0, 120), body: `${issue.title.slice(0, 100)} Switch to ${home.name} to open it.`, tone: 'warn' });
    }
    return true;
  });
}

export async function myIssues(ctx: Ctx) {
  const rows = await prisma.issueReport.findMany({ where: { tenantId: ctx.tenantId, reporterId: ctx.userId }, orderBy: { createdAt: 'desc' }, take: 50, include: { events: { orderBy: { createdAt: 'asc' }, select: eventSelect } } });
  return { issues: rows.map(toLearnerIssue) };
}

export async function myIssue(ctx: Ctx, id: string) {
  const row = await prisma.issueReport.findFirst({ where: { id, tenantId: ctx.tenantId, reporterId: ctx.userId }, include: { events: { orderBy: { createdAt: 'asc' }, select: eventSelect } } });
  if (!row) throw notFound('Report not found.');
  const files = await filesFor(prisma, 'issue', [id]);
  return { issue: { ...toLearnerIssue(row), files: files.get(id) ?? [] } };
}

/** The reporter says whether the fix worked. Worked closes the report; not worked sends it back to In progress. */
export async function verifyFix(ctx: Ctx, id: string, input: z.infer<typeof verifyFixSchema>) {
  const row = await prisma.issueReport.findFirst({ where: { id, tenantId: ctx.tenantId, reporterId: ctx.userId } });
  if (!row) throw notFound('Report not found.');
  if (row.status !== 'fixed') throw conflict('This report is not waiting for you to check a fix.');
  const note = cleanSubmission(input.note, LIMITS.publicNote).text;
  const to = input.working ? 'closed' : 'in_progress';
  await prisma.$transaction(async tx => {
    const done = await tx.issueReport.updateMany({
      where: { id, tenantId: ctx.tenantId, reporterId: ctx.userId, status: 'fixed' },
      data: input.working ? { status: 'closed', verifiedAt: new Date() } : { status: 'in_progress', verifiedAt: null, reopenCount: { increment: 1 } },
    });
    if (done.count !== 1) throw conflict('This report changed just now. Refresh and try again.');
    await tx.issueStatusEvent.create({ data: { issueId: id, actorId: ctx.userId, fromStatus: 'fixed', toStatus: to, note: note || (input.working ? 'Reporter confirmed the fix.' : 'Reporter says it is still broken.') } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'issue.verify', resourceType: 'IssueReport', resourceId: id, after: { working: input.working } });
    if (!input.working && row.assigneeId) await notify(tx, ctx.tenantId, row.assigneeId, 'issue_reopened', { title: 'A fix did not work', body: row.title.slice(0, 120), href: `/admin/issues/${id}`, tone: 'warn' });
  });
  return { ok: true, status: to };
}

/* ---------- Admin ---------- */
export async function adminListIssues(ctx: Ctx, f: z.infer<typeof adminListIssuesSchema>) {
  needStaff(ctx);
  const q = f.q?.trim();
  const where: Prisma.IssueReportWhereInput = {
    tenantId: ctx.tenantId, ...(f.status ? { status: f.status } : {}), ...(f.severity ? { severity: f.severity } : {}), ...(f.assigneeId ? { assigneeId: f.assigneeId } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' as const } }, { actual: { contains: q, mode: 'insensitive' as const } }] } : {}),
  };
  // Blockers first, then newest. Severity is text, so the newest 300 matches are ordered here, then paged.
  const rows = (await prisma.issueReport.findMany({ where, orderBy: { createdAt: 'desc' }, take: 300 }))
    .sort((a, b) => (RANK[a.severity] ?? 9) - (RANK[b.severity] ?? 9) || b.createdAt.getTime() - a.createdAt.getTime());
  const page = rows.slice((f.page - 1) * PAGE, f.page * PAGE);
  const [names, counts] = await Promise.all([
    namesOf(page.flatMap(r => [r.reporterId, r.assigneeId ?? ''])),
    prisma.issueReport.groupBy({ by: ['status'], where: { tenantId: ctx.tenantId }, _count: { _all: true } }),
  ]);
  return {
    issues: page.map(r => toAdminIssue(r, { reporter: names.get(r.reporterId) ?? 'Someone', assignee: r.assigneeId ? names.get(r.assigneeId) ?? null : null, notes: [] })),
    counts: Object.fromEntries(counts.map(c => [c.status, c._count._all])), page: f.page, hasMore: rows.length > f.page * PAGE,
  };
}

/** Who can be given a report: the active admins of this institution (the same people adminUpdateIssue accepts). */
export async function assignableStaff(ctx: Ctx): Promise<{ id: string; name: string }[]> {
  needStaff(ctx);
  const rows = await prisma.membership.findMany({ where: { tenantId: ctx.tenantId, status: 'active', role: { code: 'tenant_admin' } }, select: { userId: true } });
  const names = await namesOf(rows.map(r => r.userId));
  return rows.map(r => ({ id: r.userId, name: names.get(r.userId) ?? 'Someone' })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function adminGetIssue(ctx: Ctx, id: string) {
  needStaff(ctx);
  const row = await prisma.issueReport.findFirst({ where: { id, tenantId: ctx.tenantId }, include: { events: { orderBy: { createdAt: 'asc' }, select: eventSelect }, notes: { orderBy: { createdAt: 'asc' } } } });
  if (!row) throw notFound('Report not found.');
  const [names, files] = await Promise.all([namesOf([row.reporterId, row.assigneeId ?? '', ...row.notes.map(n => n.authorId)]), filesFor(prisma, 'issue', [id])]);
  const dto = toAdminIssue(row, {
    reporter: names.get(row.reporterId) ?? 'Someone', assignee: row.assigneeId ? names.get(row.assigneeId) ?? null : null,
    notes: row.notes.map(n => ({ id: n.id, body: n.body, authorId: n.authorId, authorName: names.get(n.authorId) ?? 'Someone', createdAt: n.createdAt })),
  });
  return { issue: { ...dto, files: files.get(id) ?? [] } };
}

export async function adminUpdateIssue(ctx: Ctx, id: string, input: z.infer<typeof updateIssueSchema>) {
  needStaff(ctx);
  const row = await prisma.issueReport.findFirst({ where: { id, tenantId: ctx.tenantId } });
  if (!row) throw notFound('Report not found.');
  const to = input.status && input.status !== row.status ? input.status : null;
  if (to) { const m = canMoveIssue(row.status, to); if (!m.ok) throw badRequest(m.error); }
  const publicNote = cleanSubmission(input.publicNote, LIMITS.publicNote).text;
  const releaseRef = input.releaseRef === undefined ? undefined : cleanSubmission(input.releaseRef, LIMITS.releaseRef).text || null;
  if (input.assigneeId) {
    // Only active staff of this institution can be assigned.
    const member = await prisma.membership.findFirst({ where: { tenantId: ctx.tenantId, userId: input.assigneeId, status: 'active' }, select: { id: true } });
    if (!member || !(await userIsStaff(prisma, ctx.tenantId, input.assigneeId))) throw badRequest('Pick an active admin of this institution.');
  }
  const data: Prisma.IssueReportUpdateManyMutationInput & { assigneeId?: string | null } = {
    ...(to ? { status: to, ...(to === 'fixed' ? { fixedAt: new Date(), verifiedAt: null } : {}) } : {}),
    ...(input.severity ? { severity: input.severity } : {}),
    ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
    ...(releaseRef !== undefined ? { releaseRef } : {}),
  };
  if (!Object.keys(data).length) throw badRequest('Nothing to change.');
  await prisma.$transaction(async tx => {
    // A status move only lands if nobody moved the report since we read it.
    const done = await tx.issueReport.updateMany({ where: { id, tenantId: ctx.tenantId, ...(to ? { status: row.status } : {}) }, data });
    if (done.count !== 1) throw conflict('Someone else just changed this report. Refresh and try again.');
    if (to) await tx.issueStatusEvent.create({ data: { issueId: id, actorId: ctx.userId, fromStatus: row.status, toStatus: to, note: publicNote || null } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'issue.update', resourceType: 'IssueReport', resourceId: id, before: { status: row.status, severity: row.severity, assigneeId: row.assigneeId }, after: { status: to ?? row.status, severity: input.severity, assigneeId: input.assigneeId } });
    if (to && row.reporterId !== ctx.userId && row.reporterId !== ERASED) await notify(tx, ctx.tenantId, row.reporterId, 'issue_status', { title: to === 'fixed' ? 'A fix is ready for you to check' : `Your report is now ${ISSUE_LABEL[to].toLowerCase()}`, body: row.title.slice(0, 120), href: `/issues/${id}`, tone: to === 'fixed' ? 'ok' : 'info' });
    if (input.assigneeId && input.assigneeId !== ctx.userId && input.assigneeId !== row.assigneeId) await notify(tx, ctx.tenantId, input.assigneeId, 'issue_assigned', { title: 'A report was assigned to you', body: row.title.slice(0, 120), href: `/admin/issues/${id}`, tone: 'info' });
  });
  if (input.severity === 'blocker' && row.severity !== 'blocker') await alertBlocker(ctx.tenantId, id).catch(e => console.error('[feedback] blocker alert failed', e));
  const reward = to && isConfirming(row.status, to) ? await settle(tx => rewardIssueConfirmed(tx, { tenantId: ctx.tenantId, issueId: id, reporterId: row.reporterId, actorId: ctx.userId })) : null;
  return { ok: true, status: to ?? row.status, reward };
}

export async function addIssueNote(ctx: Ctx, id: string, input: z.infer<typeof issueNoteSchema>) {
  needStaff(ctx);
  const row = await prisma.issueReport.findFirst({ where: { id, tenantId: ctx.tenantId }, select: { id: true } });
  if (!row) throw notFound('Report not found.');
  const body = cleanSubmission(input.body, LIMITS.note).text;
  if (!body) throw badRequest('Write a note first.');
  const note = await prisma.$transaction(async tx => {
    const n = await tx.issueNote.create({ data: { issueId: id, authorId: ctx.userId, body } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'issue.note', resourceType: 'IssueReport', resourceId: id });
    return n;
  });
  return { note: { id: note.id, body: note.body, authorId: note.authorId, authorName: ctx.name, createdAt: note.createdAt } };
}

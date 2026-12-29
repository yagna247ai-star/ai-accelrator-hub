/**
 * Screenshot proofs staff should look at (docs/PROOF_CONFIRM_SPEC.md). Kept in the append-only audit log, so there is
 * no schema change: proof.ai_rejected (the AI said no), proof.needs_check (accepted, staff to look), proof.checked (decided).
 */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, conflict, forbidden, notFound } from '@/lib/server/errors';
import { audit, notify } from '@/lib/server/audit';
import { fileIdsIn, openFlags, type FlagSource } from './proofConfirmCore';

/** Where the proof belongs. place: "day:5", "step:5:2" (day 5, third step) or "act:3". */
export type ProofPlace = { level: string; place: string; title: string };
type FlagData = ProofPlace & { source: FlagSource; reason: string };
const WINDOW_DAYS = 90;

const parse = <T,>(s: string | null): Partial<T> => { try { return s ? JSON.parse(s) : {}; } catch { return {}; } };

export async function recordRejection(ctx: Ctx, fileId: string, at: ProofPlace, reason: string) {
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'proof.ai_rejected', resourceType: 'File', resourceId: fileId, after: { ...at, reason } });
}
/** The AI's reason for rejecting this file at this place, or null. Only a proof the AI really rejected can be overruled. */
export async function rejectionFor(ctx: Ctx, fileId: string, at: ProofPlace): Promise<string | null> {
  const rows = await prisma.auditLog.findMany({ where: { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'proof.ai_rejected', resourceId: fileId }, orderBy: { createdAt: 'desc' }, take: 20, select: { after: true } });
  const hit = rows.map(r => parse<FlagData>(r.after)).find(d => d.level === at.level && d.place === at.place);
  return hit ? hit.reason ?? '' : null;
}
export async function flagProof(ctx: Ctx, fileId: string, at: ProofPlace, source: FlagSource, reason: string) {
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'proof.needs_check', resourceType: 'File', resourceId: fileId, after: { ...at, source, reason } satisfies FlagData });
}

/** Accepted screenshots waiting for a staff look. */
export async function proofChecks(ctx: Ctx) {
  if (!hasPerm(ctx, 'review:read')) throw forbidden();
  const since = new Date(Date.now() - WINDOW_DAYS * 86400e3);
  const rows = await prisma.auditLog.findMany({ where: { tenantId: ctx.tenantId, action: 'proof.needs_check', createdAt: { gte: since } }, orderBy: { createdAt: 'desc' }, take: 500, include: { actor: { select: { name: true } } } });
  if (!rows.length) return [];
  const users = [...new Set(rows.flatMap(r => (r.actorUserId ? [r.actorUserId] : [])))];
  const [done, days, acts] = await Promise.all([
    prisma.auditLog.findMany({ where: { tenantId: ctx.tenantId, action: 'proof.checked', createdAt: { gte: since } }, select: { resourceId: true } }),
    prisma.dayProgress.findMany({ where: { tenantId: ctx.tenantId, userId: { in: users }, OR: [{ fileId: { not: null } }, { steps: { contains: '"fileId"' } }] }, select: { fileId: true, steps: true } }),
    prisma.activityProgress.findMany({ where: { userId: { in: users }, data: { contains: '"fileId"' } }, select: { data: true } }),
  ]);
  // A screenshot the learner has since replaced needs no decision.
  const inUse = new Set([...days.flatMap(d => [...(d.fileId ? [d.fileId] : []), ...fileIdsIn(d.steps)]), ...acts.flatMap(a => fileIdsIn(a.data))]);
  const flags = rows.flatMap(r => {
    const d = parse<FlagData>(r.after);
    return r.resourceId && r.actorUserId ? [{ fileId: r.resourceId, userId: r.actorUserId, at: r.createdAt, source: d.source ?? 'unchecked' as FlagSource, learner: r.actor?.name || 'Learner', level: d.level ?? '', place: d.place ?? '', title: d.title ?? '', reason: d.reason ?? '' }] : [];
  });
  return openFlags(flags, new Set(done.flatMap(d => (d.resourceId ? [d.resourceId] : []))), inUse, ctx.userId);
}

/** Staff decide: the proof is fine, or the learner is asked for a new screenshot. Points already earned stay. */
export async function decideProof(ctx: Ctx, fileId: string, input: { ok: boolean; note?: string }) {
  if (!hasPerm(ctx, 'review:decide')) throw forbidden();
  const f = await prisma.file.findFirst({ where: { id: fileId, tenantId: ctx.tenantId, entityType: 'level_evidence' }, select: { id: true, ownerId: true } });
  if (!f) throw notFound('Screenshot not found.');
  if (f.ownerId === ctx.userId) throw forbidden('You cannot check your own proof.');
  const note = (input.note ?? '').trim();
  if (!input.ok && note.length < 10) throw badRequest('Tell the learner what the new screenshot should show.');
  const item = (await proofChecks(ctx)).find(x => x.fileId === fileId);
  if (!item) throw conflict('This proof is not waiting for a check.');
  const day = /^(?:day|step):(\d+)/.exec(item.place)?.[1];
  await prisma.$transaction(async tx => {
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'proof.checked', resourceType: 'File', resourceId: fileId, after: { ok: input.ok, note } });
    if (!input.ok) await notify(tx, ctx.tenantId, f.ownerId, 'proof_new_screenshot', { title: 'Please replace a screenshot', body: `${item.title}: ${note}`.slice(0, 500), href: `/levels/${item.level}${day ? `/days/${day}` : ''}`, tone: 'warn' });
  });
  return { ok: input.ok };
}

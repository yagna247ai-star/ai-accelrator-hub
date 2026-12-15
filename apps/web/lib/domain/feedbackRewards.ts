/**
 * XP and badges for ideas and reports (spec section 7). Rules are in feedbackRewardsCore.ts.
 * Each function takes a transaction. Callers run them in a transaction of their own, AFTER the idea or report is saved:
 * a failed or doubled award can then never lose what the learner wrote (a unique-key clash inside the saving
 * transaction would abort it in Postgres).
 */
import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { awardXp } from './xp';
import { evaluateBadges } from './badges';
import { effectivePerms } from '@/lib/server/rbac';
import { dayKey, ERASED } from './feedbackCore';
import { XP, planSubmissionXp, slotKeysFor, ideaPlannedKey, type SlotPlan } from './feedbackRewardsCore';

type Tx = PrismaClient | Prisma.TransactionClient;
export type Reward = { awarded: boolean; amount: number; cappedToday: boolean; badges: string[] };
const NONE: Reward = { awarded: false, amount: 0, cappedToday: false, badges: [] };

/** An admin's own items earn nothing (spec section 7, self-dealing). Staff means the institute:manage permission, or a Super Admin. */
export async function userIsStaff(tx: Tx, tenantId: string, userId: string): Promise<boolean> {
  const u = await tx.user.findUnique({ where: { id: userId }, select: { globalRole: true } });
  if (u?.globalRole === 'super_admin') return true;
  const m = await tx.membership.findFirst({ where: { tenantId, userId, status: 'active' }, include: { role: true } });
  return !!m && effectivePerms(m.role.code, m.grants, m.revokes).includes('institute:manage');
}

/** Pays one of the day's three contribution slots. Returns what happened; the plan says why not when nothing was paid. */
async function payContribution(tx: Tx, a: { tenantId: string; userId: string; amount: number; source: string; authorIsStaff: boolean; metadata: Record<string, unknown> }): Promise<{ plan: SlotPlan; awarded: boolean }> {
  const keys = slotKeysFor(a.tenantId, a.userId, dayKey(new Date()));
  const rows = await tx.xpLedger.findMany({ where: { idempotencyKey: { in: keys } }, select: { idempotencyKey: true } });
  const taken = keys.map((k, i) => (rows.some(r => r.idempotencyKey === k) ? i + 1 : 0)).filter(Boolean);
  const plan = planSubmissionXp({ taken, authorIsStaff: a.authorIsStaff, amount: a.amount });
  if (!plan.slot) return { plan, awarded: false };
  const r = await awardXp(tx, { tenantId: a.tenantId, userId: a.userId, amount: plan.amount, source: a.source, idempotencyKey: keys[plan.slot - 1], metadata: a.metadata });
  return { plan, awarded: r.awarded };
}

/** +10 for an idea, for the first three contributions of the day. Badges are checked even when no XP is paid. */
export async function rewardIdeaSubmitted(tx: Tx, a: { tenantId: string; userId: string; ideaId: string }): Promise<Reward> {
  const staff = await userIsStaff(tx, a.tenantId, a.userId);
  const { plan, awarded } = await payContribution(tx, { ...a, amount: XP.ideaSubmitted, source: 'idea_submitted', authorIsStaff: staff, metadata: { ideaId: a.ideaId } });
  const badges = staff ? [] : await evaluateBadges(tx, a.tenantId, a.userId);
  return { awarded, amount: awarded ? plan.amount : 0, cappedToday: plan.reason === 'daily_cap', badges };
}

/** +25 once, when the idea first reaches Planned or Shipped. Not capped. None for the admin's own idea. */
export async function rewardIdeaPlanned(tx: Tx, a: { tenantId: string; ideaId: string; authorId: string; actorId: string }): Promise<Reward> {
  if (a.authorId === ERASED || a.actorId === a.authorId || await userIsStaff(tx, a.tenantId, a.authorId)) return NONE;
  const r = await awardXp(tx, { tenantId: a.tenantId, userId: a.authorId, amount: XP.ideaPlanned, source: 'idea_planned', idempotencyKey: ideaPlannedKey(a.ideaId), metadata: { ideaId: a.ideaId } });
  return { awarded: r.awarded, amount: r.amount, cappedToday: false, badges: await evaluateBadges(tx, a.tenantId, a.authorId) };
}

/** Badge check after an idea ships (Shaper), whether or not XP was paid. */
export const checkBadges = (tx: Tx, tenantId: string, userId: string) => evaluateBadges(tx, tenantId, userId);

/**
 * +10 when an admin confirms a report, from the same three daily slots. Once per report, even if it is reopened and confirmed again.
 * The once-only mark is confirmXpAt on the report: it is claimed with "update where confirmXpAt is null", and only the call
 * that changed a row may pay. If no slot was free (daily cap), the claim is given back so a later confirmation can still pay.
 */
export async function rewardIssueConfirmed(tx: Tx, a: { tenantId: string; issueId: string; reporterId: string; actorId: string }): Promise<Reward> {
  if (a.reporterId === ERASED || a.actorId === a.reporterId) return NONE;
  const staff = await userIsStaff(tx, a.tenantId, a.reporterId);
  if (staff) return NONE;
  const claim = await tx.issueReport.updateMany({ where: { id: a.issueId, tenantId: a.tenantId, confirmXpAt: null }, data: { confirmXpAt: new Date() } });
  if (claim.count !== 1) return { ...NONE, badges: await evaluateBadges(tx, a.tenantId, a.reporterId) };
  const { plan, awarded } = await payContribution(tx, { tenantId: a.tenantId, userId: a.reporterId, amount: XP.issueConfirmed, source: 'issue_confirmed', authorIsStaff: false, metadata: { issueId: a.issueId } });
  if (!awarded) await tx.issueReport.updateMany({ where: { id: a.issueId, tenantId: a.tenantId }, data: { confirmXpAt: null } });
  return { awarded, amount: awarded ? plan.amount : 0, cappedToday: plan.reason === 'daily_cap', badges: await evaluateBadges(tx, a.tenantId, a.reporterId) };
}

/**
 * Runs a reward in its own transaction. A clash on the unique key means two requests took the same slot at once: it is tried
 * once more (the second try sees the slot taken and uses the next free one, or finds the award already made). Any other
 * failure is logged and never loses the saved item.
 */
export async function settle(fn: (tx: Prisma.TransactionClient) => Promise<Reward>, retries = 1): Promise<Reward> {
  try { return await prisma.$transaction(fn); }
  catch (e) {
    if ((e as { code?: string })?.code === 'P2002') return retries > 0 ? settle(fn, retries - 1) : NONE;
    console.error('[feedback] reward failed', e);
    return NONE;
  }
}

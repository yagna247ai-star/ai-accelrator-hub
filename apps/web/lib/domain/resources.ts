/**
 * Resources, P0 (docs/RESOURCES_MODULE_SPEC.md): reads what a learner did from the existing tables and turns it into Recall Cards.
 * Read-only: nothing here writes to a table that learning, grading or XP depend on. Every query is for the signed-in learner only.
 */
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, forbidden, notFound } from '@/lib/server/errors';
import { audit } from '@/lib/server/audit';
import { buildActivityPack, buildLevelPack, type ActivityFact, type ActivityPack, type LevelFacts, type Pack, type PlanItem } from '@/lib/resources/packCore';
import { renderLevelPdf } from '@/lib/resources/pdf';

/* eslint-disable @typescript-eslint/no-explicit-any */
const json = (raw: string | null | undefined): any => { try { return raw ? JSON.parse(raw) : {}; } catch { return {}; } };
const today = () => new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

type ActionRow = { id: string; levelId: string; text: string; status: string; source: string };
type EnrollmentLoad = { id: string; journeyTitle: string; levels: { id: string; code: string; idx: number; title: string }[]; facts: Map<string, LevelFacts>; actions: ActionRow[] };

async function loadEnrollment(ctx: Ctx, enrollmentId: string, journeyTitle: string, journeyId: string): Promise<EnrollmentLoad> {
  const [levels, progress, profile, actions] = await Promise.all([
    prisma.level.findMany({ where: { journeyId, isPublished: true }, orderBy: { idx: 'asc' }, select: { id: true, code: true, idx: true, title: true, activities: { orderBy: { idx: 'asc' }, select: { idx: true, title: true, config: true } } } }),
    prisma.progress.findMany({
      where: { enrollmentId, userId: ctx.userId, tenantId: ctx.tenantId },
      include: { activityProgress: true, bossProgress: true, submissions: { orderBy: { submittedAt: 'desc' }, take: 1, include: { reviews: { orderBy: { reviewedAt: 'desc' }, take: 1, include: { rubric: { select: { passThreshold: true } } } } } } },
    }),
    prisma.learnerProfile.findFirst({ where: { tenantId: ctx.tenantId, userId: ctx.userId }, select: { answers: true } }),
    prisma.improvementAction.findMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId }, orderBy: { createdAt: 'asc' }, select: { id: true, levelId: true, text: true, status: true, source: true } }),
  ]);
  const goal: string | null = typeof json(profile?.answers).goal === 'string' ? json(profile?.answers).goal : null;
  const byLevel = new Map(progress.map(p => [p.levelId, p]));
  const generatedOn = today();
  const facts = new Map<string, LevelFacts>();
  // Activity progress is keyed by activity id, so map each level's activity index to its id.
  const actIds = await prisma.activity.findMany({ where: { levelId: { in: levels.map(l => l.id) } }, select: { id: true, levelId: true, idx: true } });
  for (const lv of levels) {
    const pr = byLevel.get(lv.id); if (!pr) continue;
    const sub = pr.submissions[0]; const rv = sub?.reviews[0];
    const acts: ActivityFact[] = lv.activities.map(a => {
      const id = actIds.find(x => x.levelId === lv.id && x.idx === a.idx)?.id; const ap = pr.activityProgress.find(x => x.activityId === id);
      const cfg = json(a.config);
      const state = pr.state === 'locked' ? 'locked' : ((ap?.state as ActivityFact['state']) ?? 'pending');
      return { idx: a.idx, kind: String(cfg.kind ?? ''), title: a.title, state, data: json(ap?.data), cfg, minutesSpent: null };
    });
    const hr = json(pr.bossProgress?.harnessResult);
    const boss = pr.bossProgress && Number.isFinite(Number(hr.best)) ? { best: Number(hr.best), total: Number(hr.total) || 5, attempts: pr.bossProgress.attempts } : null;
    facts.set(lv.id, {
      learner: ctx.name, journey: journeyTitle, levelIdx: lv.idx, levelTitle: lv.title, levelState: pr.state, activities: acts, attempts: pr.attempts,
      review: rv ? { verdict: rv.verdict, score: rv.weightedAvg ?? null, rubric: Object.fromEntries(Object.entries(json(rv.rubricScores)).filter(([, v]) => typeof v === 'number')) as Record<string, number>, passThreshold: rv.rubric?.passThreshold ?? 3, feedback: rv.feedbackMd ?? '', ai: rv.isAiReview } : null,
      boss, minutesSpent: null, estMinutes: acts.reduce((n, a) => n + (Number(a.cfg.estMinutes) || 0), 0), goal, previous: null, generatedOn,
      plan: actions.filter(a => a.levelId === lv.id).map(a => ({ text: a.text, status: a.status as PlanItem['status'] })),
    });
  }
  // The previous level in the same journey, for "last time to this time" (one step back, no further).
  for (const lv of levels) { const f = facts.get(lv.id); const prev = levels.find(l => l.idx === lv.idx - 1); const pf = prev ? facts.get(prev.id) : undefined; if (f && pf) f.previous = { ...pf, previous: null }; }
  return { id: enrollmentId, journeyTitle, levels, facts, actions };
}

async function myEnrollments(ctx: Ctx) {
  if (!hasPerm(ctx, 'learn:self')) throw forbidden();
  return prisma.enrollment.findMany({ where: { userId: ctx.userId, tenantId: ctx.tenantId, state: { in: ['active', 'completed'] } }, orderBy: { enrolledAt: 'asc' }, select: { id: true, journeyId: true, journey: { select: { title: true } } } });
}

export type ResourceLevel = { levelId: string; idx: number; title: string; state: string; pack: Pack | null; activities: (ActivityPack & { idx: number })[]; actions: { id: string; text: string; status: string; source: string }[]; suggestions: { action: string; how: string }[] };
export type ResourceJourney = { title: string; levels: ResourceLevel[] };

/** Every level of the learner's journeys with its Recall Card summary and its six activities. Locked levels carry no card. */
export async function listResources(ctx: Ctx): Promise<ResourceJourney[]> {
  const out: ResourceJourney[] = [];
  for (const e of await myEnrollments(ctx)) {
    const L = await loadEnrollment(ctx, e.id, e.journey.title, e.journeyId);
    out.push({
      title: e.journey.title,
      levels: L.levels.map(lv => {
        const f = L.facts.get(lv.id);
        if (!f || f.levelState === 'locked') return { levelId: lv.id, idx: lv.idx, title: lv.title, state: f?.levelState ?? 'locked', pack: null, activities: [], actions: [], suggestions: [] };
        const pack = buildLevelPack(f); const mine = L.actions.filter(a => a.levelId === lv.id && a.status !== 'dropped'); const have = new Set(mine.map(a => a.text.toLowerCase()));
        return { levelId: lv.id, idx: lv.idx, title: lv.title, state: f.levelState, pack, activities: f.activities.map(a => ({ ...buildActivityPack(f, a.idx)!, idx: a.idx })), actions: mine.map(a => ({ id: a.id, text: a.text, status: a.status, source: a.source })), suggestions: pack.improve.filter(i => !have.has(i.action.toLowerCase())) };
      }),
    });
  }
  return out;
}

/** The one PDF of a level: card, every activity, plan and check. Only for the signed-in learner's own level; anything else is "not found". */
export async function levelPdf(ctx: Ctx, levelId: string): Promise<{ bytes: Uint8Array; filename: string }> {
  for (const e of await myEnrollments(ctx)) {
    const L = await loadEnrollment(ctx, e.id, e.journey.title, e.journeyId);
    const lv = L.levels.find(l => l.id === levelId); const f = L.facts.get(levelId);
    if (!lv) continue;
    // A level of the learner's journey they have not reached yet has no progress row: it is locked, as the list shows it.
    if (!f || f.levelState === 'locked') throw notFound('This level is not open yet.');
    const level = buildLevelPack(f);
    const acts = f.activities.map(a => buildActivityPack(f, a.idx)).filter((a): a is NonNullable<typeof a> => !!a);
    const slug = `${e.journey.title}-level-${lv.idx}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const bytes = await renderLevelPdf(level, acts);
    await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'resources.pdf_opened', resourceType: 'Level', resourceId: levelId, after: {} });
    return { bytes, filename: `${slug}-recall.pdf` };
  }
  throw notFound('That level is not part of your journeys.');
}

/* ───────── the learner's own plan (P1b) ───────── */
const PII = [/\b[6-9]\d{9}\b/, /\b[\w.+-]+@[\w-]+\.[\w.]+\b/, /\b\d{4}\s?\d{4}\s?\d{4}\b/]; // Indian mobile, email, 12-digit ID-like numbers
export const actionSchema = z.object({ levelId: z.string().max(40), text: z.string({ error: 'Write what you will do.' }).trim().min(6, 'Write at least a few words.').max(140, 'Keep it under 140 characters.'), source: z.enum(['learner', 'suggested']).default('learner') });
export const actionStatusSchema = z.object({ status: z.enum(['open', 'done', 'dropped']) });
const MAX_OPEN = 20;

export async function addAction(ctx: Ctx, input: z.infer<typeof actionSchema>) {
  if (!hasPerm(ctx, 'learn:self')) throw forbidden();
  if (PII.some(re => re.test(input.text))) throw badRequest('Remove phone numbers, email addresses or ID numbers.', { text: 'Remove personal numbers.' });
  const mine = await prisma.progress.findFirst({ where: { levelId: input.levelId, userId: ctx.userId, tenantId: ctx.tenantId }, select: { id: true } });
  if (!mine) throw notFound('That level is not part of your journeys.');
  const open = await prisma.improvementAction.findMany({ where: { userId: ctx.userId, tenantId: ctx.tenantId, levelId: input.levelId, status: 'open' }, select: { id: true, text: true } });
  const same = open.find(a => a.text.toLowerCase() === input.text.toLowerCase());
  if (same) return { id: same.id, existing: true as const };
  if (open.length >= MAX_OPEN) throw badRequest(`You already have ${MAX_OPEN} open actions for this level. Finish or drop one first.`);
  const row = await prisma.improvementAction.create({ data: { tenantId: ctx.tenantId, userId: ctx.userId, levelId: input.levelId, text: input.text, source: input.source } });
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'resources.action_added', resourceType: 'ImprovementAction', resourceId: row.id, after: { source: input.source } });
  return { id: row.id, existing: false as const };
}

export async function setActionStatus(ctx: Ctx, id: string, status: 'open' | 'done' | 'dropped') {
  if (!hasPerm(ctx, 'learn:self')) throw forbidden();
  const row = await prisma.improvementAction.findFirst({ where: { id, userId: ctx.userId, tenantId: ctx.tenantId } });
  if (!row) throw notFound('That action is not yours or no longer exists.');
  await prisma.improvementAction.update({ where: { id }, data: { status, doneAt: status === 'done' ? new Date() : null } });
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: `resources.action_${status}`, resourceType: 'ImprovementAction', resourceId: id });
  return { ok: true as const, status };
}

/**
 * Capability placement and harder tiers (docs/CAPABILITY_PLACEMENT_SPEC.md §3 to §5).
 * Self-ratings and placement scores, the learner and staff matrix, tier templates, automatic assignment at a level's
 * first day, staff override, stepping down, and the tier badge. Every read and write is scoped to the caller's tenant.
 */
import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, conflict, forbidden, notFound } from '@/lib/server/errors';
import { audit, notify } from '@/lib/server/audit';
import { levelSkillMap, type LevelInput, type Skill } from './capabilityCore';
import { PILOT_JOURNEY_SLUG } from './capabilityClaims';
import {
  SKILLS, isSkill, ratingRows, placementQuestions, gradePlacement, nextPlacementAt, skillScores, resumeBySkill,
  defaultTemplate, templateFrom, parseRules, decideTier, learnerMayChoose,
  type Evidence, type SkillScore, type Tier, type TierTemplate, type TierRules,
} from './capabilityPlacementCore';

type Tx = PrismaClient | Prisma.TransactionClient;

const parseTopics = (tags: string | null): string[] => {
  try { const v = JSON.parse(tags ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; }
};

function assertLearner(ctx: Ctx) {
  if (!hasPerm(ctx, 'learn:self')) throw forbidden();
}

/* ---------- evidence and scores ---------- */

async function evidenceOf(tx: Tx, tenantId: string, userIds: string[]): Promise<Map<string, Evidence>> {
  const [ratings, claims] = await Promise.all([
    tx.skillRating.findMany({ where: { tenantId, userId: { in: userIds } }, select: { userId: true, skill: true, source: true, score: true } }),
    tx.skillClaim.findMany({ where: { tenantId, userId: { in: userIds } }, select: { userId: true, skill: true, status: true } }),
  ]);
  const out = new Map<string, Evidence>(userIds.map(u => [u, { placement: {}, resume: {}, self: {} }]));
  for (const r of ratings) {
    const e = out.get(r.userId); if (!e || !isSkill(r.skill)) continue;
    if (r.source === 'placement') e.placement[r.skill] = r.score; else if (r.source === 'self') e.self[r.skill] = r.score;
  }
  const byUser = new Map<string, { skill: string; status: string }[]>();
  for (const c of claims) byUser.set(c.userId, [...(byUser.get(c.userId) ?? []), c]);
  for (const [u, rows] of byUser) { const e = out.get(u); if (e) e.resume = resumeBySkill(rows); }
  return out;
}

async function scoresOf(tx: Tx, tenantId: string, userId: string): Promise<SkillScore[]> {
  return skillScores((await evidenceOf(tx, tenantId, [userId])).get(userId)!);
}

/* ---------- templates (§3.4) ---------- */

type PilotLevel = { id: string; code: string; title: string; idx: number };
export type TemplateView = { levelId: string; levelCode: string; levelTitle: string; saved: boolean; template: TierTemplate | null };

async function pilotLevels(tx: Tx, tenantId: string): Promise<(PilotLevel & { topics: string[] })[]> {
  const rows = await tx.level.findMany({
    where: { tenantId, isPublished: true, journey: { slug: PILOT_JOURNEY_SLUG } },
    select: { id: true, code: true, title: true, idx: true, tags: true }, orderBy: { idx: 'asc' },
  });
  return rows.map(r => ({ id: r.id, code: r.code, title: r.title, idx: r.idx, topics: parseTopics(r.tags) }));
}

function toTemplate(row: { name: string; skill: string; threshold: number; rules: string; active: boolean }): TierTemplate | null {
  if (!isSkill(row.skill)) return null;
  return { name: row.name, skill: row.skill, threshold: row.threshold, rules: parseRules(row.rules), active: row.active };
}

/** AC-6: saved templates, or the default built from each pilot level. */
export async function templates(tx: Tx, tenantId: string): Promise<TemplateView[]> {
  const levels = await pilotLevels(tx, tenantId);
  const { map } = levelSkillMap(levels.map((l): LevelInput => ({ code: l.code, title: l.title, topics: l.topics })));
  const saved = new Map((await tx.levelTier.findMany({ where: { tenantId, levelId: { in: levels.map(l => l.id) } } })).map(r => [r.levelId, r]));
  return levels.map(l => {
    const s = saved.get(l.id);
    return { levelId: l.id, levelCode: l.code, levelTitle: l.title, saved: !!s, template: s ? toTemplate(s) : defaultTemplate({ code: l.code, title: l.title, topics: l.topics }, map[l.code] ?? []) };
  });
}

async function templateFor(tx: Tx, tenantId: string, levelId: string): Promise<TemplateView | null> {
  return (await templates(tx, tenantId)).find(t => t.levelId === levelId) ?? null;
}

/* ---------- learner matrix (§3.8) ---------- */

export type LearnerMatrix = { scores: SkillScore[]; tiers: { levelCode: string; levelTitle: string; tier: Tier; mode: string; name: string | null }[]; placement: Partial<Record<Skill, string | null>> };

async function tiersOf(tx: Tx, tenantId: string, userId: string, views: TemplateView[]) {
  const rows = await tx.tierAssignment.findMany({ where: { tenantId, userId }, select: { levelId: true, tier: true, mode: true } });
  const byLevel = new Map(views.map(v => [v.levelId, v]));
  return rows.filter(r => byLevel.has(r.levelId)).map(r => {
    const v = byLevel.get(r.levelId)!;
    return { levelCode: v.levelCode, levelTitle: v.levelTitle, tier: r.tier as Tier, mode: r.mode, name: v.template?.name ?? null };
  });
}

/** AC-14: the learner's own scores and tiers. */
export async function myMatrix(ctx: Ctx, now = new Date()): Promise<LearnerMatrix> {
  assertLearner(ctx);
  const views = await templates(prisma, ctx.tenantId);
  const placed = await prisma.skillRating.findMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId, source: 'placement' }, select: { skill: true, updatedAt: true } });
  const placement: LearnerMatrix['placement'] = {};
  for (const p of placed) if (isSkill(p.skill)) placement[p.skill] = nextPlacementAt(p.updatedAt, now)?.toISOString() ?? null;
  return { scores: await scoresOf(prisma, ctx.tenantId, ctx.userId), tiers: await tiersOf(prisma, ctx.tenantId, ctx.userId, views), placement };
}

/** AC-1, AC-15: replace the learner's self-ratings. Open to minors: ratings only, no documents. */
export async function saveSelfRatings(ctx: Ctx, ratings: unknown): Promise<LearnerMatrix> {
  assertLearner(ctx);
  const r = ratingRows(ratings);
  if ('problem' in r) throw badRequest(r.problem);
  await prisma.$transaction(async tx => {
    await tx.skillRating.deleteMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId, source: 'self' } });
    if (r.rows.length) await tx.skillRating.createMany({ data: r.rows.map(x => ({ tenantId: ctx.tenantId, userId: ctx.userId, skill: x.skill, source: 'self', score: x.score })) });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'capability.self_rated', resourceType: 'SkillRating', after: { skills: r.rows.length } });
  });
  return myMatrix(ctx);
}

/* ---------- placement (§3.2) ---------- */

async function lastPlacement(tenantId: string, userId: string, skill: Skill) {
  return prisma.skillRating.findUnique({ where: { tenantId_userId_skill_source: { tenantId, userId, skill, source: 'placement' } }, select: { score: true, updatedAt: true } });
}

/** AC-2: questions and choices only, and when the next attempt opens. */
export async function placementCheck(ctx: Ctx, skill: unknown, now = new Date()) {
  assertLearner(ctx);
  if (!isSkill(skill)) throw badRequest('Choose one of the nine skills.');
  const last = await lastPlacement(ctx.tenantId, ctx.userId, skill);
  return { skill, questions: placementQuestions(skill), lastScore: last?.score ?? null, nextAt: nextPlacementAt(last?.updatedAt, now)?.toISOString() ?? null };
}

/** AC-3, AC-4: grade, refuse inside 24 hours, keep the latest score. */
export async function submitPlacement(ctx: Ctx, skill: unknown, answers: unknown, now = new Date()) {
  assertLearner(ctx);
  if (!isSkill(skill)) throw badRequest('Choose one of the nine skills.');
  const graded = gradePlacement(skill, answers);
  if (!graded) throw badRequest('Answer every question once.');
  const last = await lastPlacement(ctx.tenantId, ctx.userId, skill);
  const opens = nextPlacementAt(last?.updatedAt, now);
  if (opens) throw conflict(`You can take the ${skill} check again after ${opens.toISOString()}.`);
  await prisma.$transaction(async tx => {
    await tx.skillRating.upsert({
      where: { tenantId_userId_skill_source: { tenantId: ctx.tenantId, userId: ctx.userId, skill, source: 'placement' } },
      update: { score: graded.score, updatedAt: now },
      create: { tenantId: ctx.tenantId, userId: ctx.userId, skill, source: 'placement', score: graded.score, createdAt: now, updatedAt: now },
    });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'capability.placement_taken', resourceType: 'SkillRating', after: { skill, score: graded.score } });
  });
  return graded;
}

/* ---------- assignment (§3.5) ---------- */

export type DayTier = { tier: Tier; name: string | null; rules: TierRules | null; mode: string | null };
const STANDARD: DayTier = { tier: 'standard', name: null, rules: null, mode: null };

/**
 * AC-7, AC-8, AC-16: the learner's tier for a level, decided and stored at the first visit to one of its days.
 * A stored tier never changes with new scores. Levels outside the pilot journey are standard and store nothing.
 */
export async function tierForDay(ctx: Ctx, levelId: string): Promise<DayTier> {
  if (!hasPerm(ctx, 'learn:self')) return STANDARD;
  const view = await templateFor(prisma, ctx.tenantId, levelId);
  if (!view) return STANDARD;
  const existing = await prisma.tierAssignment.findUnique({ where: { tenantId_userId_levelId: { tenantId: ctx.tenantId, userId: ctx.userId, levelId } }, select: { tier: true, mode: true } });
  const shown = (tier: Tier, mode: string): DayTier => tier === 'advanced' && view.template
    ? { tier, name: view.template.name, rules: view.template.rules, mode } : { tier: 'standard', name: null, rules: null, mode };
  if (existing) return shown(existing.tier as Tier, existing.mode);
  const tier = decideTier(view.template, await scoresOf(prisma, ctx.tenantId, ctx.userId));
  const row = await prisma.tierAssignment.upsert({
    where: { tenantId_userId_levelId: { tenantId: ctx.tenantId, userId: ctx.userId, levelId } },
    update: {}, create: { tenantId: ctx.tenantId, userId: ctx.userId, levelId, tier, mode: 'auto' },
    select: { tier: true, mode: true },
  });
  return shown(row.tier as Tier, row.mode);
}

async function pilotLevelByCode(tenantId: string, code: unknown) {
  if (typeof code !== 'string' || !code) throw badRequest('Choose a level.');
  const level = await prisma.level.findFirst({ where: { tenantId, code, journey: { slug: PILOT_JOURNEY_SLUG } }, select: { id: true, code: true, title: true } });
  if (!level) throw notFound('Level not found.');
  return level;
}

/** AC-10: a learner may step down to standard on a level; stepping up is refused. */
export async function chooseTier(ctx: Ctx, levelCode: unknown, tier: unknown) {
  assertLearner(ctx);
  if (!learnerMayChoose(tier)) throw forbidden('You can only switch to the standard version. Staff can move you up.');
  const level = await pilotLevelByCode(ctx.tenantId, levelCode);
  return prisma.$transaction(async tx => {
    const row = await tx.tierAssignment.upsert({
      where: { tenantId_userId_levelId: { tenantId: ctx.tenantId, userId: ctx.userId, levelId: level.id } },
      update: { tier: 'standard', mode: 'learner', setById: ctx.userId },
      create: { tenantId: ctx.tenantId, userId: ctx.userId, levelId: level.id, tier: 'standard', mode: 'learner', setById: ctx.userId },
      select: { tier: true, mode: true },
    });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'capability.tier_stepped_down', resourceType: 'Level', resourceId: level.id });
    return { levelCode: level.code, ...row };
  });
}

/* ---------- staff (§3.8, §3.9) ---------- */

/** Learners the caller may see: the tenant's learners, or only their cohort for staff assigned to one (AC-14). */
async function visibleLearners(ctx: Ctx) {
  const cohort = !ctx.superAdmin && ctx.role !== 'tenant_admin' && ctx.cohortId ? ctx.cohortId : null;
  return prisma.membership.findMany({
    where: { tenantId: ctx.tenantId, role: { code: 'learner' }, ...(cohort ? { cohortId: cohort } : {}) },
    select: { userId: true, cohortId: true, user: { select: { name: true, email: true } } }, orderBy: { createdAt: 'asc' },
  });
}

/** AC-9, AC-14: templates and the staff matrix (cohort:read). */
export async function staffMatrix(ctx: Ctx) {
  if (!hasPerm(ctx, 'cohort:read')) throw forbidden();
  const [views, learners] = await Promise.all([templates(prisma, ctx.tenantId), visibleLearners(ctx)]);
  const ids = learners.map(l => l.userId);
  const [ev, rows] = await Promise.all([
    evidenceOf(prisma, ctx.tenantId, ids),
    prisma.tierAssignment.findMany({ where: { tenantId: ctx.tenantId, userId: { in: ids } }, select: { userId: true, levelId: true, tier: true, mode: true } }),
  ]);
  const codeOf = new Map(views.map(v => [v.levelId, v.levelCode]));
  return {
    skills: [...SKILLS],
    templates: views,
    canEdit: hasPerm(ctx, 'cohort:manage'),
    learners: learners.map(l => ({
      userId: l.userId, name: l.user.name || l.user.email, cohortId: l.cohortId,
      scores: skillScores(ev.get(l.userId)!).map(s => ({ skill: s.skill, score: s.score })),
      tiers: rows.filter(r => r.userId === l.userId && codeOf.has(r.levelId)).map(r => ({ levelCode: codeOf.get(r.levelId)!, tier: r.tier, mode: r.mode })),
    })),
  };
}

/** AC-13: staff with cohort:manage save a level's template. */
export async function saveTemplate(ctx: Ctx, levelCode: unknown, input: unknown) {
  if (!hasPerm(ctx, 'cohort:manage')) throw forbidden();
  const r = templateFrom(input);
  if ('problem' in r) throw badRequest(r.problem);
  const level = await pilotLevelByCode(ctx.tenantId, levelCode);
  const t = r.template;
  const data = { name: t.name, skill: t.skill, threshold: t.threshold, rules: JSON.stringify(t.rules), active: t.active, updatedById: ctx.userId };
  await prisma.$transaction(async tx => {
    await tx.levelTier.upsert({ where: { tenantId_levelId: { tenantId: ctx.tenantId, levelId: level.id } }, update: data, create: { tenantId: ctx.tenantId, levelId: level.id, ...data } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'capability.template_saved', resourceType: 'Level', resourceId: level.id, after: t });
  });
  return { levelCode: level.code, template: t };
}

/** AC-9: staff with cohort:manage set or clear a learner's tier for a level. */
export async function overrideTier(ctx: Ctx, userId: unknown, levelCode: unknown, tier: unknown) {
  if (!hasPerm(ctx, 'cohort:manage')) throw forbidden();
  if (tier !== null && tier !== 'standard' && tier !== 'advanced') throw badRequest('The tier is standard, advanced, or none.');
  if (typeof userId !== 'string') throw badRequest('Choose a learner.');
  if (!(await visibleLearners(ctx)).some(l => l.userId === userId)) throw notFound('Learner not found.');
  const level = await pilotLevelByCode(ctx.tenantId, levelCode);
  const where = { tenantId_userId_levelId: { tenantId: ctx.tenantId, userId, levelId: level.id } };
  return prisma.$transaction(async tx => {
    if (tier === null) {
      await tx.tierAssignment.deleteMany({ where: { tenantId: ctx.tenantId, userId, levelId: level.id } });
      await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'capability.tier_cleared', resourceType: 'Level', resourceId: level.id, after: { userId } });
      return { levelCode: level.code, tier: null, mode: null };
    }
    const row = await tx.tierAssignment.upsert({ where, update: { tier, mode: 'staff', setById: ctx.userId }, create: { tenantId: ctx.tenantId, userId, levelId: level.id, tier, mode: 'staff', setById: ctx.userId }, select: { tier: true, mode: true } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'capability.tier_set', resourceType: 'Level', resourceId: level.id, after: { userId, tier } });
    return { levelCode: level.code, ...row };
  });
}

/* ---------- badge (§3.7) ---------- */

/** AC-12: the gold tier badge, once, when a level is first completed on the advanced tier. No XP bonus. */
export async function awardTierBadge(tx: Tx, tenantId: string, userId: string, levelId: string): Promise<string | null> {
  const a = await tx.tierAssignment.findUnique({ where: { tenantId_userId_levelId: { tenantId, userId, levelId } }, select: { tier: true } });
  if (a?.tier !== 'advanced') return null;
  const view = await templateFor(tx, tenantId, levelId);
  const name = view?.template?.name;
  if (!name) return null;
  const code = `adv-${levelId}`;
  const badge = await tx.badge.upsert({ where: { code }, update: {}, create: { tenantId, code, name, tier: 'gold', icon: '🥇', xpBonus: 0 } });
  const have = await tx.userBadge.findUnique({ where: { userId_badgeId: { userId, badgeId: badge.id } }, select: { id: true } });
  if (have) return null;
  await tx.userBadge.create({ data: { userId, badgeId: badge.id } });
  await notify(tx, tenantId, userId, 'badge_earned', { title: `Badge earned: ${badge.name}`, href: '/achievements', tone: 'gold' });
  return badge.code;
}

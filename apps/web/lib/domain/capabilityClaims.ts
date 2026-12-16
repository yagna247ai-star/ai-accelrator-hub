/**
 * Skill claims from a learner's resume (docs/CAPABILITY_CLAIMS_SPEC.md §3.4 to §3.6, §4.2).
 * The resume text is parsed in memory, then only the mapped claims are stored. The text is never written,
 * logged or returned. Phase 1 covers the Data Analytics pilot journey only (decision D6).
 */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { badRequest } from '@/lib/server/errors';
import { audit } from '@/lib/server/audit';
import { assertAdultLearner } from './profileTools';
import { levelSkillMap, parseResumeSkills, claimRows, resumeProblem, type LevelInput, type ClaimRow } from './capabilityCore';

export const PILOT_JOURNEY_SLUG = 'data-analytics-journey';

export type ClaimsView = { levels: { levelCode: string; levelTitle: string; skills: { skill: string; status: string }[] }[] };

function parseTopics(tags: string | null): string[] {
  if (!tags) return [];
  try {
    const v = JSON.parse(tags);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** The published levels of the pilot journey, read from stored level data (§3.2). Nothing is cached in a table. */
async function pilotLevels(tenantId: string): Promise<LevelInput[]> {
  const rows = await prisma.level.findMany({
    where: { tenantId, isPublished: true, journey: { slug: PILOT_JOURNEY_SLUG } },
    select: { code: true, title: true, tags: true },
    orderBy: { idx: 'asc' },
  });
  return rows.map(r => ({ code: r.code, title: r.title, topics: parseTopics(r.tags) }));
}

/** Group claim rows by level for the API (§4.3). Only skill names, statuses and the level's title. */
export function groupByLevel(rows: { levelCode: string; skill: string; status: string }[], titles: Map<string, string>): ClaimsView {
  const byLevel = new Map<string, { skill: string; status: string }[]>();
  for (const r of rows) {
    const list = byLevel.get(r.levelCode) ?? [];
    list.push({ skill: r.skill, status: r.status });
    byLevel.set(r.levelCode, list);
  }
  return { levels: [...byLevel.entries()].map(([levelCode, skills]) => ({ levelCode, levelTitle: titles.get(levelCode) ?? levelCode, skills })) };
}

/** Level codes to titles for the pilot journey (tenant-scoped). */
async function pilotLevelTitles(tenantId: string): Promise<Map<string, string>> {
  const rows = await prisma.level.findMany({ where: { tenantId, journey: { slug: PILOT_JOURNEY_SLUG } }, select: { code: true, title: true } });
  return new Map(rows.map(r => [r.code, r.title]));
}

/**
 * AC-2, AC-3, AC-4, AC-5, AC-6: parse the text, replace this learner's resume claims, and return the claims.
 * The text stays in this function's memory and is dropped when it returns.
 */
export async function saveResumeClaims(ctx: Ctx, text: unknown): Promise<ClaimsView> {
  await assertAdultLearner(ctx);
  const raw = typeof text === 'string' ? text : '';
  const problem = resumeProblem(raw);
  if (problem === 'empty') throw badRequest('Paste or upload your resume first.');
  if (problem === 'too_long') throw badRequest('That resume is too long. Paste the skills section, up to 30,000 characters.');

  const levels = await pilotLevels(ctx.tenantId);
  const { map } = levelSkillMap(levels);
  const rows: ClaimRow[] = claimRows(parseResumeSkills(raw), map);

  await prisma.$transaction(async tx => {
    await tx.skillClaim.deleteMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId, source: 'resume' } });
    if (rows.length) {
      await tx.skillClaim.createMany({
        data: rows.map(r => ({ tenantId: ctx.tenantId, userId: ctx.userId, skill: r.skill, levelCode: r.levelCode, status: r.status, source: 'resume' })),
      });
    }
    // Counts only. The resume text is never written to the audit log.
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'capability.resume_parsed', resourceType: 'SkillClaim', after: { claims: rows.length } });
  });

  return groupByLevel(rows, new Map(levels.map(l => [l.code, l.title])));
}

/** AC-9: a learner reads only their own claims, in their own tenant. */
export async function listClaims(ctx: Ctx): Promise<ClaimsView> {
  await assertAdultLearner(ctx);
  const rows = await prisma.skillClaim.findMany({
    where: { tenantId: ctx.tenantId, userId: ctx.userId },
    select: { levelCode: true, skill: true, status: true },
    orderBy: [{ levelCode: 'asc' }, { skill: 'asc' }],
  });
  return groupByLevel(rows, await pilotLevelTitles(ctx.tenantId));
}

/** AC-7: deletes every resume claim of this learner. */
export async function deleteResumeClaims(ctx: Ctx): Promise<{ deleted: number }> {
  await assertAdultLearner(ctx);
  return prisma.$transaction(async tx => {
    const out = await tx.skillClaim.deleteMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId, source: 'resume' } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'capability.resume_deleted', resourceType: 'SkillClaim', after: { deleted: out.count } });
    return { deleted: out.count };
  });
}

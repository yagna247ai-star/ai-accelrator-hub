/**
 * Hackathon Season (docs/specs/HACKATHON_MODULES_SPEC.md): save, publish and read a season.
 * Rules live in hackathonSeasonCore.ts. A weekly task is an existing level activity, so submissions, reviews,
 * appeals, XP and /ranks stay in their current modules (AC-5, AC-6, AC-9). No row = an ordinary weekend hackathon.
 */
import { ZodError } from 'zod';
import { guestScope, isGuest } from './hackathonGuestCore';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, forbidden, notFound } from '@/lib/server/errors';
import { audit, notifyMany } from '@/lib/server/audit';
import { openTaskStatus } from './seasonPathCore';
import {
  parseSeason, publishProblems, seasonSchedule, weekStates, seasonVisible, taskStatus, seasonWeekEvents, WEEK0_CHECKLIST,
  type SeasonConfig, type TaskStatus,
} from './hackathonSeasonCore';

const staff = (ctx: Ctx) => hasPerm(ctx, 'cohort:manage');

async function hackathonFor(ctx: Ctx, id: string) {
  const h = await prisma.hackathon.findFirst({ where: { id, tenantId: ctx.tenantId, ...guestScope(ctx) }, include: { season: true, cohort: { select: { id: true, name: true, journeyId: true } } } });
  if (!h) throw notFound('Hackathon not found.');
  return h;
}

function readConfig(json: string): SeasonConfig | null {
  try { return parseSeason(JSON.parse(json)); } catch { return null; }
}

/** The season path (seasonPath.ts) is stored in the same JSON under "path"; the schedule schema drops unknown keys, so keep it on save. */
function keepPath(configJson: string, previous: string | null | undefined): string {
  let prev: unknown;
  try { prev = (JSON.parse(previous ?? '{}') as { path?: unknown }).path; } catch { prev = undefined; }
  return prev === undefined ? configJson : JSON.stringify({ ...JSON.parse(configJson), path: prev });
}

function parseOrThrow(input: unknown): SeasonConfig {
  try { return parseSeason(input); } catch (e) {
    if (e instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const i of e.issues) fields[i.path.join('.') || 'season'] ??= i.message;
      throw badRequest('The season needs a few fixes.', fields);
    }
    throw e;
  }
}

/** Levels and activities of the cohort's course, for the Builder's task pickers and the publish check. */
async function courseLevels(journeyId: string | null) {
  if (!journeyId) return [];
  const levels = await prisma.level.findMany({ where: { journeyId }, orderBy: { idx: 'asc' }, select: { code: true, title: true, idx: true, isPublished: true, activities: { orderBy: { idx: 'asc' }, select: { idx: true, title: true } } } });
  return levels;
}

/** Problems that need the database: each task must be a published level activity of the cohort's course. */
function courseProblems(c: SeasonConfig, levels: Awaited<ReturnType<typeof courseLevels>>, hasCourse: boolean): string[] {
  if (!hasCourse) return ['Give this hackathon\'s cohort a course first (Settings → Cohorts), so weekly tasks can use its activities.'];
  const out: string[] = [];
  const refs = [...(c.week0 ? [{ week: 0, levelCode: c.week0.levelCode, activityIdx: c.week0.activityIdx }] : []), ...c.tasks];
  for (const t of refs) {
    const lv = levels.find(l => l.code === t.levelCode);
    if (!lv) out.push(`Week ${t.week}: level ${t.levelCode} is not in this cohort's course.`);
    else if (!lv.isPublished) out.push(`Week ${t.week}: level ${t.levelCode} is still a draft; publish it before using it.`);
    else if (!lv.activities.some(a => a.idx === t.activityIdx)) out.push(`Week ${t.week}: level ${t.levelCode} has no activity ${t.activityIdx}.`);
  }
  return out;
}

/** Builder data for staff: the saved season (or none), the course's levels and what still blocks publishing. */
export async function seasonEditor(ctx: Ctx, hackathonId: string) {
  if (!staff(ctx)) throw forbidden();
  const h = await hackathonFor(ctx, hackathonId);
  const levels = await courseLevels(h.cohort?.journeyId ?? null);
  const config = h.season ? readConfig(h.season.configJson) : null;
  return {
    hackathon: { id: h.id, slug: h.slug, title: h.title, status: h.status },
    cohort: h.cohort ? { id: h.cohort.id, name: h.cohort.name, hasCourse: !!h.cohort.journeyId } : null,
    levels,
    config,
    publishedAt: h.season?.publishedAt ?? null,
    problems: config ? [...publishProblems(config), ...(config.audience === 'everyone' ? [] : courseProblems(config, levels, !!h.cohort?.journeyId))] : [],
  };
}

/** The Seasons module list: every season in this institution, newest first. Staff only; tenant-scoped. */
export async function listSeasons(ctx: Ctx) {
  if (!staff(ctx)) throw forbidden();
  const rows = await prisma.hackathonSeason.findMany({
    where: { tenantId: ctx.tenantId },
    orderBy: { updatedAt: 'desc' },
    select: {
      publishedAt: true, updatedAt: true,
      hackathon: { select: { id: true, slug: true, title: true, status: true, cohort: { select: { name: true } } } },
    },
  });
  return rows.map(r => ({
    id: r.hackathon.id, slug: r.hackathon.slug, title: r.hackathon.title, status: r.hackathon.status,
    cohort: r.hackathon.cohort?.name ?? null, publishedAt: r.publishedAt, updatedAt: r.updatedAt,
  }));
}

/** Save the draft (or edit a published season). Every change is audited with before and after (spec §3.4). */
export async function saveSeason(ctx: Ctx, hackathonId: string, input: unknown) {
  if (!staff(ctx)) throw forbidden();
  const h = await hackathonFor(ctx, hackathonId);
  if (!h.cohortId) throw badRequest('A season belongs to one cohort. Pick a cohort for this hackathon first.');
  const config = parseOrThrow(input);
  const configJson = keepPath(JSON.stringify(config), h.season?.configJson);
  const row = await prisma.$transaction(async tx => {
    const saved = await tx.hackathonSeason.upsert({
      where: { hackathonId },
      update: { configJson, templateVersion: config.templateVersion },
      create: { tenantId: ctx.tenantId, hackathonId, configJson, templateVersion: config.templateVersion },
    });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: h.season ? 'hackathon.season_updated' : 'hackathon.season_created', resourceType: 'HackathonSeason', resourceId: saved.id, before: h.season ? JSON.parse(h.season.configJson) : undefined, after: config });
    return saved;
  });
  return { id: row.id, publishedAt: row.publishedAt };
}

/** Publish: only when every week has a task that is a published activity of the cohort's course (AC-10, AC-13). */
export async function publishSeason(ctx: Ctx, hackathonId: string) {
  if (!staff(ctx)) throw forbidden();
  const h = await hackathonFor(ctx, hackathonId);
  if (!h.season) throw badRequest('Save the season before publishing it.');
  const config = readConfig(h.season.configJson);
  if (!config) throw badRequest('The saved season is not valid any more. Open it, fix it and save again.');
  // An open season (HACKATHON_OPEN_SEASON_SPEC AC-3) uses no course, so only a cohort season needs the course check.
  const open = config.audience === 'everyone';
  const problems = [...publishProblems(config), ...(open ? [] : courseProblems(config, await courseLevels(h.cohort?.journeyId ?? null), !!h.cohort?.journeyId))];
  if (problems.length) throw badRequest('The season cannot be published yet.', Object.fromEntries(problems.map((p, i) => [`problem${i + 1}`, p])));
  if (h.season.publishedAt) return { publishedAt: h.season.publishedAt };
  const publishedAt = new Date();
  await prisma.$transaction(async tx => {
    await tx.hackathonSeason.update({ where: { id: h.season!.id }, data: { publishedAt } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'hackathon.season_published', resourceType: 'HackathonSeason', resourceId: h.season!.id });
  });
  // AC-4: say hello once, to every active member of the institution, when an open season is first published.
  if (open) {
    const members = await prisma.membership.findMany({ where: { tenantId: ctx.tenantId, status: 'active' }, select: { userId: true } });
    await notifyMany(prisma, ctx.tenantId, members.map(m => m.userId), 'hackathon.open_invite', {
      title: `Hello! You're invited to take part in ${h.title}`,
      body: 'Everyone is welcome: no course needed. Start with Week 0.',
      href: `/hackathons/${h.slug}`, tone: 'gold',
    });
  }
  return { publishedAt };
}

export async function viewerCohorts(ctx: Ctx) {
  const es = await prisma.enrollment.findMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId, state: { in: ['active', 'completed'] } }, select: { cohortId: true } });
  return [...new Set([ctx.cohortId, ...es.map(e => e.cohortId)].filter((x): x is string => !!x))];
}

/** The learner's season page data, or null when there is no season or the viewer may not see it (AC-10). */
export async function learnerSeason(ctx: Ctx, hackathonId: string, now = new Date()) {
  const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: ctx.tenantId, ...guestScope(ctx) }, include: { season: true, cohort: { select: { journeyId: true } } } });
  if (!h?.season) return null;
  const isStaff = staff(ctx);
  const config = readConfig(h.season.configJson);
  if (!config) return null;
  const open = config.audience === 'everyone';
  if (!seasonVisible({ tenantId: h.season.tenantId, cohortId: h.cohortId, publishedAt: h.season.publishedAt, audience: config.audience, hackathonId: h.id }, { tenantId: ctx.tenantId, guestOf: isGuest(ctx) ? [h.id] : undefined, cohortIds: open ? [] : await viewerCohorts(ctx), staff: isStaff })) return null;
  const schedule = seasonSchedule(config);
  const states = weekStates(schedule, now);
  const status = open ? new Map<string, TaskStatus>() : await taskStatuses(ctx, h.cohort?.journeyId ?? null, schedule.weeks.flatMap(w => (w.task ? [{ levelCode: w.task.levelCode, activityIdx: w.task.activityIdx }] : [])));
  const openStatus = open ? await openTaskStatuses(ctx, h.season.id, h.season.configJson) : null;
  const current = [...states].reverse().find(s => s.state === 'open')?.week ?? null;
  return {
    draft: !h.season.publishedAt,
    open,
    current,
    demoDay: { at: schedule.demoDay.at.toISOString(), label: schedule.demoDay.label },
    checklist: WEEK0_CHECKLIST,
    weeks: schedule.weeks.map((w, i) => ({
      week: w.week, ranked: w.ranked, state: states[i].state, opensLabel: w.opensLabel, dueLabel: w.dueLabel,
      task: w.task ? {
        title: w.task.title, brief: w.task.brief, evidence: w.task.evidence,
        href: openStatus ? `/hackathons/${h.slug}?level=${w.week}` : w.task.href,
        status: openStatus ? (openStatus.get(w.week) ?? ('to_do' as TaskStatus)) : status.get(`${w.task.levelCode}:${w.task.activityIdx}`) ?? ('to_do' as TaskStatus),
      } : null,
      live: w.live ? { label: w.live.label, link: states[i].state === 'locked' ? null : w.live.link, recordingUrl: w.live.recordingUrl } : null,
      help: w.help.map(x => ({ label: x.label, link: x.link, recordingUrl: x.recordingUrl })),
    })),
  };
}

/** Open season (HACKATHON_OPEN_SEASON_SPEC AC-5): each week's task status from the learner's own season activities. */
async function openTaskStatuses(ctx: Ctx, seasonId: string, configJson: string) {
  let levels: { week: number; activities: { key: string; kind: string }[] }[] = [];
  try { levels = ((JSON.parse(configJson) as { path?: { levels?: typeof levels } }).path?.levels ?? []).filter(l => Array.isArray(l?.activities)); } catch { levels = []; }
  const rows = await prisma.seasonActivityProgress.findMany({ where: { seasonId, userId: ctx.userId, completedAt: { not: null } }, select: { activityKey: true } });
  const completed = new Set(rows.map(r => r.activityKey));
  return new Map(levels.map(l => [l.week, openTaskStatus(l, completed) as TaskStatus]));
}

/** AC-5, AC-6: status of each task from the learner's own Progress, ActivityProgress and latest Submission. */
async function taskStatuses(ctx: Ctx, journeyId: string | null, refs: { levelCode: string; activityIdx: number }[]) {
  const out = new Map<string, TaskStatus>();
  if (!journeyId || !refs.length) return out;
  const enrollment = await prisma.enrollment.findFirst({ where: { tenantId: ctx.tenantId, userId: ctx.userId, journeyId }, select: { id: true } });
  const codes = [...new Set(refs.map(r => r.levelCode))];
  const levels = await prisma.level.findMany({ where: { journeyId, code: { in: codes } }, select: { id: true, code: true, activities: { select: { id: true, idx: true } } } });
  const progress = enrollment ? await prisma.progress.findMany({
    where: { enrollmentId: enrollment.id, levelId: { in: levels.map(l => l.id) } },
    select: { levelId: true, state: true, activityProgress: { select: { activityId: true, state: true } }, submissions: { orderBy: { submittedAt: 'desc' }, take: 1, select: { state: true } } },
  }) : [];
  for (const r of refs) {
    const lv = levels.find(l => l.code === r.levelCode);
    const p = lv ? progress.find(x => x.levelId === lv.id) : undefined;
    const act = lv?.activities.find(a => a.idx === r.activityIdx);
    out.set(`${r.levelCode}:${r.activityIdx}`, taskStatus({
      levelOpen: !!p && p.state !== 'locked',
      activityState: (act && p?.activityProgress.find(a => a.activityId === act.id)?.state) || null,
      submissionState: r.activityIdx === 5 ? p?.submissions[0]?.state ?? null : null,
    }));
  }
  return out;
}

/** AC-3: published seasons of a cohort, as events for the existing This week plan. */
export async function cohortSeasonEvents(tenantId: string, cohortId: string | null) {
  if (!cohortId) return { sessions: [], deadlines: [] };
  const rows = await prisma.hackathonSeason.findMany({ where: { tenantId, publishedAt: { not: null }, hackathon: { cohortId } }, select: { configJson: true, hackathon: { select: { title: true } } } });
  const all = rows.flatMap(r => { const c = readConfig(r.configJson); return c ? [seasonWeekEvents(seasonSchedule(c), r.hackathon.title)] : []; });
  return { sessions: all.flatMap(a => a.sessions), deadlines: all.flatMap(a => a.deadlines) };
}

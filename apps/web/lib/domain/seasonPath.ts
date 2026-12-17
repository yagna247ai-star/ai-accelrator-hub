/**
 * Season path (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md): the learner's Levels, activities and cards, card progress with
 * points given once, reset, batches, and the staff template/editor. Rules live in seasonPathCore.ts.
 * The path is stored in hackathon_seasons.configJson under "path"; the weekly schedule, task status and visibility
 * come from hackathonSeason.ts, so a path never changes who can see a season or when a week opens.
 */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, conflict, forbidden, notFound } from '@/lib/server/errors';
import { audit } from '@/lib/server/audit';
import { appUrl } from '@/lib/server/mail';
import { awardXp } from './xp';
import { learnerSeason } from './hackathonSeason';
import { parseSeason, seasonSchedule, seasonVisible, type SeasonConfig } from './hackathonSeasonCore';
import {
  activityKey, checkPath, flatCards, markRead, parseSeen, pathSchema, seasonXpKey, shortDay, longDay, orderBatches, stageCounts, firstUnread, taskDone,
  type SeasonPath, type PathProblem,
} from './seasonPathCore';
import { PATH_TEMPLATES, pathTemplate } from './seasonPathTemplates';

const staff = (ctx: Ctx) => hasPerm(ctx, 'cohort:manage');

function rawConfig(json: string | null | undefined): Record<string, unknown> {
  try { const v = JSON.parse(json ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

/** The stored path, or null when there is none or it no longer passes the schema. */
export function readPath(configJson: string | null | undefined): SeasonPath | null {
  const r = pathSchema.safeParse(rawConfig(configJson).path);
  return r.success ? r.data : null;
}

const problemFields = (ps: PathProblem[]) => Object.fromEntries(ps.slice(0, 40).map((p, i) => [`problem${i + 1}`, `${p.where}: ${p.message}`]));

async function viewerCohorts(ctx: Ctx) {
  const es = await prisma.enrollment.findMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId, state: { in: ['active', 'completed'] } }, select: { cohortId: true } });
  return [...new Set([ctx.cohortId, ...es.map(e => e.cohortId)].filter((x): x is string => !!x))];
}

/** The season row with its path, if the viewer may see it (same rule as learnerSeason, AC-10 of the season spec). */
async function visibleSeason(ctx: Ctx, hackathonId: string) {
  const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: ctx.tenantId }, include: { season: true } });
  if (!h?.season) return null;
  if (!seasonVisible({ tenantId: h.season.tenantId, cohortId: h.cohortId, publishedAt: h.season.publishedAt }, { tenantId: ctx.tenantId, cohortIds: await viewerCohorts(ctx), staff: staff(ctx) })) return null;
  const path = readPath(h.season.configJson);
  if (!path) return null;
  return { h, season: h.season, path };
}

const levelHref = (slug: string, week: number) => `/hackathons/${slug}?level=${week}`;
const activityHref = (slug: string, week: number, key: string) => `/hackathons/${slug}/levels/${week}/activities/${key}`;

/** AC-1, AC-2, AC-6: the learner's Level view: every Level with its state and date, and each activity with progress. */
export async function learnerPath(ctx: Ctx, hackathonId: string, now = new Date()) {
  const v = await visibleSeason(ctx, hackathonId);
  if (!v) return null;
  const s = await learnerSeason(ctx, hackathonId, now);
  if (!s) return null;
  const config = parseSeason(JSON.parse(v.season.configJson)) as SeasonConfig;
  const sched = seasonSchedule(config);
  const rows = await prisma.seasonActivityProgress.findMany({ where: { seasonId: v.season.id, userId: ctx.userId }, select: { activityKey: true, seen: true, completedAt: true, xp: true } });
  const byKey = new Map(rows.map(r => [r.activityKey, r]));
  const levels = v.path.levels.slice().sort((a, b) => a.week - b.week).map(l => {
    const wk = s.weeks.find(w => w.week === l.week);
    const sw = sched.weeks.find(w => w.week === l.week);
    const state = wk?.state ?? 'locked';
    const activities = l.activities.map((a, i) => {
      const p = byKey.get(activityKey(l.week, a.key));
      const total = a.kind === 'cards' ? flatCards(a).length : 0;
      const read = a.kind === 'cards' ? parseSeen(p?.seen).filter(x => x < total).length : 0;
      const taskStatus = a.kind === 'task' ? wk?.task?.status ?? null : null;
      return {
        n: i + 1, key: a.key, title: a.title, kind: a.kind, minutes: a.minutes, points: a.points, youGet: a.youGet,
        cards: total, read,
        done: a.kind === 'cards' ? !!p?.completedAt : taskDone(taskStatus),
        taskStatus,
        href: a.kind === 'task' ? wk?.task?.href ?? null : activityHref(v.h.slug, l.week, a.key),
      };
    });
    return {
      week: l.week, title: l.title, subtitle: l.subtitle, state,
      date: sw?.live ? shortDay(sw.live.at) : sw ? shortDay(sw.opensAt) : '',
      opensLabel: wk?.opensLabel ?? '', dueLabel: wk?.dueLabel ?? '',
      live: wk?.live ?? null,
      words: l.words, getReady: l.getReady, classHours: l.classHours, agenda: l.agenda,
      activities,
      minutes: l.activities.reduce((n, a) => n + a.minutes, 0),
      done: activities.filter(a => a.done).length,
      notesHref: `/hackathons/${v.h.slug}/levels/${l.week}/notes`,
      href: levelHref(v.h.slug, l.week),
    };
  });
  return {
    seasonId: v.season.id, hackathon: { id: v.h.id, slug: v.h.slug, title: v.h.title },
    name: v.path.name || v.h.title, template: v.path.template, draft: s.draft, staff: staff(ctx),
    current: s.current, demoDay: s.demoDay, levels,
    batches: await batchesFor(ctx, v.season.id, v.path.template),
  };
}

/** AC-12: other runs ("batches") of the same template the viewer can see, newest first. */
async function batchesFor(ctx: Ctx, currentSeasonId: string, template: string) {
  const isStaff = staff(ctx);
  const cohortIds = isStaff ? null : await viewerCohorts(ctx);
  const rows = await prisma.hackathonSeason.findMany({
    where: { tenantId: ctx.tenantId, ...(isStaff ? {} : { publishedAt: { not: null }, hackathon: { cohortId: { in: cohortIds ?? [] } } }) },
    select: { id: true, configJson: true, publishedAt: true, hackathon: { select: { slug: true, title: true, cohort: { select: { name: true } } } } },
    take: 50,
  });
  const list = rows.flatMap(r => {
    const p = readPath(r.configJson);
    if (!p || p.template !== template) return [];
    let startsAt: Date;
    try { startsAt = seasonSchedule(parseSeason(JSON.parse(r.configJson))).weeks.find(w => w.week === 1)?.opensAt ?? new Date(0); } catch { return []; }
    return [{ id: r.id, slug: r.hackathon.slug, label: `${r.hackathon.cohort?.name ?? r.hackathon.title} · ${longDay(startsAt)}`, startsAt, draft: !r.publishedAt }];
  });
  return orderBatches(list, currentSeasonId).map(({ startsAt: _s, ...b }) => b); // eslint-disable-line @typescript-eslint/no-unused-vars
}

/** Find one Level and activity, refusing a locked Level unless the viewer is staff (AC-9). */
async function locate(ctx: Ctx, hackathonId: string, week: number, key: string, now: Date) {
  const v = await visibleSeason(ctx, hackathonId);
  if (!v) throw notFound('Season not found.');
  const level = v.path.levels.find(l => l.week === week);
  const activity = level?.activities.find(a => a.key === key);
  if (!level || !activity) throw notFound('Activity not found.');
  const s = await learnerSeason(ctx, hackathonId, now);
  const state = s?.weeks.find(w => w.week === week)?.state ?? 'locked';
  if (state === 'locked' && !staff(ctx)) throw forbidden(`Level ${week} is not open yet.`);
  return { ...v, level, activity, state, s };
}

/** AC-3: the activity page: header, stages, cards, where the learner left off, and the next/previous activity. */
export async function activityView(ctx: Ctx, hackathonId: string, week: number, key: string, now = new Date()) {
  const { h, season, path, level, activity, state } = await locate(ctx, hackathonId, week, key, now);
  const row = await prisma.seasonActivityProgress.findUnique({ where: { seasonId_userId_activityKey: { seasonId: season.id, userId: ctx.userId, activityKey: activityKey(week, key) } } });
  const cards = flatCards(activity);
  const seen = parseSeen(row?.seen).filter(x => x < cards.length);
  const idx = level.activities.findIndex(a => a.key === key);
  const nav = (a: (typeof level.activities)[number] | undefined) => (a ? { title: a.title, href: a.kind === 'cards' ? activityHref(h.slug, week, a.key) : levelHref(h.slug, week) } : null);
  return {
    hackathon: { id: h.id, slug: h.slug, title: h.title }, seasonName: path.name || h.title, state,
    level: { week: level.week, title: level.title, href: levelHref(h.slug, week), activities: level.activities.length },
    activity: {
      n: idx + 1, key: activity.key, title: activity.title, kind: activity.kind, minutes: activity.minutes, points: activity.points,
      purpose: activity.purpose, whatYouDo: activity.whatYouDo, youLeaveWith: activity.youLeaveWith,
    },
    cards: cards.map(c => ({ index: c.index, stage: c.stage, stageName: c.stageName, inStage: c.inStage, stageCards: c.stageCards, title: c.card.title, body: c.card.body, whatItIs: c.card.whatItIs ?? null })),
    stages: stageCounts(activity, seen),
    seen, start: firstUnread(seen, cards.length),
    completed: !!row?.completedAt, xp: row?.xp ?? 0,
    prev: nav(level.activities[idx - 1]), next: nav(level.activities[idx + 1]),
  };
}

/** AC-3, AC-4: mark a card read; on the last card the activity completes and its points are given once. */
export async function readCard(ctx: Ctx, hackathonId: string, input: { level: number; key: string; card: number }, now = new Date()) {
  const { season, activity, state } = await locate(ctx, hackathonId, input.level, input.key, now);
  if (activity.kind !== 'cards') throw badRequest('This activity is a build task; submit it on its task page.');
  const total = flatCards(activity).length;
  if (!Number.isInteger(input.card) || input.card < 0 || input.card >= total) throw badRequest('That card is not in this activity.');
  const aKey = activityKey(input.level, input.key);
  return prisma.$transaction(async tx => {
    const where = { seasonId_userId_activityKey: { seasonId: season.id, userId: ctx.userId, activityKey: aKey } };
    const row = await tx.seasonActivityProgress.upsert({ where, update: {}, create: { tenantId: ctx.tenantId, seasonId: season.id, userId: ctx.userId, activityKey: aKey } });
    const r = markRead(parseSeen(row.seen), input.card, total);
    const finishing = r.complete && !row.completedAt;
    let awarded = 0;
    // Points only while the Level is open for a learner: staff previews and closed weeks never award (AC-4, AC-9).
    if (finishing && row.xp === 0 && activity.points > 0 && state === 'open' && !staff(ctx)) {
      const a = await awardXp(tx, { tenantId: ctx.tenantId, userId: ctx.userId, amount: activity.points, source: 'season_activity', idempotencyKey: seasonXpKey(season.id, aKey, ctx.userId), metadata: { seasonId: season.id, activityKey: aKey } });
      awarded = a.amount;
    }
    await tx.seasonActivityProgress.update({ where: { id: row.id }, data: { seen: JSON.stringify(r.seen), ...(finishing ? { completedAt: now } : {}), ...(awarded ? { xp: awarded } : {}) } });
    return { seen: r.seen, complete: r.complete, awarded };
  });
}

/** AC-5: start the activity again. Cards are unread, the activity is not complete, points already given stay given. */
export async function resetActivity(ctx: Ctx, hackathonId: string, input: { level: number; key: string }, now = new Date()) {
  const { season, activity } = await locate(ctx, hackathonId, input.level, input.key, now);
  if (activity.kind !== 'cards') throw badRequest('A build task cannot be reset here.');
  await prisma.seasonActivityProgress.updateMany({ where: { seasonId: season.id, userId: ctx.userId, activityKey: activityKey(input.level, input.key) }, data: { seen: '[]', completedAt: null } });
  return { ok: true as const };
}

/** AC-11: printable Level notes: words, activities with their cards, agenda and get-ready list. */
export async function levelNotes(ctx: Ctx, hackathonId: string, week: number, now = new Date()) {
  const v = await visibleSeason(ctx, hackathonId);
  if (!v) throw notFound('Season not found.');
  const level = v.path.levels.find(l => l.week === week);
  if (!level) throw notFound('Level not found.');
  const s = await learnerSeason(ctx, hackathonId, now);
  if ((s?.weeks.find(w => w.week === week)?.state ?? 'locked') === 'locked' && !staff(ctx)) throw forbidden(`Level ${week} is not open yet.`);
  return { hackathon: { slug: v.h.slug, title: v.h.title }, seasonName: v.path.name || v.h.title, level };
}

// ── Staff ────────────────────────────────────────────────────────────────────────────────────────────────────

const nextSunday = (now: Date) => { const d = new Date(now.getTime() + 330 * 60_000); d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7 || 7)); return d.toISOString().slice(0, 10); };

/** AC-10, AC-13: what the staff path editor needs, including how to invite participants to the season's cohort. */
export async function pathEditor(ctx: Ctx, hackathonId: string) {
  if (!staff(ctx)) throw forbidden();
  const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: ctx.tenantId }, include: { season: true, cohort: { select: { id: true, name: true, inviteCode: true } } } });
  if (!h) throw notFound('Hackathon not found.');
  const progress = h.season ? await prisma.seasonActivityProgress.count({ where: { seasonId: h.season.id } }) : 0;
  const learners = h.cohortId ? await prisma.enrollment.count({ where: { tenantId: ctx.tenantId, cohortId: h.cohortId, state: { in: ['active', 'completed'] } } }) : 0;
  return {
    path: h.season ? readPath(h.season.configJson) : null,
    weeks: h.season ? (parseSeason(JSON.parse(h.season.configJson)).weeks) : 6,
    hasSeason: !!h.season, progress, learners,
    templates: PATH_TEMPLATES.map(t => ({ code: t.code, name: t.name, description: t.description })),
    invite: h.cohort ? {
      cohort: h.cohort.name, code: h.cohort.inviteCode,
      joinLink: h.cohort.inviteCode ? `${appUrl()}/register?code=${encodeURIComponent(h.cohort.inviteCode)}` : null,
      seasonLink: `${appUrl()}/hackathons/${h.slug}`,
    } : null,
  };
}

/** AC-8, AC-10: save an edited path, or apply a template (refused once any learner has progress). */
export async function savePath(ctx: Ctx, hackathonId: string, input: { path?: unknown; template?: string }, now = new Date()) {
  if (!staff(ctx)) throw forbidden();
  const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: ctx.tenantId }, include: { season: true } });
  if (!h) throw notFound('Hackathon not found.');
  if (!h.cohortId) throw badRequest('A season belongs to one cohort. Pick a cohort for this hackathon first.');
  const before = h.season ? rawConfig(h.season.configJson) : null;
  let config: Record<string, unknown> = before ?? { startDate: nextSunday(now) };
  let path: unknown = input.path;
  if (input.template !== undefined) {
    const t = pathTemplate(input.template);
    if (!t) throw badRequest('Unknown template.');
    if (h.season && await prisma.seasonActivityProgress.count({ where: { seasonId: h.season.id } })) throw conflict('Learners have already started this season, so a template cannot replace it. Edit the Levels instead.');
    path = t.path;
    const tasks = Array.isArray(config.tasks) ? (config.tasks as { week: number }[]) : [];
    const filled = [...tasks, ...t.tasks.filter(x => !tasks.some(y => y.week === x.week)).map(x => ({ ...x, evidence: ['link'] }))];
    config = { ...config, tasks: filled };
  }
  let weeks: number;
  try { weeks = parseSeason({ ...config, path: undefined }).weeks; } catch { throw badRequest('Fix the season schedule first, then the path.'); }
  const r = checkPath(path, weeks);
  if (!r.path) throw badRequest('The path needs a few fixes.', problemFields(r.problems));
  const configJson = JSON.stringify({ ...parseSeason({ ...config, path: undefined }), path: r.path });
  const row = await prisma.$transaction(async tx => {
    const saved = await tx.hackathonSeason.upsert({
      where: { hackathonId },
      update: { configJson },
      create: { tenantId: ctx.tenantId, hackathonId, configJson, templateVersion: String((config.templateVersion as string | undefined) ?? 'season-6w-v1') },
    });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: input.template !== undefined ? 'hackathon.season_path_applied' : 'hackathon.season_path_updated', resourceType: 'HackathonSeason', resourceId: saved.id, before: before ? { path: before.path ?? null } : null, after: { template: r.path!.template, levels: r.path!.levels.length } });
    return saved;
  });
  return { id: row.id, levels: r.path.levels.length, template: r.path.template };
}

/** The hackathon id for a slug in the viewer's institution, or null. */
export async function hackathonIdBySlug(ctx: Ctx, slug: string) {
  const h = await prisma.hackathon.findFirst({ where: { slug, tenantId: ctx.tenantId }, select: { id: true } });
  return h?.id ?? null;
}

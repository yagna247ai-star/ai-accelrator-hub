/** The schedule of a cohort without a class calendar (docs/THIS_WEEK_SPEC.md, docs/SCHEDULE_HISTORY_SPEC.md rule 13): classes, hackathons, the study plan and finished days, with their materials. */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { levelDays } from './journey';
import { weekPlan, type FinishedDay, type HackathonDates, type PlanMaterial, type Session } from './weekPlanCore';
import { cohortSeasonEvents } from './hackathonSeason';
import { isoOf } from './cohortCalendar';
import { clampDate, frame, weekAnchors, type ScheduleQuery } from './scheduleCore';

/** Each lesson's materials with what this learner opened, studied and practised. */
export async function materialsFor(ctx: Ctx, contentIds: string[]): Promise<Map<string, PlanMaterial[]>> {
  const out = new Map<string, PlanMaterial[]>();
  if (!contentIds.length) return out;
  const rows = await prisma.dayMaterial.findMany({ where: { tenantId: ctx.tenantId, contentId: { in: contentIds } }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { id: true, contentId: true, title: true, kind: true, progress: { where: { userId: ctx.userId }, select: { openedAt: true, studiedAt: true, practisedAt: true } } } });
  for (const m of rows) out.set(m.contentId, [...(out.get(m.contentId) ?? []), { id: m.id, title: m.title, kind: m.kind, opened: !!m.progress[0]?.openedAt, studied: !!m.progress[0]?.studiedAt, practised: !!m.progress[0]?.practisedAt }]);
  return out;
}

export async function thisWeek(ctx: Ctx, current: { id: string; code: string }, q: ScheduleQuery) {
  const enrollment = await prisma.enrollment.findFirst({ where: { tenantId: ctx.tenantId, userId: ctx.userId, state: { in: ['active', 'completed'] } }, orderBy: [{ state: 'asc' }, { updatedAt: 'desc' }], select: { id: true, enrolledAt: true, cohortId: true, cohort: { select: { schedule: true } } } });
  if (!enrollment) return null;
  let sched: { sessions?: Session[]; weekly?: Record<string, string> } = {};
  try { sched = enrollment.cohort?.schedule ? JSON.parse(enrollment.cohort.schedule) : {}; } catch { sched = {}; }
  const [hackathonRows, days, contents, season, doneRows] = await Promise.all([
    prisma.hackathon.findMany({ where: { tenantId: ctx.tenantId, status: { not: 'draft' }, OR: [{ cohortId: enrollment.cohortId }, { cohortId: null }] }, select: { title: true, buildStartAt: true, submitDueAt: true } }),
    levelDays(current.id, enrollment.id),
    prisma.content.findMany({ where: { levelId: current.id, kind: 'md' }, select: { id: true, position: true } }),
    cohortSeasonEvents(ctx.tenantId, enrollment.cohortId), // AC-3: Hackathon Season events
    prisma.dayProgress.findMany({ where: { enrollmentId: enrollment.id, state: 'done', completedAt: { not: null } }, select: { levelId: true, day: true, completedAt: true } }),
  ]);
  const now = new Date();
  const today = isoOf(now.getTime());
  const sessions = [...(Array.isArray(sched.sessions) ? sched.sessions : []), ...season.sessions];
  const hackathons: HackathonDates[] = [...hackathonRows, ...season.deadlines];
  const joined = isoOf(enrollment.enrolledAt.getTime());
  const events = [...sessions.map(s => Date.parse(s.startsAt)), ...hackathons.flatMap(h => [h.buildStartAt, h.submitDueAt]).filter(x => !!x).map(x => new Date(x!).getTime())].filter(t => !Number.isNaN(t)).map(isoOf).filter(d => d >= joined);
  const all = [joined, today, ...events, ...doneRows.map(r => isoOf(r.completedAt!.getTime()))].sort();
  const bounds = { first: all[0], last: all[all.length - 1] };
  const date = clampDate(q.date, bounds, today);
  const anchors = weekAnchors(q.view, date);

  const lessons = await prisma.content.findMany({ where: { kind: 'md', levelId: { in: [...new Set(doneRows.map(r => r.levelId))] }, level: { tenantId: ctx.tenantId } }, select: { id: true, title: true, position: true, levelId: true, level: { select: { code: true } } } });
  const lesson = new Map(lessons.map(c => [`${c.levelId}:${c.position}`, c]));
  const mats = await materialsFor(ctx, [...new Set([...contents.map(c => c.id), ...lessons.map(c => c.id)])]);
  const matsAt = new Map(contents.map(c => [c.position, mats.get(c.id) ?? []]));
  const finished = doneRows.flatMap((r): FinishedDay[] => {
    const c = lesson.get(`${r.levelId}:${r.day}`);
    const m = c ? mats.get(c.id) ?? [] : [];
    return c?.level ? [{ day: r.day, title: c.title ?? `Day ${r.day}`, state: 'done', href: `/levels/${c.level.code}/days/${r.day}`, materials: m.length, mats: m, finishedOn: isoOf(r.completedAt!.getTime()) }] : [];
  });
  const studyDays = days.map(d => { const m = matsAt.get(d.day) ?? []; return { day: d.day, title: d.title, state: d.state, href: `/levels/${current.code}/days/${d.day}`, materials: m.length, mats: m }; });
  const weeks = anchors.map(anchor => weekPlan({ now, anchor, sessions, hackathons, studyDays, finished, weekly: sched.weekly ?? null }));
  return { kind: 'plan' as const, ...frame(q.view, date, bounds, today), days: weeks.flatMap(w => w.days), summary: weeks[0].summary, nextLive: weeks[0].nextLive, rhythm: weeks[0].rhythm };
}

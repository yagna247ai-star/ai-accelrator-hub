/**
 * Cohort calendar, attendance and the learner's week: data and rules with the database (docs/COHORT_WEEK_SPEC.md).
 * Pure rules live in cohortCalendar.ts.
 */
import { prisma } from '@/lib/prisma';
import { hasPerm, type Ctx } from '@/lib/server/context';
import { badRequest, forbidden, notFound } from '@/lib/server/errors';
import { audit } from '@/lib/server/audit';
import { zodFieldErrors } from '@/lib/server/http';
import { calendarSchema, checkInOpen, classIndex, cohortWeek, dayKind, isoOf, totals, weekDates, type Calendar, type CourseDay, type Mark } from './cohortCalendar';
import { materialsFor, thisWeek } from './weekPlan';
import { clampDate, courseBounds, frame, missedDays, sameMonth, weekAnchors, type ScheduleQuery } from './scheduleCore';
import { cohortSeasonEvents } from './hackathonSeason';
import { applyLocal, localChanges, type Local } from './sharingCore';
import { copiesOf } from './sharing';

const parseSchedule = (raw: string | null) => { try { return raw ? JSON.parse(raw) as Record<string, unknown> : {}; } catch { return {}; } };
export function calendarOf(raw: string | null): Calendar | null {
  const c = parseSchedule(raw).calendar;
  const r = calendarSchema.safeParse(c);
  return r.success ? r.data : null;
}

/** Mentors, instructors, program managers and admins; never an outside reviewer (review:decide without cohort:read). */
export const canMarkAttendance = (ctx: Ctx) => hasPerm(ctx, 'cohort:manage') || (hasPerm(ctx, 'review:decide') && hasPerm(ctx, 'cohort:read'));

/** Every day of the course in order (levels, then days), with this enrollment's state. */
export async function courseDaysFor(tenantId: string, journeyId: string, enrollmentId: string | null): Promise<CourseDay[]> {
  const levels = await prisma.level.findMany({ where: { tenantId, journeyId }, orderBy: { idx: 'asc' }, select: { id: true, code: true, contents: { where: { kind: 'md' }, orderBy: { position: 'asc' }, select: { id: true, position: true, title: true } } } });
  const rows = enrollmentId ? await prisma.dayProgress.findMany({ where: { enrollmentId }, select: { levelId: true, day: true, state: true } }) : [];
  const st = new Map(rows.map(r => [`${r.levelId}:${r.day}`, r.state]));
  return levels.flatMap(l => l.contents.map(c => ({ levelCode: l.code, day: c.position, title: c.title ?? `Day ${c.position}`, state: st.get(`${l.id}:${c.position}`) ?? 'open', contentId: c.id })));
}

/* ---------- admin ---------- */
export async function saveCalendar(ctx: Ctx, cohortId: string, raw: unknown, scope: 'all' | 'mine' = 'all') {
  if (!hasPerm(ctx, 'cohort:manage')) throw forbidden();
  const c = await prisma.cohort.findFirst({ where: { id: cohortId, tenantId: ctx.tenantId } });
  if (!c) throw notFound('Cohort not found.');
  const r = calendarSchema.safeParse(raw);
  if (!r.success) throw badRequest('The calendar needs a few fixes.', zodFieldErrors(r.error));
  const cal: Calendar = { ...r.data, holidays: [...new Set(r.data.holidays)].sort(), classDays: [...new Set(r.data.classDays)].sort() };
  const sched = parseSchedule(c.schedule);
  const base = calendarSchema.safeParse(sched.base).success ? calendarSchema.parse(sched.base) : null;
  const startOf = (k: Calendar) => new Date(`${k.startDate}T00:00:00+05:30`);
  // docs/INSTITUTION_SHARING_SPEC.md AC-5: a Super Admin's save is the shared plan for every copy; each keeps its own changes.
  if (c.groupId && ctx.superAdmin && scope === 'all') {
    const copies = await copiesOf(prisma, c.groupId);
    await prisma.$transaction(async tx => {
      for (const k of copies) {
        const s = parseSchedule(k.schedule);
        const local = (k.id === c.id ? {} : (s.local as Local | undefined) ?? {});
        const calendar = applyLocal(cal, local);
        await tx.cohort.update({ where: { id: k.id }, data: { schedule: JSON.stringify({ ...s, base: cal, local, calendar }), startDate: startOf(calendar) } });
        await audit(tx, { tenantId: k.tenantId, actorUserId: ctx.userId, action: 'cohort.calendar_saved', resourceType: 'Cohort', resourceId: k.id, after: { shared: true, calendar } });
      }
    }, { timeout: 30_000, maxWait: 10_000 });
    return { ok: true as const, calendar: cal, copies: copies.length };
  }
  // An institution's own timings: only what differs from the shared plan is kept as theirs.
  const next = c.groupId && base ? { ...sched, local: localChanges(base, cal), calendar: cal } : { ...sched, calendar: cal };
  await prisma.$transaction(async tx => {
    await tx.cohort.update({ where: { id: c.id }, data: { schedule: JSON.stringify(next), startDate: startOf(cal) } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'cohort.calendar_saved', resourceType: 'Cohort', resourceId: c.id, after: cal });
  });
  return { ok: true as const, calendar: cal };
}

/** The course most learners of this cohort follow (a cohort has no course of its own). */
async function cohortJourney(tenantId: string, cohortId: string) {
  const g = await prisma.enrollment.groupBy({ by: ['journeyId'], where: { tenantId, cohortId, state: { in: ['active', 'completed'] } }, _count: { _all: true }, orderBy: { _count: { journeyId: 'desc' } }, take: 1 });
  return g[0]?.journeyId ?? null;
}

/** The cohort week board (AC-3): learners × class dates of the week, day done and attendance per block. */
export async function cohortBoard(ctx: Ctx, cohortId: string, weekOf?: string) {
  if (!canMarkAttendance(ctx) && !hasPerm(ctx, 'cohort:read')) throw forbidden();
  const c = await prisma.cohort.findFirst({ where: { id: cohortId, tenantId: ctx.tenantId }, select: { id: true, name: true, schedule: true } });
  if (!c) throw notFound('Cohort not found.');
  const calendar = calendarOf(c.schedule);
  const now = weekOf && /^\d{4}-\d{2}-\d{2}$/.test(weekOf) ? new Date(`${weekOf}T06:30:00Z`) : new Date();
  const dates = weekDates(now);
  const journeyId = await cohortJourney(ctx.tenantId, c.id);
  const days = journeyId ? await courseDaysFor(ctx.tenantId, journeyId, null) : [];
  const cols = calendar ? dates.map(iso => { const k = classIndex(calendar, iso); return { iso, kind: dayKind(calendar, iso), course: k !== null ? days[k] ?? null : null }; }) : [];
  const enrollments = await prisma.enrollment.findMany({ where: { tenantId: ctx.tenantId, cohortId: c.id, state: { in: ['active', 'completed'] } }, select: { id: true, userId: true, user: { select: { name: true } } }, orderBy: { user: { name: 'asc' } } });
  const levelIds = new Map((journeyId ? await prisma.level.findMany({ where: { journeyId }, select: { id: true, code: true } }) : []).map(l => [l.id, l.code]));
  const [progress, marks] = await Promise.all([
    prisma.dayProgress.findMany({ where: { enrollmentId: { in: enrollments.map(e => e.id) } }, select: { enrollmentId: true, levelId: true, day: true, state: true } }),
    prisma.sessionAttendance.findMany({ where: { tenantId: ctx.tenantId, cohortId: c.id, date: { in: dates } } }),
  ]);
  const done = new Set(progress.filter(p => p.state === 'done' || p.state === 'skipped').map(p => `${p.enrollmentId}:${levelIds.get(p.levelId)}:${p.day}`));
  const markBy = new Map(marks.map(m => [`${m.userId}:${m.date}:${m.block}`, { status: m.status, source: m.source }]));
  return {
    cohort: { id: c.id, name: c.name }, calendar, dates, cols, canMark: canMarkAttendance(ctx),
    learners: enrollments.map(e => ({
      userId: e.userId, name: e.user.name || 'Learner',
      cells: cols.map(col => ({ iso: col.iso, done: col.course ? done.has(`${e.id}:${col.course.levelCode}:${col.course.day}`) : null, marks: calendar && col.kind === 'class' ? Object.fromEntries(calendar.blocks.map(b => [b.key, markBy.get(`${e.userId}:${col.iso}:${b.key}`) ?? null])) : {} })),
    })),
  };
}

export async function mentorMark(ctx: Ctx, cohortId: string, p: { userId: string; date: string; block: string; status: 'present' | 'absent' | 'excused' | 'clear' }) {
  if (!canMarkAttendance(ctx)) throw forbidden();
  const c = await prisma.cohort.findFirst({ where: { id: cohortId, tenantId: ctx.tenantId }, select: { id: true, schedule: true } });
  if (!c) throw notFound('Cohort not found.');
  const cal = calendarOf(c.schedule);
  if (!cal || dayKind(cal, p.date) !== 'class' || !cal.blocks.some(b => b.key === p.block)) throw badRequest('That is not a class block of this cohort.');
  if (p.date > new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)) throw badRequest('Attendance cannot be marked for a future date.');
  const member = await prisma.enrollment.findFirst({ where: { tenantId: ctx.tenantId, cohortId: c.id, userId: p.userId }, select: { id: true } });
  if (!member) throw notFound('This learner is not in the cohort.');
  const key = { cohortId_userId_date_block: { cohortId: c.id, userId: p.userId, date: p.date, block: p.block } };
  await prisma.$transaction(async tx => {
    if (p.status === 'clear') await tx.sessionAttendance.deleteMany({ where: { cohortId: c.id, userId: p.userId, date: p.date, block: p.block } });
    else await tx.sessionAttendance.upsert({ where: key, update: { status: p.status, source: 'mentor', markedById: ctx.userId, markedAt: new Date() }, create: { tenantId: ctx.tenantId, cohortId: c.id, userId: p.userId, date: p.date, block: p.block, status: p.status, source: 'mentor', markedById: ctx.userId } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'attendance.marked', resourceType: 'Cohort', resourceId: c.id, after: p });
  });
  return { ok: true as const };
}

/* ---------- learner ---------- */
async function myCohort(ctx: Ctx) {
  const e = await prisma.enrollment.findFirst({ where: { tenantId: ctx.tenantId, userId: ctx.userId, state: { in: ['active', 'completed'] } }, orderBy: [{ state: 'asc' }, { updatedAt: 'desc' }], select: { id: true, enrolledAt: true, journeyId: true, cohortId: true, cohort: { select: { id: true, schedule: true } } } });
  return e;
}

export async function learnerCheckIn(ctx: Ctx, p: { date: string; block: string }) {
  const e = await myCohort(ctx);
  const cal = e?.cohort ? calendarOf(e.cohort.schedule) : null;
  if (!e?.cohort || !cal) throw badRequest('Your cohort has no class calendar yet.');
  if (!checkInOpen(cal, p.date, p.block, new Date())) throw badRequest('Check-in opens 15 minutes before the class and closes at the end of the next day.');
  const key = { cohortId_userId_date_block: { cohortId: e.cohort.id, userId: ctx.userId, date: p.date, block: p.block } };
  const cur = await prisma.sessionAttendance.findUnique({ where: key });
  if (cur?.source === 'mentor') throw badRequest('Your mentor already marked this class. Ask them if it needs a change.');
  await prisma.sessionAttendance.upsert({ where: key, update: { status: 'present', source: 'learner', markedById: ctx.userId, markedAt: new Date() }, create: { tenantId: ctx.tenantId, cohortId: e.cohort.id, userId: ctx.userId, date: p.date, block: p.block, status: 'present', source: 'learner', markedById: ctx.userId } });
  return { ok: true as const };
}

/** The level a learner is on: the furthest one opened that is not approved yet. */
export function currentLevel<L extends { state: string }>(levels: L[]): L {
  const opened = levels.filter(l => l.state !== 'locked');
  return [...opened].reverse().find(l => l.state !== 'approved') ?? opened[opened.length - 1] ?? levels[0];
}

/**
 * The learner's schedule for any week or month (docs/SCHEDULE_HISTORY_SPEC.md): from the cohort calendar, or from
 * sessions and finished days when the cohort has none (COHORT_WEEK AC-9). Only ever the signed-in learner's own record.
 */
export async function learnerSchedule(ctx: Ctx, current: { id: string; code: string }, q: ScheduleQuery) {
  const e = await myCohort(ctx);
  const cal = e?.cohort ? calendarOf(e.cohort.schedule) : null;
  if (!e || !e.cohort || !cal) return thisWeek(ctx, current, q);
  const sched = parseSchedule(e.cohort.schedule) as { sessions?: { title: string; startsAt: string }[] };
  const now = new Date();
  const today = isoOf(now.getTime());
  const joinedOn = isoOf(e.enrolledAt.getTime());
  const courseDays = await courseDaysFor(ctx.tenantId, e.journeyId, e.id);
  const bounds = courseBounds(cal, courseDays.length, today);
  const date = clampDate(q.date, bounds, today);
  const anchors = weekAnchors(q.view, date);
  const dates = anchors.flatMap(a => weekDates(new Date(`${a}T06:30:00Z`)));
  const shown = dates.map(iso => { const k = classIndex(cal, iso); return k !== null ? courseDays[k] ?? null : null; }).filter((x): x is CourseDay => !!x);
  const [cohortEnrollments, levels] = await Promise.all([
    prisma.enrollment.findMany({ where: { tenantId: ctx.tenantId, cohortId: e.cohort.id, state: { in: ['active', 'completed'] } }, select: { id: true } }),
    prisma.level.findMany({ where: { tenantId: ctx.tenantId, journeyId: e.journeyId }, select: { id: true, code: true } }),
  ]);
  const levelIds = new Map(levels.map(l => [l.code, l.id]));
  const [materials, marks, peerRows, hackathons, season] = await Promise.all([
    materialsFor(ctx, shown.map(w => w.contentId)),
    prisma.sessionAttendance.findMany({ where: { cohortId: e.cohort.id, userId: ctx.userId, date: { in: dates } } }),
    shown.length ? prisma.dayProgress.groupBy({ by: ['levelId', 'day'], where: { enrollmentId: { in: cohortEnrollments.map(x => x.id) }, state: 'done', OR: shown.map(w => ({ levelId: levelIds.get(w.levelCode) ?? '-', day: w.day })) }, _count: { _all: true } }) : Promise.resolve([]),
    prisma.hackathon.findMany({ where: { tenantId: ctx.tenantId, status: { not: 'draft' }, OR: [{ cohortId: e.cohort.id }, { cohortId: null }] }, select: { title: true, buildStartAt: true, submitDueAt: true } }),
    cohortSeasonEvents(ctx.tenantId, e.cohort.id), // AC-3: Hackathon Season classes, help, deadlines, Demo Day
  ]);
  const codeOf = new Map([...levelIds].map(([code, id]) => [id, code]));
  const peers = new Map(peerRows.map(r => [`${codeOf.get(r.levelId)}:${r.day}`, { done: r._count._all, total: cohortEnrollments.length }]));
  const attendance = new Map(marks.map(m => [`${m.date}:${m.block}`, { status: m.status, source: m.source } as Mark]));
  const input = { now, calendar: cal, courseDays, materials, attendance, peers, joinedOn, sessions: [...(Array.isArray(sched.sessions) ? sched.sessions : []), ...season.sessions], hackathons: [...hackathons, ...season.deadlines] };
  const weeks = anchors.map(anchor => cohortWeek({ ...input, anchor }));
  const days = weeks.flatMap(w => w.days);
  return {
    kind: 'cohort' as const, ...frame(q.view, date, bounds, today), days,
    ...totals(q.view === 'month' ? days.filter(d => sameMonth(d.iso, date)) : days),
    nextStep: q.view === 'week' ? weeks[0].next : null,
    missed: missedDays(cal, courseDays, today, joinedOn),
  };
}

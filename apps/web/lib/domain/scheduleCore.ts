/** Moving through the class schedule by week or month (docs/SCHEDULE_HISTORY_SPEC.md). Pure. Dates are IST days as "YYYY-MM-DD". */
import { classIndex, dateLabel, weekdayOf, type Calendar, type CourseDay } from './cohortCalendar';

export { totals } from './cohortCalendar';
export type ScheduleViewName = 'week' | 'month';
export type ScheduleQuery = { view: ScheduleViewName; date: string | null };
export type Bounds = { first: string; last: string };

const DAY = 86_400_000;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const mondayOf = (iso: string) => addDays(iso, 1 - weekdayOf(iso));
const monthStart = (iso: string) => `${iso.slice(0, 8)}01`;
const addMonths = (iso: string, n: number) => new Date(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 10);
const startOf = (view: ScheduleViewName, iso: string) => (view === 'week' ? mondayOf(iso) : monthStart(iso));
const realDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
/** Many lesson titles already start with "Day 31 —": then the day number is not shown again. */
export const titleHasDay = (title: string) => /^day\s+\d+\b/i.test(title);
export const sameMonth = (a: string, b: string) => a.slice(0, 7) === b.slice(0, 7);

/** The view and date from the address. Anything unexpected becomes the week view of today. */
export function parseScheduleQuery(q: { view?: unknown; date?: unknown }): ScheduleQuery {
  return { view: q.view === 'month' ? 'month' : 'week', date: typeof q.date === 'string' && realDate(q.date) ? q.date : null };
}

/** From the calendar's start to its last course day; today is always inside. */
export function courseBounds(cal: Calendar, courseDays: number, today: string): Bounds {
  let last = cal.startDate;
  for (let iso = cal.startDate, left = courseDays, i = 0; left > 0 && i < 2000; iso = addDays(iso, 1), i++) if (classDay(cal, iso)) { last = iso; left--; }
  return { first: cal.startDate < today ? cal.startDate : today, last: last > today ? last : today };
}
const classDay = (cal: Calendar, iso: string) => cal.classDays.includes(weekdayOf(iso)) && cal.halfDay !== weekdayOf(iso) && !cal.holidays.includes(iso);

/** A date outside the first and last course weeks opens today. */
export const clampDate = (date: string | null, b: Bounds, today: string) =>
  date && date >= mondayOf(b.first) && date <= addDays(mondayOf(b.last), 6) ? date : today;

/** The date one week or month away, or null at the end. The range that holds today lands on today. */
export function stepDate(view: ScheduleViewName, date: string, dir: 1 | -1, b: Bounds, today?: string): string | null {
  const start = startOf(view, date);
  const to = view === 'week' ? addDays(start, 7 * dir) : addMonths(start, dir);
  if (to < startOf(view, b.first) || to > startOf(view, b.last)) return null;
  if (today && startOf(view, today) === to) return today;
  return to < b.first ? b.first : to;
}

/** Whole weeks, Monday first, that cover the month. */
export function monthDates(date: string): string[] {
  const end = addDays(addMonths(date, 1), -1);
  const out: string[] = [];
  for (let iso = mondayOf(monthStart(date)); iso <= end || weekdayOf(iso) !== 1; iso = addDays(iso, 1)) out.push(iso);
  return out;
}
/** One date for each week the view shows. */
export const weekAnchors = (view: ScheduleViewName, date: string) => (view === 'week' ? [date] : monthDates(date).filter(d => weekdayOf(d) === 1));

/** Every class date before today whose course day is not done, oldest first (AC-5), from the day the learner joined (AC-6). */
export function missedDays(cal: Calendar, days: CourseDay[], today: string, joinedOn?: string) {
  const out: { iso: string; date: string; title: string }[] = [];
  for (let iso = cal.startDate, i = 0; iso < today && i < 2000; iso = addDays(iso, 1), i++) {
    if (joinedOn && iso < joinedOn) continue;
    const k = classIndex(cal, iso);
    const d = k !== null ? days[k] : undefined;
    if (d && d.state !== 'done' && d.state !== 'skipped') out.push({ iso, date: dateLabel(iso), title: d.title });
  }
  return out;
}

/** What every schedule answer carries: where it is and where the arrows go. */
export function frame(view: ScheduleViewName, date: string, b: Bounds, today: string) {
  const start = startOf(view, date);
  return {
    view, date, today, isCurrent: startOf(view, today) === start, isPast: start < startOf(view, today),
    range: `${dateLabel(mondayOf(date))} – ${dateLabel(addDays(mondayOf(date), 6))} ${addDays(mondayOf(date), 6).slice(0, 4)}`,
    prev: stepDate(view, date, -1, b, today), next: stepDate(view, date, 1, b, today),
  };
}

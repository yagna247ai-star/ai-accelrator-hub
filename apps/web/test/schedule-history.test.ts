// docs/SCHEDULE_HISTORY_SPEC.md
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import { cohortWeek, defaultCalendar, type CourseDay, type Mark } from '@/lib/domain/cohortCalendar';
import { weekPlan } from '@/lib/domain/weekPlanCore';
import { clampDate, courseBounds, missedDays, monthDates, parseScheduleQuery, stepDate, titleHasDay, totals, weekAnchors } from '@/lib/domain/scheduleCore';

const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
// Tuesday 29 Dec 2026, 10:30 IST. The course started Monday 23 Nov; Friday 25 Dec is a holiday.
const now = new Date('2026-12-29T05:00:00Z');
const today = '2026-12-29';
const cal = { ...defaultCalendar('2026-11-23'), holidays: ['2026-12-25'] };
// 48 course days. Class dates before 29 Dec are numbers 0–29; three of them are not done: 10, 17 and 22 Dec.
const MISSED = [15, 21, 25];
const days: CourseDay[] = Array.from({ length: 48 }, (_, k) => ({ levelCode: `DA0${Math.floor(k / 6) + 1}`, day: (k % 6) + 1, title: `Class ${k}`, state: k < 30 && !MISSED.includes(k) ? 'done' : 'open', contentId: `c${k}` }));
const mats = new Map(days.map(d => [d.contentId, [{ id: `m-${d.contentId}`, title: `${d.title} slides`, kind: 'slides', opened: false, studied: false, practised: false }]]));
const attendance = new Map<string, Mark>([['2026-12-21:session', { status: 'present', source: 'learner' }], ['2026-12-22:session', { status: 'absent', source: 'mentor' }]]);
const week = (anchor: string, over: object = {}) => cohortWeek({ now, anchor, calendar: cal, courseDays: days, materials: mats, attendance, ...over });
const bounds = courseBounds(cal, days.length, today);

describe('moving between weeks and months', () => {
  it('AC-1: a past week shows its own days, attendance and materials; today is not marked', () => {
    const w = week('2026-12-22');
    expect(w.range).toBe('21 Dec – 27 Dec');
    expect(w.days.map(d => d.iso)[0]).toBe('2026-12-21');
    expect(w.days.some(d => d.isToday)).toBe(false);
    expect(w.days.map(d => d.state)).toEqual(['done', 'missed', 'done', 'done', null, 'done', null]);
    expect(w.days[0]).toMatchObject({ course: { title: 'Class 24' }, materials: [{ id: 'm-c24' }] });
    expect(w.days[1].blocks[0].mark).toEqual({ status: 'absent', source: 'mentor' });
    expect(w.progress).toMatchObject({ done: 4, total: 5 });
    expect(w.attendance).toEqual({ attended: 1, held: 10 });
  });
  it('AC-2: previous stops at the first course week or month, next at the last', () => {
    expect(bounds).toEqual({ first: '2026-11-23', last: '2027-01-18' });
    expect(stepDate('week', today, -1, bounds)).toBe('2026-12-21');
    expect(stepDate('week', '2026-11-26', -1, bounds)).toBeNull();
    expect(stepDate('week', '2027-01-18', 1, bounds)).toBeNull();
    expect(stepDate('month', today, -1, bounds)).toBe('2026-11-23'); // 1 Nov is before the course: lands on its first day
    expect(stepDate('month', '2026-11-30', -1, bounds)).toBeNull();
    expect(stepDate('month', today, 1, bounds)).toBe('2027-01-01');
    expect(stepDate('month', '2027-01-05', 1, bounds)).toBeNull();
  });
  it('AC-2: a finished course still reaches today, and stepping onto the current range lands on today', () => {
    expect(courseBounds(cal, 3, today)).toEqual({ first: '2026-11-23', last: today });
    expect(stepDate('week', '2026-12-21', 1, bounds, today)).toBe(today);
    expect(stepDate('month', '2027-01-05', -1, bounds, today)).toBe(today);
  });
  it('AC-4: a month is whole weeks, Monday first, and each date reads the same as in its week', () => {
    const dates = monthDates('2026-12-14');
    expect([dates[0], dates[dates.length - 1], dates.length]).toEqual(['2026-11-30', '2027-01-03', 35]);
    expect(monthDates('2026-11-05').length).toBe(42); // 1 Nov 2026 is a Sunday
    const month = weekAnchors('month', '2026-12-14').flatMap(a => week(a).days);
    expect(month.map(d => d.iso)).toEqual(dates);
    expect(month.find(d => d.iso === '2026-12-22')).toEqual(week('2026-12-22').days[1]);
    expect(weekAnchors('week', '2026-12-14')).toEqual(['2026-12-14']);
    const t = totals(month.filter(d => d.iso.startsWith('2026-12')));
    expect(t.progress).toMatchObject({ done: 20, total: 26 });
  });
  it('AC-9: the address gives the view and date; a bad or out-of-range date opens today', () => {
    expect(parseScheduleQuery({ view: 'month', date: '2026-12-14' })).toEqual({ view: 'month', date: '2026-12-14' });
    expect(parseScheduleQuery({ view: 'year', date: '2026-02-31' })).toEqual({ view: 'week', date: null });
    expect(parseScheduleQuery({ date: ['2026-12-14', 'x'] })).toEqual({ view: 'week', date: null });
    expect(clampDate('2026-12-14', bounds, today)).toBe('2026-12-14');
    for (const d of ['2020-01-01', '2030-01-01', null]) expect(clampDate(d, bounds, today)).toBe(today);
    expect(clampDate('2027-01-24', bounds, today)).toBe('2027-01-24'); // the Sunday of the last course week
  });
});

describe('review', () => {
  it('AC-5: every earlier missed day, oldest first', () => {
    expect(missedDays(cal, days, today).map(m => [m.iso, m.title])).toEqual([['2026-12-10', 'Class 15'], ['2026-12-17', 'Class 21'], ['2026-12-22', 'Class 25']]);
  });
  it('AC-6: dates before the learner joined are never missed and never counted', () => {
    const w = week('2026-12-10', { joinedOn: '2026-12-11' });
    expect(w.days.slice(0, 5).map(d => d.state)).toEqual(['done', 'done', 'done', 'before', 'done']);
    expect(w.progress.total).toBe(5);
    expect(w.attendance.held).toBe(4); // Friday and Saturday only
    expect(missedDays(cal, days, today, '2026-12-11').map(m => m.iso)).toEqual(['2026-12-17', '2026-12-22']);
  });
  it('AC-7: coming weeks list their materials too', () => {
    const w = week('2027-01-05');
    expect(w.days[0]).toMatchObject({ iso: '2027-01-04', state: 'upcoming', materials: [{ title: 'Class 35 slides' }] });
  });
  it('AC-8: a past week has no Join and no late check-in', () => {
    const online = { ...cal, blocks: cal.blocks.map(b => ({ ...b, mode: 'online' as const, link: 'https://meet.example/x' })) };
    const blocks = week('2026-12-22', { calendar: online }).days.flatMap(d => d.blocks);
    expect(blocks.length).toBe(10);
    expect(blocks.every(b => !b.join && !b.canCheckIn && b.status === 'ended')).toBe(true);
  });
  it('AC-11: without a calendar a past week shows sessions, hackathons and finished days; a study plan only this week', () => {
    const p = { now, sessions: [{ title: 'Joins live', startsAt: '2026-12-15T04:30:00Z' }], hackathons: [{ title: 'Retail', submitDueAt: '2026-12-19T12:30:00Z' }],
      studyDays: [{ day: 5, title: 'Next up', state: 'open', href: '/x', materials: 0 }],
      finished: [{ day: 4, title: 'Joins', state: 'done', href: '/levels/DA02/days/4', materials: 1, mats: mats.get('c4'), finishedOn: '2026-12-16' }] };
    const past = weekPlan({ ...p, anchor: '2026-12-16' });
    expect(past.days.map(d => d.items.map(i => i.title))).toEqual([[], ['Joins live'], ['Joins'], [], [], ['Hackathon submissions due: Retail'], []]);
    expect(past.days[2]).toMatchObject({ iso: '2026-12-16', items: [{ done: true, mats: [{ id: 'm-c4' }] }] });
    expect(past.days.every(d => d.past && !d.isToday)).toBe(true);
    expect(weekPlan({ ...p, anchor: '2027-01-05' }).days.flatMap(d => d.items)).toEqual([]);
    expect(weekPlan(p).days[1].items[0]).toMatchObject({ title: 'Next up' });
  });
});

describe('labels', () => {
  it('the day number is not repeated when the lesson title already has it', () => {
    expect(['Day 31 — Connect Power BI', 'Joins', 'Daylight saving'].map(titleHasDay)).toEqual([true, false, false]);
  });
});

describe('wiring', () => {
  it('AC-3/AC-9: the card offers Back to today and keeps its place in the address', () => {
    const c = src('components/learn/ScheduleCard.tsx');
    expect(c).toMatch(/t\('Back to today'\)/);
    expect(c).toMatch(/history\.replaceState/);
    expect(src('app/(app)/dashboard/page.tsx')).toMatch(/parseScheduleQuery/);
  });
  it('AC-10: the route needs learn:self and takes only a view and a date', () => {
    const r = src('app/api/v1/schedule/route.ts');
    expect(r).toMatch(/requirePerm\('learn:self'\)/);
    expect(r).not.toMatch(/userId|cohortId|enrollmentId/);
  });
});

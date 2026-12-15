// Hackathon Season, Phase 1 tasks 1-2: template, Week 0 and schedule (docs/specs/HACKATHON_MODULES_SPEC.md). Pure: no database.
import { describe, it, expect } from 'vitest';
import {
  SEASON_TEMPLATE, WEEK0_CHECKLIST, parseSeason, publishProblems, seasonSchedule, weekStates, isRankedWeek, seasonVisible, taskStatus, seasonWeekEvents, type SeasonInput, type SeasonTask,
} from '@/lib/domain/hackathonSeasonCore';

// 2027-01-03 is a Sunday.
const task = (week: number) => ({ week, title: `Build task ${week}`, brief: 'Ship one visible thing.', evidence: ['link'] as SeasonTask["evidence"], levelCode: 'L1' });
const six = (extra: Partial<SeasonInput> = {}) => parseSeason({ startDate: '2027-01-03', tasks: [1, 2, 3, 4, 5, 6].map(task), ...extra });
const ist = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16).replace('T', ' '); // IST wall clock

describe('season template and config', () => {
  it('AC-13: with no length chosen, the season is the six-week format', () => {
    const c = parseSeason({ startDate: '2027-01-03' });
    expect(c.weeks).toBe(6);
    expect(c.templateVersion).toBe(SEASON_TEMPLATE.version);
    expect(SEASON_TEMPLATE.weeks).toBe(6);
  });
  it('AC-13: a shorter season needs one task for every included week and no orphan week', () => {
    const short = parseSeason({ startDate: '2027-01-03', weeks: 3, tasks: [task(1), task(2)] });
    expect(publishProblems(short)).toContain('Week 3 has no build task.');
    const orphan = parseSeason({ startDate: '2027-01-03', weeks: 3, tasks: [task(1), task(2), task(3), task(5)] });
    expect(publishProblems(orphan)).toContain('Week 5 is outside this 3-week season.');
    const dup = parseSeason({ startDate: '2027-01-03', weeks: 2, tasks: [task(1), task(1), task(2)] });
    expect(publishProblems(dup)).toContain('Week 1 has more than one build task.');
    expect(publishProblems(parseSeason({ startDate: '2027-01-03', weeks: 3, tasks: [task(1), task(2), task(3)] }))).toEqual([]);
  });
  it('AC-13: a draft may be saved without tasks, but cannot be published', () => {
    const draft = parseSeason({ startDate: '2027-01-03' });
    expect(publishProblems(draft)).toHaveLength(6);
  });
  it('rejects a Week 1 start that is not a Sunday, a bad time, and a non-https link', () => {
    expect(() => parseSeason({ startDate: '2027-01-04' })).toThrow(/Sunday/);
    expect(() => parseSeason({ startDate: '2027-01-03', unlockTime: '7pm' })).toThrow();
    expect(() => parseSeason({ startDate: '2027-01-03', liveLink: 'http://meet.example.com/x' })).toThrow(/https/);
    expect(() => parseSeason({ startDate: '2027-01-03', weeks: 7 })).toThrow();
  });
  it('never hard-codes future weekly prompts: the template carries no task text', () => {
    expect(SEASON_TEMPLATE).not.toHaveProperty('tasks');
  });
});

describe('schedule (IST)', () => {
  it('AC-1: the preview shows Week 0 plus six build weeks with dates from the start date', () => {
    const s = seasonSchedule(six());
    expect(s.weeks.map(w => w.week)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(s.weeks.slice(1).every(w => w.task)).toBe(true);
    expect(s.weeks[0].checklist).toEqual(WEEK0_CHECKLIST);
  });
  it('AC-2: weekly unlock is Sunday 7:00 PM IST and the live class Sunday 7:30 PM IST', () => {
    const w1 = seasonSchedule(six()).weeks[1];
    expect(ist(w1.opensAt)).toBe('2027-01-03 19:00');
    expect(w1.live && ist(w1.live.at)).toBe('2027-01-03 19:30');
    expect(w1.opensLabel).toBe('Sun 3 Jan, 7:00 PM IST');
    expect(w1.live?.label).toBe('Sun 3 Jan, 7:30 PM IST');
    expect(ist(seasonSchedule(six()).weeks[6].opensAt)).toBe('2027-02-07 19:00');
  });
  it('AC-2: changing the configured times changes the displayed dates', () => {
    const w1 = seasonSchedule(six({ unlockTime: '18:00', liveTime: '20:00' })).weeks[1];
    expect(ist(w1.opensAt)).toBe('2027-01-03 18:00');
    expect(w1.live && ist(w1.live.at)).toBe('2027-01-03 20:00');
  });
  it('AC-14: Week 0 opens a week early; each task is due the next Sunday 6:59 PM IST; Demo Day is the Sunday after the last week, 7:30 PM IST', () => {
    const s = seasonSchedule(six());
    expect(ist(s.weeks[0].opensAt)).toBe('2026-12-27 19:00');
    expect(ist(s.weeks[0].dueAt)).toBe('2027-01-03 18:59');
    expect(ist(s.weeks[1].dueAt)).toBe('2027-01-10 18:59');
    expect(s.weeks[1].dueLabel).toBe('Sun 10 Jan, 6:59 PM IST');
    expect(ist(s.weeks[6].dueAt)).toBe('2027-02-14 18:59');
    expect(ist(s.demoDay.at)).toBe('2027-02-14 19:30');
    const short = seasonSchedule(parseSeason({ startDate: '2027-01-03', weeks: 3, tasks: [task(1), task(2), task(3)] }));
    expect(ist(short.demoDay.at)).toBe('2027-01-24 19:30');
  });
  it('AC-14: an admin due date/time or Demo Day date replaces the default', () => {
    const tasks = [1, 2, 3, 4, 5, 6].map(task);
    tasks[1] = { ...tasks[1], dueDate: '2027-01-16', dueTime: '23:59' } as typeof tasks[number];
    const s = seasonSchedule(six({ tasks, demoDay: { date: '2027-02-20', time: '11:00' } }));
    expect(ist(s.weeks[2].dueAt)).toBe('2027-01-16 23:59');
    expect(ist(s.demoDay.at)).toBe('2027-02-20 11:00');
  });
  it('AC-3: a configured help session and recording land on their week and date; help is optional', () => {
    const s = seasonSchedule(six({ help: [{ week: 2, date: '2027-01-14', start: '20:00', end: '21:00', link: 'https://meet.example.com/h', recordingUrl: 'https://rec.example.com/2' }] }));
    expect(s.weeks[2].help).toHaveLength(1);
    expect(ist(s.weeks[2].help[0].at)).toBe('2027-01-14 20:00');
    expect(s.weeks[2].help[0]).toMatchObject({ optional: true, label: 'Thu 14 Jan, 8:00 PM IST', link: 'https://meet.example.com/h', recordingUrl: 'https://rec.example.com/2' });
    expect(s.weeks[3].help).toEqual([]);
  });
  it('AC-3: a help session dated outside its week is a publish problem', () => {
    const c = six({ help: [{ week: 2, date: '2027-01-21', start: '20:00', end: '21:00' }] });
    expect(publishProblems(c)).toContain('The week 2 help session is not inside week 2.');
  });
});

describe('Week 0 and learner states', () => {
  it('AC-4: Week 0 has the first-win checklist and earns no rank points', () => {
    expect(WEEK0_CHECKLIST.map(i => i.key)).toEqual(['niche', 'promise', 'ask-ai', 'agent', 'proof']);
    expect(isRankedWeek(0)).toBe(false);
    expect([1, 2, 3, 4, 5, 6].every(isRankedWeek)).toBe(true);
    expect(seasonSchedule(six()).weeks[0].ranked).toBe(false);
  });
  it('AC-4: weeks are locked until their unlock time, then open, then closed after the due time', () => {
    const s = seasonSchedule(six());
    const at = (iso: string) => new Date(Date.parse(iso) - 330 * 60_000);
    expect(weekStates(s, at('2026-12-20T10:00:00Z')).every(w => w.state === 'locked')).toBe(true);
    const mid = weekStates(s, at('2027-01-05T10:00:00Z'));
    expect(mid.map(w => w.state)).toEqual(['closed', 'open', 'locked', 'locked', 'locked', 'locked', 'locked']);
    expect(weekStates(s, at('2027-01-03T18:58:00Z'))[0].state).toBe('open');
    expect(weekStates(s, at('2027-01-03T19:00:00Z'))[1].state).toBe('open');
  });
  it('AC-10: a draft season is invisible to learners; a published one only to its own cohort and institution', () => {
    const season = { tenantId: 't1', cohortId: 'c1', publishedAt: null as Date | null };
    const learner = { tenantId: 't1', cohortIds: ['c1'], staff: false };
    expect(seasonVisible(season, learner)).toBe(false);
    expect(seasonVisible(season, { ...learner, staff: true })).toBe(true);
    const pub = { ...season, publishedAt: new Date('2026-12-20') };
    expect(seasonVisible(pub, learner)).toBe(true);
    expect(seasonVisible(pub, { ...learner, cohortIds: ['c2'] })).toBe(false);
    expect(seasonVisible(pub, { ...learner, tenantId: 't2' })).toBe(false);
    expect(seasonVisible(pub, { tenantId: 't2', cohortIds: ['c1'], staff: true })).toBe(false);
  });
});

describe('weekly tasks reuse the existing activity, review and XP flow', () => {
  it('AC-4: Week 0 may point at a first-win activity; without one it is a checklist only', () => {
    expect(seasonSchedule(six()).weeks[0].task).toBeNull();
    const w0 = seasonSchedule(six({ week0: { levelCode: 'L1', activityIdx: 5 } })).weeks[0].task;
    expect(w0).toMatchObject({ week: 0, levelCode: 'L1', activityIdx: 5, href: '/levels/L1/activities/5' });
  });
  it('AC-5: every build task links to its existing level activity page (the proof activity by default)', () => {
    const s = seasonSchedule(six());
    expect(s.weeks[1].task).toMatchObject({ levelCode: 'L1', activityIdx: 5, href: '/levels/L1/activities/5' });
    const custom = seasonSchedule(six({ tasks: [{ ...task(1), activityIdx: 3 }, ...[2, 3, 4, 5, 6].map(task)] }));
    expect(custom.weeks[1].task?.href).toBe('/levels/L1/activities/3');
  });
  it('AC-5, AC-6: the task status comes from the existing submission and review state', () => {
    expect(taskStatus({ levelOpen: false, activityState: null, submissionState: null })).toBe('level_locked');
    expect(taskStatus({ levelOpen: true, activityState: null, submissionState: null })).toBe('to_do');
    expect(taskStatus({ levelOpen: true, activityState: 'completed', submissionState: 'pending' })).toBe('in_review');
    expect(taskStatus({ levelOpen: true, activityState: 'completed', submissionState: 'in_review' })).toBe('in_review');
    expect(taskStatus({ levelOpen: true, activityState: 'completed', submissionState: 'needs_changes' })).toBe('needs_changes');
    expect(taskStatus({ levelOpen: true, activityState: 'completed', submissionState: 'rejected' })).toBe('needs_changes');
    expect(taskStatus({ levelOpen: true, activityState: 'completed', submissionState: 'approved' })).toBe('approved');
    expect(taskStatus({ levelOpen: true, activityState: 'completed', submissionState: null })).toBe('done');
    expect(taskStatus({ levelOpen: true, activityState: 'skipped', submissionState: null })).toBe('to_do');
  });
  it('AC-3: live classes, help sessions, recordings, task deadlines and Demo Day feed the existing This week plan', () => {
    const c = six({ liveLink: 'https://meet.example.com/live', help: [{ week: 2, date: '2027-01-14', start: '20:00', end: '21:30', link: 'https://meet.example.com/h' }],
      tasks: [{ ...task(1), recordingUrl: 'https://rec.example.com/1' }, ...[2, 3, 4, 5, 6].map(task)] });
    const ev = seasonWeekEvents(seasonSchedule(c), 'AI Season');
    const live = ev.sessions.filter(x => x.kind === 'live_class');
    expect(live).toHaveLength(6);
    expect(live[0]).toMatchObject({ title: 'AI Season · Week 1 live class', startsAt: '2027-01-03T14:00:00.000Z', liveLink: 'https://meet.example.com/live', recordingUrl: 'https://rec.example.com/1' });
    expect(ev.sessions.find(x => x.kind === 'help_session')).toMatchObject({ title: 'AI Season · Week 2 help session (optional)', startsAt: '2027-01-14T14:30:00.000Z', durationMin: 90 });
    expect(ev.sessions.find(x => x.kind === 'demo_day')).toMatchObject({ title: 'AI Season · Demo Day', startsAt: '2027-02-14T14:00:00.000Z' });
    expect(ev.deadlines[0]).toEqual({ title: 'AI Season · Week 1: Build task 1', submitDueAt: new Date('2027-01-10T13:29:00.000Z') });
    expect(ev.deadlines).toHaveLength(6);
  });
});

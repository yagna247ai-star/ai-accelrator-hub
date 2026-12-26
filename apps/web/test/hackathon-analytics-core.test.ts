// Hackathon analytics, pure rules (docs/HACKATHON_ANALYTICS_SPEC.md). No database.
import { describe, it, expect } from 'vitest';
import { buildAnalytics, peopleCsv, canSeeAnalytics, istDay, type AnalyticsInput } from '@/lib/domain/hackathonAnalyticsCore';

const now = new Date('2026-12-22T06:00:00Z'); // 11:30 IST
const days = (n: number) => new Date(now.getTime() - n * 86_400_000);
const levels = [
  { week: 1, title: 'Level 1', activities: [{ key: 'a', title: 'A' }, { key: 'b', title: 'B' }] },
  { week: 2, title: 'Level 2', activities: [{ key: 'c', title: 'C' }] },
];
const base = (o: Partial<AnalyticsInput> = {}): AnalyticsInput => ({
  levels,
  people: [
    { userId: 'm1', name: 'Asha', type: 'member' },
    { userId: 'm2', name: 'Ravi', type: 'member' },
    { userId: 'g1', name: 'Gita', type: 'guest' },
    { userId: 'm3', name: 'Zed', type: 'member' },
  ],
  progress: [
    // Asha finished everything; Ravi did Level 1 activity a, 10 days ago; Gita started b today.
    { userId: 'm1', activityKey: '1-a', completedAt: days(3), xp: 50, updatedAt: days(3) },
    { userId: 'm1', activityKey: '1-b', completedAt: days(2), xp: 50, updatedAt: days(2) },
    { userId: 'm1', activityKey: '2-c', completedAt: days(1), xp: 80, updatedAt: days(1) },
    { userId: 'm2', activityKey: '1-a', completedAt: days(10), xp: 50, updatedAt: days(10) },
    { userId: 'g1', activityKey: '1-b', completedAt: null, xp: 0, updatedAt: days(0) },
    { userId: 'staff1', activityKey: '1-a', completedAt: days(0), xp: 50, updatedAt: days(0) }, // a staff preview: not counted
  ],
  proofs: [
    { userId: 'm1', activityKey: '1-b', step: 0, passed: false, createdAt: days(2) },
    { userId: 'm1', activityKey: '1-b', step: 0, passed: true, createdAt: days(2) },
    { userId: 'g1', activityKey: '1-b', step: 0, passed: false, createdAt: days(0) },
    { userId: 'staff1', activityKey: '1-b', step: 0, passed: true, createdAt: days(0) },
  ],
  teams: 2, entriesSubmitted: 1, entriesTotal: 2, peerReviews: 3,
  now,
  ...o,
});

describe('AC-1: the headline', () => {
  it('AC-1: counts taking part, started, active, stuck and finished; ignores staff previews', () => {
    const a = buildAnalytics(base());
    expect(a.headline.takingPart).toBe(4);
    expect(a.headline.started).toBe(3);
    expect(a.headline.active7d).toBe(2); // Asha (1 day ago) and Gita (today); Ravi was 10 days ago
    expect(a.headline.stuck).toBe(1); // Ravi
    expect(a.headline.finished).toBe(1); // Asha
    expect(a.headline.activitiesDone).toBe(4);
    expect(a.headline.points).toBe(230);
    expect(a.headline.proofs).toBe(3);
    expect(a.headline.teams).toBe(2);
    expect(a.headline.entriesSubmitted).toBe(1);
  });
});

describe('AC-2: members and guests', () => {
  it('AC-2: each person once, in the right group', () => {
    const a = buildAnalytics(base());
    expect(a.split.member).toEqual({ takingPart: 3, started: 2, finished: 1 });
    expect(a.split.guest).toEqual({ takingPart: 1, started: 1, finished: 0 });
  });
});

describe('AC-3: the Level funnel', () => {
  it('AC-3: started = any progress or proof on the Level; finished = all its activities done', () => {
    const a = buildAnalytics(base());
    expect(a.levels.map(l => [l.week, l.started, l.finished])).toEqual([[1, 3, 1], [2, 1, 1]]);
  });
});

describe('AC-4: activities', () => {
  it('AC-4: pass rate, average tries and first-try pass rate', () => {
    const a = buildAnalytics(base());
    const b = a.activities.find(x => x.key === 'b')!;
    expect(b.started).toBe(2);
    expect(b.done).toBe(1);
    expect(b.donePct).toBe(50);
    expect(b.proofs).toBe(3);
    expect(b.passRate).toBe(33); // 1 of 3
    expect(b.avgTries).toBe(1.5); // 3 proofs over 2 (person, step) pairs
    expect(a.headline.firstTryPassPct).toBe(0); // neither pair passed first time
  });
  it('AC-4: the hardest 3 skip activities with fewer than 5 proofs', () => {
    const proofs = Array.from({ length: 6 }, (_, i) => ({ userId: `m${i % 2 + 1}`, activityKey: '2-c', step: i, passed: i === 0, createdAt: days(1) }));
    const a = buildAnalytics(base({ proofs: [...base().proofs, ...proofs] }));
    expect(a.hardest.map(h => h.key)).toEqual(['c']); // b has only 3 proofs from counted people
  });
});

describe('AC-5: daily series', () => {
  it('AC-5: 14 IST days ending today, zero-filled', () => {
    const a = buildAnalytics(base());
    expect(a.daily).toHaveLength(14);
    expect(a.daily[13].day).toBe('2026-12-22');
    expect(a.daily[0].day).toBe('2026-12-09');
    expect(a.daily.find(d => d.day === '2026-12-20')).toMatchObject({ proofs: 2, done: 1, people: 1 });
    expect(a.daily.find(d => d.day === '2026-12-15')).toMatchObject({ proofs: 0, done: 0, people: 0 });
  });
  it('AC-5: 20:00 UTC is the next IST day', () => {
    expect(istDay(new Date('2026-12-21T20:00:00Z'))).toBe('2026-12-22');
    expect(istDay(new Date('2026-12-21T18:00:00Z'))).toBe('2026-12-21');
  });
});

describe('AC-6: people', () => {
  it('AC-6: sorted by points, then activities, then name; with status', () => {
    const a = buildAnalytics(base());
    expect(a.people.map(p => [p.name, p.status])).toEqual([['Asha', 'finished'], ['Ravi', 'stuck'], ['Gita', 'active'], ['Zed', 'not_started']]);
    expect(a.people[0]).toMatchObject({ done: 3, points: 180, type: 'member' });
    expect(a.people[3].lastActive).toBeNull();
  });
});

describe('AC-7: zero denominators', () => {
  it('AC-7: rates are null, not NaN', () => {
    const a = buildAnalytics(base({ people: [], progress: [], proofs: [] }));
    expect(a.headline.startedPct).toBeNull();
    expect(a.headline.firstTryPassPct).toBeNull();
    expect(a.activities.every(x => x.passRate === null && x.donePct === null && x.avgTries === null)).toBe(true);
    expect(a.levels.every(l => l.finishedPct === null)).toBe(true);
  });
});

describe('AC-8: CSV', () => {
  it('AC-8: quotes, and defuses formula cells', () => {
    const csv = peopleCsv([
      { userId: 'x', name: '=HYPERLINK("http://bad")', type: 'guest', done: 1, points: 10, lastActive: new Date('2026-12-21T20:00:00Z'), status: 'active' },
      { userId: 'y', name: 'Rao, "Ravi"', type: 'member', done: 0, points: 0, lastActive: null, status: 'not_started' },
    ]);
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('Name,Type,Activities done,Points,Last active (IST),Status');
    expect(lines[1]).toBe('"\'=HYPERLINK(""http://bad"")",Guest,1,10,2026-12-22,Active');
    expect(lines[2]).toBe('"Rao, ""Ravi""",Member,0,0,,Not started');
    for (const bad of ['+1', '-1', '@x']) expect(peopleCsv([{ userId: 'z', name: bad, type: 'member', done: 0, points: 0, lastActive: null, status: 'not_started' }])).toContain(`"'${bad}"`);
  });
});

describe('AC-9: access', () => {
  it('AC-9: cohort:manage or analytics:read only', () => {
    expect(canSeeAnalytics(['cohort:manage'])).toBe(true);
    expect(canSeeAnalytics(['analytics:read'])).toBe(true);
    expect(canSeeAnalytics(['learn:self', 'ai:use'])).toBe(false);
    expect(canSeeAnalytics([])).toBe(false);
  });
});

// Hackathon ranks, pure rules (docs/HACKATHON_RANKS_SPEC.md). No database.
import { describe, it, expect } from 'vitest';
import { hackathonPoints, rowSource, chooseHackathon, type HackathonLedgerRow } from '@/lib/domain/hackathonRanksCore';
import { seasonXpKey, activityKey } from '@/lib/domain/seasonPathCore';

const src = { hackathonId: 'h1', seasonId: 's1', entryIds: ['e1'] };
const at = (h: number) => new Date(Date.UTC(2026, 11, 20, h));
const act = (userId: string, week: number, amount: number, h: number, season = 's1', keyUser = userId): HackathonLedgerRow =>
  ({ userId, amount, idempotencyKey: seasonXpKey(season, activityKey(week, 'task-a'), keyUser), createdAt: at(h) });
const row = (userId: string, idempotencyKey: string, amount: number, h: number): HackathonLedgerRow => ({ userId, idempotencyKey, amount, createdAt: at(h) });

describe('AC-1: only this hackathon counts', () => {
  it('AC-1: adds Level activities, the submitted entry and the win', () => {
    const p = hackathonPoints([act('a', 1, 20, 1), act('a', 2, 30, 2), row('a', 'hackathon:e1:a', 10, 3), row('a', 'hackathon-win:h1:a', 25, 4)], src);
    expect(p.get('a')).toEqual({ points: 85, reachedAt: at(4), topLevel: 2 });
  });
  it('AC-1: ignores other seasons, other entries, other wins and course XP', () => {
    const p = hackathonPoints([act('a', 1, 20, 1, 's2'), row('a', 'hackathon:e9:a', 10, 2), row('a', 'hackathon-win:h2:a', 25, 3), row('a', 'level:L01:a', 100, 4)], src);
    expect(p.size).toBe(0);
  });
  it('AC-1: a hackathon without a season counts only its entry', () => {
    expect(rowSource('season:null:1-x:a', { ...src, seasonId: null })).toBeNull();
    expect(rowSource('hackathon:e1:a', { ...src, seasonId: null })).toBe('entry');
  });
  it('AC-1: after an account merge the points belong to the person on the row, not the one in the key', () => {
    expect([...hackathonPoints([act('new', 1, 20, 1, 's1', 'old')], src).keys()]).toEqual(['new']);
  });
});

describe('AC-2: Week 0 and the Level filter', () => {
  const rows = [act('a', 0, 20, 1), act('a', 1, 20, 2), act('a', 12, 40, 3), row('a', 'hackathon:e1:a', 10, 4)];
  it('AC-2: Week 0 never counts', () => {
    expect(hackathonPoints(rows, src).get('a')!.points).toBe(70);
    expect(hackathonPoints(rows, src, { level: 0 }).size).toBe(0);
  });
  it('AC-2: a Level keeps only its own points (1 is not 12), without the team entry', () => {
    expect(hackathonPoints(rows, src, { level: 1 }).get('a')!.points).toBe(20);
    expect(hackathonPoints(rows, src, { level: 12 }).get('a')!.points).toBe(40);
  });
});

describe('AC-3: yesterday and ties', () => {
  it('AC-3: `before` leaves out later points, and reachedAt is when the total was reached', () => {
    const rows = [act('a', 2, 30, 9), act('a', 1, 20, 1)]; // out of order on purpose
    expect(hackathonPoints(rows, src).get('a')!.reachedAt).toEqual(at(9));
    expect(hackathonPoints(rows, src, { before: at(9) }).get('a')).toEqual({ points: 20, reachedAt: at(1), topLevel: 1 });
  });
});

describe('AC-6: which board opens', () => {
  const options = [{ slug: 'new' }, { slug: 'old' }];
  const base = { options, courseRequested: false, guest: false, hasCourse: true };
  it('AC-6: a learner with a course keeps the course ranks unless a hackathon is asked for', () => {
    expect(chooseHackathon(base)).toBeNull();
    expect(chooseHackathon({ ...base, requested: 'old' })).toEqual({ slug: 'old' });
    expect(chooseHackathon({ ...base, requested: 'not-mine' })).toBeNull();
  });
  it('AC-6: a guest, or someone without a course, gets the newest hackathon', () => {
    expect(chooseHackathon({ ...base, guest: true })).toEqual({ slug: 'new' });
    expect(chooseHackathon({ ...base, guest: true, courseRequested: true })).toBeNull();
    expect(chooseHackathon({ ...base, hasCourse: false })).toEqual({ slug: 'new' });
    expect(chooseHackathon({ ...base, hasCourse: false, options: [] })).toBeNull();
  });
});

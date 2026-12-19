// Open hackathons, pure rules (docs/HACKATHON_OPEN_SEASON_SPEC.md). No database.
import { describe, it, expect } from 'vitest';
import { parseSeason, seasonVisible } from '@/lib/domain/hackathonSeasonCore';
import { openTaskStatus } from '@/lib/domain/seasonPathCore';

const season = (o: Partial<{ audience: 'cohort' | 'everyone'; publishedAt: Date | null; cohortId: string | null }> = {}) => ({ tenantId: 't1', cohortId: 'c1', publishedAt: new Date('2026-12-20'), audience: 'everyone' as const, ...o });
const viewer = (o: Partial<{ tenantId: string; cohortIds: string[]; staff: boolean }> = {}) => ({ tenantId: 't1', cohortIds: [], staff: false, ...o });

describe('AC-1: the audience setting', () => {
  it('AC-1: defaults to cohort, keeps everyone, refuses anything else', () => {
    expect(parseSeason({ startDate: '2027-01-03' }).audience).toBe('cohort');
    expect(parseSeason({ startDate: '2027-01-03', audience: 'everyone' }).audience).toBe('everyone');
    expect(() => parseSeason({ startDate: '2027-01-03', audience: 'public' })).toThrow();
  });
});

describe('AC-2: who sees an open season', () => {
  it('AC-2: a published everyone season is visible to any member of the institution, in a cohort or not', () => {
    expect(seasonVisible(season(), viewer())).toBe(true);
    expect(seasonVisible(season({ cohortId: null }), viewer({ cohortIds: ['other'] }))).toBe(true);
  });
  it('AC-2: a draft is staff-only and another institution never sees it', () => {
    expect(seasonVisible(season({ publishedAt: null }), viewer())).toBe(false);
    expect(seasonVisible(season({ publishedAt: null }), viewer({ staff: true }))).toBe(true);
    expect(seasonVisible(season(), viewer({ tenantId: 't2' }))).toBe(false);
  });
  it('AC-2: a cohort season keeps the cohort rule', () => {
    expect(seasonVisible(season({ audience: 'cohort' }), viewer())).toBe(false);
    expect(seasonVisible(season({ audience: 'cohort' }), viewer({ cohortIds: ['c1'] }))).toBe(true);
    expect(seasonVisible({ tenantId: 't1', cohortId: 'c1', publishedAt: new Date() }, viewer())).toBe(false);
  });
});

describe('AC-5: the weekly task without a course', () => {
  const level = { week: 2, activities: [{ key: 'think', kind: 'steps' }, { key: 'build', kind: 'steps' }, { key: 'build-task', kind: 'task' }] };
  it('AC-5: to_do until every other activity of the Level is complete, then done', () => {
    expect(openTaskStatus(level, new Set())).toBe('to_do');
    expect(openTaskStatus(level, new Set(['2-think']))).toBe('to_do');
    expect(openTaskStatus(level, new Set(['2-think', '2-build']))).toBe('done');
    expect(openTaskStatus(level, new Set(['1-think', '1-build']))).toBe('to_do');
  });
  it('AC-5: a Level with only the task never completes by itself', () => {
    expect(openTaskStatus({ week: 1, activities: [{ key: 'build-task', kind: 'task' }] }, new Set())).toBe('to_do');
  });
});

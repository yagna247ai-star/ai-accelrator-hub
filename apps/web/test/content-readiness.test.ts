import { describe, it, expect } from 'vitest';
import { courseReadiness, sessionLevelProblem } from '@/lib/domain/contentReadinessCore';

const lv = (idx: number, o: Partial<{ published: boolean; activities: number; days: number; daysWithMaterial: number }> = {}) => ({ idx, title: `Level ${idx}`, published: true, activities: 4, days: 5, daysWithMaterial: 5, ...o });

describe('content readiness of a course', () => {
  it('a fully built course is ready', () => {
    const r = courseReadiness([lv(1), lv(2)]);
    expect(r).toMatchObject({ levels: 2, published: 2, withActivities: 2, ready: true, percent: 100, gaps: [] });
  });
  it('an unpublished level, or one with no activities, is named as a gap and the course is not ready', () => {
    const r = courseReadiness([lv(1), lv(2, { published: false }), lv(3, { activities: 0 })]);
    expect(r.ready).toBe(false); expect(r.published).toBe(2); expect(r.withActivities).toBe(2);
    expect(r.gaps).toEqual(['Level 2 is not published', 'Level 3 has no activities']);
    expect(r.percent).toBe(33);
  });
  it('materials are advice, not a blocker: days without links are counted but do not stop readiness', () => {
    const r = courseReadiness([lv(1, { days: 5, daysWithMaterial: 2 })]);
    expect(r.ready).toBe(true); expect(r.days).toBe(5); expect(r.daysWithMaterial).toBe(2);
  });
  it('lists at most five gaps, then how many more', () => {
    const r = courseReadiness(Array.from({ length: 9 }, (_, i) => lv(i + 1, { published: false })));
    expect(r.gaps).toHaveLength(6); expect(r.gaps[5]).toBe('and 4 more');
  });
  it('a course with no levels is not ready', () => { expect(courseReadiness([])).toMatchObject({ ready: false, percent: 0 }); });
});

describe('a session is tied to a level of the cohort’s course', () => {
  it('accepts a level that exists', () => { expect(sessionLevelProblem(3, 9)).toBeNull(); expect(sessionLevelProblem(1, 1)).toBeNull(); });
  it('refuses zero, a fraction, or a level past the course', () => {
    for (const n of [0, -1, 2.5, 10]) expect(sessionLevelProblem(n, 9)).toMatch(/level/i);
  });
  it('with no course on the cohort, only Level 1 is allowed', () => { expect(sessionLevelProblem(1, 0)).toBeNull(); expect(sessionLevelProblem(2, 0)).toMatch(/course/i); });
});

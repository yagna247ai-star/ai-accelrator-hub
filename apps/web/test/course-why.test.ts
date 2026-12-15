/** docs/REGISTRATION_REDESIGN_SPEC.md AC-14: "why is this course not offered" gives the exact reason. Pure. */
import { describe, it, expect } from 'vitest';
import { explainCourse, type CourseProbe } from '@/lib/domain/courseWhyCore';

const probe = (o: Partial<CourseProbe> = {}): CourseProbe => ({ slug: 'data-analytics-journey', title: 'AI-Powered Data Analytics Journey', tenantName: 'SLN', tenantSlug: 'sln', tenantStatus: 'active', published: true, levelIdxs: [1, 2, 3], ...o });

describe('explainCourse (AC-14)', () => {
  it('a published course in an active institution with Level 1 can be offered', () => {
    const r = explainCourse(probe()); expect(r.eligible).toBe(true); expect(r.problems).toEqual([]);
  });
  it('says when the institution is not active', () => {
    const r = explainCourse(probe({ tenantStatus: 'suspended' })); expect(r.eligible).toBe(false); expect(r.problems.join(' ')).toMatch(/SLN.*suspended/i);
  });
  it('says when it is not published', () => {
    const r = explainCourse(probe({ published: false })); expect(r.eligible).toBe(false); expect(r.problems.join(' ')).toMatch(/not published/i);
  });
  it('says when there is no level numbered 1, and which numbers exist', () => {
    const r = explainCourse(probe({ levelIdxs: [0, 2, 3] })); expect(r.eligible).toBe(false);
    expect(r.problems.join(' ')).toMatch(/no level 1/i); expect(r.problems.join(' ')).toMatch(/0, 2, 3/);
    expect(explainCourse(probe({ levelIdxs: [] })).problems.join(' ')).toMatch(/no levels at all/i);
  });
  it('lists every problem at once, not just the first', () => {
    expect(explainCourse(probe({ published: false, levelIdxs: [] })).problems.length).toBeGreaterThanOrEqual(2);
  });
  it('says how it was matched: by slug, or only by title', () => {
    expect(explainCourse(probe()).matchedBy).toBe('slug');
    expect(explainCourse(probe({ slug: 'something-else' })).matchedBy).toBe('title');
  });
});

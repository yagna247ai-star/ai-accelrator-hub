/** docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md AC-1, AC-2, AC-5, AC-6: setup checklist, batch code, course for a sign-up. Pure. */
import { describe, it, expect } from 'vitest';
import { setupStatus, type SetupSnapshot } from '@/lib/domain/setupCore';
import { cleanJoinCode, signupSlug } from '@/lib/domain/joinCodeCore';

const base: SetupSnapshot = {
  selfServe: false,
  institution: { hasCode: true, hasAdmin: true },
  courses: { offered: 2, withLevel1: 2, hasDefault: true },
  cohorts: { total: 1, withCourse: 1, withoutCourse: 0, withDate: 1 },
  content: { levelsTotal: 30, levelsPublished: 30 },
  people: { staff: 2, learners: 5 },
};
const snap = (o: Partial<SetupSnapshot> = {}): SetupSnapshot => ({ ...base, ...o });
const byId = (s: SetupSnapshot) => Object.fromEntries(setupStatus(s).steps.map(x => [x.id, x]));

describe('setupStatus (AC-1, AC-2, AC-9)', () => {
  it('lists the six steps in order', () => {
    expect(setupStatus(base).steps.map(s => s.id)).toEqual(['institution', 'courses', 'cohorts', 'content', 'people', 'launch']);
  });
  it('a fully set up institution is ready, every step done', () => {
    const r = setupStatus(base);
    expect(r.ready).toBe(true); expect(r.steps.every(s => s.state === 'done')).toBe(true); expect(r.doneCount).toBe(6);
  });
  it('no offered course: courses is next, and steps 3 to 6 are blocked by it, with a reason', () => {
    const s = byId(snap({ courses: { offered: 0, withLevel1: 0, hasDefault: false } }));
    expect(s.courses.state).toBe('next'); expect(s.courses.reason).toMatch(/course/i);
    for (const id of ['cohorts', 'content', 'people', 'launch']) { expect(s[id].state).toBe('blocked'); expect(s[id].blockedBy).toBe('courses'); expect(s[id].reason).toMatch(/course/i); }
  });
  it('no code yet: the institution step is next and courses is blocked by it', () => {
    const s = byId(snap({ institution: { hasCode: false, hasAdmin: false } }));
    expect(s.institution.state).toBe('next'); expect(s.institution.reason).toMatch(/code/i);
    expect(s.courses.state).toBe('blocked'); expect(s.courses.blockedBy).toBe('institution');
  });
  it('no owner admin yet only recommends one: it never blocks courses or the rest', () => {
    const r = setupStatus(snap({ institution: { hasCode: true, hasAdmin: false } })); const s = byId(snap({ institution: { hasCode: true, hasAdmin: false } }));
    expect(s.institution.state).toBe('optional'); expect(s.institution.reason).toMatch(/admin/i);
    expect(s.courses.state).toBe('done'); expect(r.ready).toBe(true);
  });
  it('courses offered but no default, or no Level 1, is not done', () => {
    expect(byId(snap({ courses: { offered: 2, withLevel1: 2, hasDefault: false } })).courses.reason).toMatch(/default/i);
    expect(byId(snap({ courses: { offered: 2, withLevel1: 0, hasDefault: true } })).courses.reason).toMatch(/level 1/i);
  });
  it('cohorts without a course are flagged, and the batch link cannot be launched yet', () => {
    const s = byId(snap({ cohorts: { total: 3, withCourse: 1, withoutCourse: 2, withDate: 3 } }));
    expect(s.cohorts.state).toBe('next'); expect(s.cohorts.reason).toMatch(/2 cohorts? .*no course/i);
  });
  it('no cohorts: optional for the self-serve institution, next for any other', () => {
    const none = { total: 0, withCourse: 0, withoutCourse: 0, withDate: 0 };
    expect(byId(snap({ selfServe: true, cohorts: none })).cohorts.state).toBe('optional');
    expect(byId(snap({ cohorts: none })).cohorts.state).toBe('next');
    expect(setupStatus(snap({ selfServe: true, cohorts: none })).ready).toBe(true);
  });
  it('a cohort with a course but no start date is not done', () => {
    expect(byId(snap({ cohorts: { total: 1, withCourse: 1, withoutCourse: 0, withDate: 0 } })).cohorts.reason).toMatch(/start date/i);
  });
  it('content: counts published levels; people: needs a mentor or reviewer', () => {
    expect(byId(snap({ content: { levelsTotal: 30, levelsPublished: 12 } })).content.reason).toMatch(/12 of 30/);
    expect(byId(snap({ people: { staff: 0, learners: 0 } })).people.state).toBe('next');
  });
  it('launch waits for learners to be able to join: ready but no learners yet is next', () => {
    const s = byId(snap({ people: { staff: 1, learners: 0 } }));
    expect(s.launch.state).toBe('next'); expect(s.launch.reason).toMatch(/link/i);
  });
  it('every step names the screen that fixes it', () => {
    for (const s of setupStatus(base).steps) expect(s.href).toMatch(/^\//);
  });
});

describe('cleanJoinCode (AC-6)', () => {
  it('keeps letters, digits and dashes, trims, and caps the length', () => {
    expect(cleanJoinCode('  SLN-AB12CD34 ')).toBe('SLN-AB12CD34');
    expect(cleanJoinCode('a<b>c;d')).toBe('abcd');
    expect(cleanJoinCode('x'.repeat(80))).toHaveLength(40);
  });
  it('anything else is empty', () => { expect(cleanJoinCode(null)).toBe(''); expect(cleanJoinCode(undefined)).toBe(''); expect(cleanJoinCode('   ')).toBe(''); });
});

describe('signupSlug (AC-5): the batch decides the course', () => {
  it('a cohort with a course wins over any chosen course', () => expect(signupSlug('data-analytics', 'genai-path')).toBe('data-analytics'));
  it('a cohort without a course leaves the learner to choose', () => {
    expect(signupSlug(null, 'genai-path')).toBe('genai-path');
    expect(signupSlug(undefined, '')).toBe('');
  });
});

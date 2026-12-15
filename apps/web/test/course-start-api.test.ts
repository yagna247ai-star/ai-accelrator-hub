/** docs/REGISTRATION_REDESIGN_SPEC.md AC-5, AC-7, AC-8: a learner with no course starts one; nobody else is moved. Runs on the test database. */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { register } from '@/lib/domain/account';
import { registrationJourneys, openCoursesFor, signupCourses, startOwnCourse } from '@/lib/domain/journeyAccess';

const PW = 'Course-start-12345';
const ctxFor = async (email: string): Promise<Ctx> => { const u = await prisma.user.findUniqueOrThrow({ where: { email } }); const m = await prisma.membership.findFirstOrThrow({ where: { userId: u.id } }); return { userId: u.id, email, name: u.name ?? '', tenantId: m.tenantId, tenantSlug: '', tenantName: '', role: 'learner', cohortId: null, superAdmin: false, perms: ['learn:self'] }; };
let later: Ctx, enrolled: Ctx;

beforeAll(async () => {
  await register({ name: 'Course Enrolled', email: 'course.enrolled@test.in', password: PW, birthYear: 1990, acceptTerms: true });
  enrolled = await ctxFor('course.enrolled@test.in');
  await register({ name: 'Course Later', email: 'course.later@test.in', password: PW, birthYear: 1990, acceptTerms: true });
  later = await ctxFor('course.later@test.in');
  await prisma.enrollment.deleteMany({ where: { userId: later.userId } }); // the state of an account made while no course was open
});

describe('mandatory catalogue course (spec AC-13)', () => {
  it('registrationJourneys lists a mandatory slug even when it is not published, but never another unpublished course', async () => {
    const t = await prisma.tenant.findFirstOrThrow({ select: { id: true } });
    const listed = await registrationJourneys(prisma, t.id, ['data-analytics-journey']);
    const plain = await registrationJourneys(prisma, t.id);
    expect(plain.every(c => c.slug !== 'data-analytics-journey') || listed.some(c => c.slug === 'data-analytics-journey')).toBe(true);
    const extra = listed.filter(c => !plain.some(p => p.slug === c.slug));
    expect(extra.every(c => c.slug === 'data-analytics-journey')).toBe(true);
  });
});

describe('mandatory course from any institution (spec AC-13)', () => {
  it('signupCourses lists the mandatory course when any active institution has it published, unless the institution has its own copy', async () => {
    const list = await signupCourses(prisma, later.tenantId);
    const src = await prisma.journey.findFirst({ where: { slug: 'data-analytics-journey', isPublished: true, levels: { some: { idx: 1 } }, tenant: { status: 'active' } } });
    const own = await prisma.journey.findUnique({ where: { tenantId_slug: { tenantId: later.tenantId, slug: 'data-analytics-journey' } } });
    if (src && !own) expect(list.some(c => c.slug === 'data-analytics-journey')).toBe(true);
    if (!src && !own) expect(list.some(c => c.slug === 'data-analytics-journey')).toBe(false);
  });
});

describe('start your own course', () => {
  it('AC-5: the open courses list each course with its level titles in order', async () => {
    const list = await registrationJourneys(prisma, later.tenantId);
    if (!list.length) return; // a test database with no published course has nothing to list
    for (const c of list) { expect(c.outline.length).toBeGreaterThan(0); expect(c.outline.map(l => l.idx)).toEqual([...c.outline.map(l => l.idx)].sort((a, b) => a - b)); }
  });

  it('AC-7: a learner with no course starts one, Level 1 is available, and it is audited', async () => {
    const list = (await openCoursesFor(later)).courses.filter(c => c.config?.track !== 'critical');
    if (!list.length) return;
    expect((await openCoursesFor(later)).enrolled).toBe(false);
    await startOwnCourse(later, { slug: list[0].slug });
    const e = await prisma.enrollment.findFirstOrThrow({ where: { userId: later.userId, state: 'active' } });
    const p = await prisma.progress.findFirstOrThrow({ where: { enrollmentId: e.id } });
    expect(p.state).toBe('available');
    expect(await prisma.auditLog.count({ where: { actorUserId: later.userId, action: 'journey.self_started' } })).toBe(1);
  });

  it('AC-7: a learner who already has a course is refused, and nothing changes', async () => {
    const before = await prisma.enrollment.count({ where: { userId: enrolled.userId } });
    const list = (await registrationJourneys(prisma, enrolled.tenantId));
    if (!list.length || !before) return;
    await expect(startOwnCourse(enrolled, { slug: list[0].slug })).rejects.toMatchObject({ status: 409 });
    expect(await prisma.enrollment.count({ where: { userId: enrolled.userId } })).toBe(before);
    expect((await openCoursesFor(enrolled)).courses).toEqual([]);
  });

  it('AC-7: a course that is not open is refused', async () => {
    const fresh = await prisma.enrollment.findFirst({ where: { userId: later.userId } });
    if (fresh) await prisma.enrollment.deleteMany({ where: { userId: later.userId } });
    await expect(startOwnCourse(later, { slug: 'no-such-course' })).rejects.toMatchObject({ status: 400 });
  });

  it('AC-7: a Critical course needs the rules tick', async () => {
    const critical = (await registrationJourneys(prisma, later.tenantId)).find(c => c.config?.track === 'critical');
    if (!critical) return;
    await expect(startOwnCourse(later, { slug: critical.slug })).rejects.toMatchObject({ status: 400 });
  });

  it('AC-8: signing up with no course open says to choose a course', async () => {
    const n = await prisma.notification.findFirst({ where: { userId: later.userId, template: 'welcome' } });
    expect(n).toBeTruthy();
    if (n && !(await prisma.enrollment.count({ where: { userId: later.userId } }))) expect(n.payload ?? '').toMatch(/choose your course|Start with Level 1/i);
  });
});

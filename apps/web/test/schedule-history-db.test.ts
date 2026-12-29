// docs/SCHEDULE_HISTORY_SPEC.md with the database. Needs TEST_DATABASE_URL (run with `npm test`). Builds its own institution and people.
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { AppError } from '@/lib/server/errors';
import { defaultCalendar, isoOf } from '@/lib/domain/cohortCalendar';
import { learnerSchedule } from '@/lib/domain/cohortWeek';
import { openMaterial } from '@/lib/domain/dayMaterials';

const tag = `sh${Date.now().toString(36)}`;
const DAY = 86_400_000;
const today = isoOf(Date.now());
const ago = (n: number) => isoOf(Date.now() - n * DAY);
const refused = (p: Promise<unknown>) => expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.status === 403);
let ana: Ctx, late: Ctx, plain: Ctx, other: Ctx;
let l1: { id: string; code: string }, lockedMat: string, openMat: string;

async function learner(tenantId: string, name: string, journeyId: string, cohortId: string, enrolledAt: Date) {
  const role = await prisma.role.findUniqueOrThrow({ where: { code: 'learner' } });
  const u = await prisma.user.create({ data: { email: `${name}.${tag}@test.in`, name } });
  await prisma.membership.create({ data: { tenantId, userId: u.id, roleId: role.id, cohortId, status: 'active' } });
  const e = await prisma.enrollment.create({ data: { tenantId, userId: u.id, journeyId, cohortId, enrolledAt } });
  const ctx: Ctx = { userId: u.id, email: u.email, name, tenantId, tenantSlug: tag, tenantName: tag, role: 'learner', cohortId, superAdmin: false, perms: ['learn:self'] };
  return { ctx, enrollmentId: e.id };
}

beforeAll(async () => {
  const t = await prisma.tenant.create({ data: { slug: tag, name: 'Schedule Institute' } });
  const course = async (n: number) => {
    const j = await prisma.journey.create({ data: { tenantId: t.id, slug: `j${n}-${tag}`, title: `Course ${n}` } });
    const levels = [];
    for (const idx of [1, 2]) {
      const l = await prisma.level.create({ data: { tenantId: t.id, journeyId: j.id, idx, code: `C${n}L${idx}-${tag}`, title: `Level ${idx}` } });
      const mats = [];
      for (let d = 1; d <= 14; d++) {
        const c = await prisma.content.create({ data: { levelId: l.id, kind: 'md', position: d, title: `L${idx} Day ${d}`, payload: '{}' } });
        mats.push(await prisma.dayMaterial.create({ data: { tenantId: t.id, contentId: c.id, title: `L${idx} D${d} slides`, url: `https://example.com/${idx}/${d}`, kind: 'slides', createdById: 'staff' } }));
      }
      levels.push({ l, mats });
    }
    return { j, levels };
  };
  const [a, b] = [await course(1), await course(2)];
  l1 = a.levels[0].l; openMat = a.levels[0].mats[0].id; lockedMat = a.levels[1].mats[0].id;
  // Every weekday is a class day, so the k-th day from the start is course day k on any date the test runs.
  const calendar = { ...defaultCalendar(ago(21)), classDays: [1, 2, 3, 4, 5, 6, 7], halfDay: null };
  const planned = await prisma.cohort.create({ data: { tenantId: t.id, name: 'Planned', slug: `p-${tag}`, schedule: JSON.stringify({ calendar }) } });
  const free = await prisma.cohort.create({ data: { tenantId: t.id, name: 'Free', slug: `f-${tag}` } });
  const start = new Date(Date.now() - 30 * DAY);
  const A = await learner(t.id, 'ana', a.j.id, planned.id, start);
  const L = await learner(t.id, 'late', a.j.id, planned.id, new Date(Date.now() - 5 * DAY));
  const P = await learner(t.id, 'plain', a.j.id, free.id, start);
  const O = await learner(t.id, 'other', b.j.id, planned.id, start);
  [ana, late, plain, other] = [A.ctx, L.ctx, P.ctx, O.ctx];
  for (const x of [A, P]) await prisma.progress.create({ data: { tenantId: t.id, enrollmentId: x.enrollmentId, userId: x.ctx.userId, levelId: l1.id, state: 'available' } });
  await prisma.dayProgress.create({ data: { tenantId: t.id, enrollmentId: A.enrollmentId, levelId: l1.id, userId: A.ctx.userId, day: 1, state: 'done', completedAt: new Date(Date.now() - 21 * DAY) } });
  await prisma.dayProgress.create({ data: { tenantId: t.id, enrollmentId: P.enrollmentId, levelId: l1.id, userId: P.ctx.userId, day: 2, state: 'done', completedAt: new Date(Date.now() - 10 * DAY) } });
  await prisma.sessionAttendance.create({ data: { tenantId: t.id, cohortId: planned.id, userId: A.ctx.userId, date: ago(21), block: 'session', status: 'present', source: 'learner', markedById: A.ctx.userId } });
});

const cohortView = async (c: Ctx, date: string | null, view: 'week' | 'month' = 'week') => { const s = await learnerSchedule(c, l1, { view, date }); if (s?.kind !== 'cohort') throw new Error('expected the cohort schedule'); return s; };

describe('schedule history', () => {
  it('AC-1: an earlier week brings back what was taught, attendance and materials', async () => {
    const s = await cohortView(ana, ago(21));
    expect(s.isPast).toBe(true);
    expect(s.days.find(d => d.iso === ago(21))).toMatchObject({ state: 'done', course: { title: 'L1 Day 1' }, materials: [{ title: 'L1 D1 slides' }], blocks: [{ mark: { status: 'present' } }, { mark: null }] });
  });
  it('AC-4: month and week agree on every date', async () => {
    const [m, w] = [await cohortView(ana, ago(14), 'month'), await cohortView(ana, ago(14))];
    for (const d of w.days.filter(x => m.days.some(y => y.iso === x.iso))) expect(m.days.find(x => x.iso === d.iso)).toEqual(d);
    expect(m.days.length % 7).toBe(0);
  });
  it('AC-5/AC-6: all missed days, but none from before the learner joined', async () => {
    expect((await cohortView(ana, null)).missed.length).toBe(20); // 21 past class days, one done
    expect((await cohortView(late, null)).missed.map(m => m.iso)[0]).toBe(ago(5));
    expect((await cohortView(late, ago(21))).days.find(d => d.iso === ago(21))!.state).toBe('before');
  });
  it('AC-7: with a class calendar a material of a locked level opens; other courses and cohorts without one stay closed', async () => {
    expect((await cohortView(ana, isoOf(Date.now() + 5 * DAY))).days.some(d => d.state === 'upcoming' && d.materials.length > 0)).toBe(true);
    expect(await openMaterial(ana, lockedMat)).toBe('https://example.com/2/1');
    await refused(openMaterial(other, lockedMat));
    expect(await openMaterial(plain, openMat)).toBe('https://example.com/1/1');
    await refused(openMaterial(plain, lockedMat));
  });
  it('AC-9: a date outside the course opens today', async () => {
    expect(await cohortView(ana, '2001-01-01')).toMatchObject({ date: today, isCurrent: true });
  });
  it('AC-10: attendance and progress are the signed-in learner’s own', async () => {
    const s = await cohortView(late, ago(21));
    expect(s.days.flatMap(d => d.blocks).every(b => b.mark === null)).toBe(true);
    expect(s.days.every(d => d.state !== 'done')).toBe(true);
  });
  it('AC-11: without a calendar, finished days show on the date they were finished, with materials', async () => {
    const s = await learnerSchedule(plain, l1, { view: 'week', date: ago(10) });
    if (s?.kind !== 'plan') throw new Error('expected the plan schedule');
    expect(s.days.find(d => d.iso === ago(10))!.items).toMatchObject([{ kind: 'study', done: true, title: 'L1 Day 2', mats: [{ title: 'L1 D2 slides' }] }]);
  });
});

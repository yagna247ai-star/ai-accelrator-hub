/**
 * Open hackathons with the database (docs/HACKATHON_OPEN_SEASON_SPEC.md). Needs TEST_DATABASE_URL (run with `npm test`).
 * Builds its own institution, cohorts and people.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { AppError } from '@/lib/server/errors';
import { saveSeason, publishSeason, learnerSeason } from '@/lib/domain/hackathonSeason';
import { learnerPath, savePath } from '@/lib/domain/seasonPath';
import { activityKey } from '@/lib/domain/seasonPathCore';

const tag = `o${Date.now().toString(36)}`;
const NOW = new Date('2027-01-12T06:00:00Z'); // inside week 2 of a season starting 2027-01-03
let staff: Ctx, inCohort: Ctx, noCourse: Ctx, otherTenant: Ctx;
let openId: string, closedId: string, cohortId: string;

async function person(tenantId: string, slug: string, name: string, roleCode: string, cohort: string | null, perms: Ctx['perms']): Promise<Ctx> {
  const role = await prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
  const u = await prisma.user.create({ data: { email: `${name}.${tag}@test.in`, name } });
  await prisma.membership.create({ data: { tenantId, userId: u.id, roleId: role.id, cohortId: cohort, status: 'active' } });
  return { userId: u.id, email: u.email, name, tenantId, tenantSlug: slug, tenantName: slug, role: roleCode as Ctx['role'], cohortId: cohort, superAdmin: false, perms };
}
const schedule = (audience?: 'everyone') => ({ startDate: '2027-01-03', ...(audience ? { audience } : {}), tasks: [1, 2, 3, 4, 5, 6].map(w => ({ week: w, title: `Task ${w}`, levelCode: 'NONE' })) });
const PATH = {
  template: `open-${tag}`, name: 'Open Season',
  levels: [0, 1, 2].map(week => ({
    week, title: `Level ${week}`,
    activities: [
      { key: 'intro', title: 'Intro', kind: 'cards', points: 20, stages: [{ name: 'Learn', cards: [{ title: 'A', body: 'B' }] }] },
      ...(week > 0 ? [{ key: 'build-task', title: 'Build', kind: 'task', points: 0 }] : []),
    ],
  })),
};
const notes = (userId: string) => prisma.notification.count({ where: { userId, template: 'hackathon.open_invite' } });

beforeAll(async () => {
  const t = await prisma.tenant.create({ data: { slug: `t-${tag}`, name: 'Open Institute' } });
  const t2 = await prisma.tenant.create({ data: { slug: `t2-${tag}`, name: 'Other Institute' } });
  cohortId = (await prisma.cohort.create({ data: { tenantId: t.id, name: 'No-course batch', slug: `c-${tag}` } })).id; // no course on purpose
  staff = await person(t.id, t.slug, 'staff', 'tenant_admin', null, ['cohort:manage', 'cohort:read', 'learn:self']);
  inCohort = await person(t.id, t.slug, 'asha', 'learner', cohortId, ['learn:self']);
  noCourse = await person(t.id, t.slug, 'ravi', 'learner', null, ['learn:self']);
  otherTenant = await person(t2.id, t2.slug, 'zed', 'learner', null, ['learn:self']);
  const mk = async (s: string) => (await prisma.hackathon.create({ data: { tenantId: t.id, cohortId, slug: `${s}-${tag}`, title: `Hack ${s}`, status: 'open' } })).id;
  openId = await mk('open'); closedId = await mk('closed');
  await saveSeason(staff, openId, schedule('everyone'));
  await savePath(staff, openId, { path: PATH });
  await saveSeason(staff, closedId, schedule());
  await savePath(staff, closedId, { path: PATH });
});

describe('AC-3, AC-4: publishing an open season', () => {
  it('AC-3: a cohort season with no course is still refused', async () => {
    await expect(publishSeason(staff, closedId)).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.status === 400 && JSON.stringify((e as AppError & { details?: unknown }).details ?? e.message).includes('course'));
  });
  it('AC-3, AC-4: an everyone season publishes without a course and says hello once to every active member', async () => {
    const r = await publishSeason(staff, openId);
    expect(r.publishedAt).toBeTruthy();
    for (const p of [inCohort, noCourse, staff]) expect(await notes(p.userId), p.name).toBe(1);
    expect(await notes(otherTenant.userId)).toBe(0);
    const n = await prisma.notification.findFirstOrThrow({ where: { userId: noCourse.userId, template: 'hackathon.open_invite' } });
    expect(n.payload).toContain('Hello');
    expect(n.payload).toContain(`/hackathons/open-${tag}`);
    await publishSeason(staff, openId);
    expect(await notes(noCourse.userId)).toBe(1);
  });
});

describe('AC-2, AC-5: learners outside the cohort', () => {
  it('AC-2: a learner with no cohort and no course sees the open season; another institution does not', async () => {
    expect(await learnerSeason(noCourse, openId, NOW)).not.toBeNull();
    expect(await learnerPath(noCourse, openId, NOW)).not.toBeNull();
    expect(await learnerSeason(otherTenant, openId, NOW)).toBeNull();
  });
  it('AC-5: the weekly task is to_do until the Level\'s other activities are done, then done, and links to the Level page', async () => {
    const before = (await learnerPath(noCourse, openId, NOW))!.levels.find(l => l.week === 1)!.activities.find(a => a.kind === 'task')!;
    expect(before.taskStatus).toBe('to_do');
    expect(before.done).toBe(false);
    expect(before.href).toBe(`/hackathons/open-${tag}?level=1`);
    const season = await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: openId } });
    await prisma.seasonActivityProgress.create({ data: { tenantId: season.tenantId, seasonId: season.id, userId: noCourse.userId, activityKey: activityKey(1, 'intro'), seen: '[0]', completedAt: NOW } });
    const after = (await learnerPath(noCourse, openId, NOW))!.levels.find(l => l.week === 1)!.activities.find(a => a.kind === 'task')!;
    expect(after.taskStatus).toBe('done');
    expect(after.done).toBe(true);
    const s = await learnerSeason(noCourse, openId, NOW);
    expect(s!.open).toBe(true);
    expect(s!.weeks.find(w => w.week === 1)!.task!.status).toBe('done');
  });
});

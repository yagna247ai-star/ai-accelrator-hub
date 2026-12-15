/**
 * Hackathon Season with the database (docs/specs/HACKATHON_MODULES_SPEC.md). Needs TEST_DATABASE_URL (run with `npm test`).
 * Builds its own institution, course, cohort and people, so it does not depend on the seed's learners.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { AppError } from '@/lib/server/errors';
import { saveSeason, publishSeason, seasonEditor, learnerSeason, cohortSeasonEvents } from '@/lib/domain/hackathonSeason';

const expectErr = async (p: Promise<unknown>, status: number) => { await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.status === status); };
const tag = `s${Date.now().toString(36)}`;
let staff: Ctx, learner: Ctx, outsider: Ctx, otherTenantStaff: Ctx;
let hackId: string, noCohortHackId: string, levelId: string, enrollmentId: string, activity5: string;

async function person(tenantId: string, slug: string, name: string, roleCode: string, cohortId: string | null, perms: Ctx['perms']): Promise<Ctx> {
  const role = await prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
  const u = await prisma.user.create({ data: { email: `${name}.${tag}@test.in`, name } });
  await prisma.membership.create({ data: { tenantId, userId: u.id, roleId: role.id, cohortId, status: 'active' } });
  return { userId: u.id, email: u.email, name, tenantId, tenantSlug: slug, tenantName: slug, role: roleCode as Ctx['role'], cohortId, superAdmin: false, perms };
}
const task = (week: number, levelCode = `L1-${tag}`) => ({ week, title: `Task ${week}`, levelCode });
const season = (over: Record<string, unknown> = {}) => ({ startDate: '2027-01-03', tasks: [1, 2, 3, 4, 5, 6].map(w => task(w)), ...over });

beforeAll(async () => {
  const t = await prisma.tenant.create({ data: { slug: `t-${tag}`, name: 'Season Institute' } });
  const t2 = await prisma.tenant.create({ data: { slug: `t2-${tag}`, name: 'Other Institute' } });
  const j = await prisma.journey.create({ data: { tenantId: t.id, slug: `j-${tag}`, title: 'Season course' } });
  const lv = await prisma.level.create({ data: { tenantId: t.id, journeyId: j.id, idx: 1, code: `L1-${tag}`, title: 'Level one' } });
  await prisma.level.create({ data: { tenantId: t.id, journeyId: j.id, idx: 2, code: `L2-${tag}`, title: 'Draft level', isPublished: false } });
  levelId = lv.id;
  for (const idx of [1, 2, 3, 4, 5, 6]) {
    const a = await prisma.activity.create({ data: { tenantId: t.id, levelId: lv.id, idx, code: `A${idx}`, title: `Activity ${idx}`, config: '{}' } });
    if (idx === 5) activity5 = a.id;
  }
  const cohort = await prisma.cohort.create({ data: { tenantId: t.id, name: 'Batch S', slug: `c-${tag}`, journeyId: j.id } });
  const other = await prisma.cohort.create({ data: { tenantId: t.id, name: 'Batch T', slug: `c2-${tag}`, journeyId: j.id } });
  staff = await person(t.id, t.slug, 'staff', 'tenant_admin', null, ['cohort:manage', 'learn:self']);
  learner = await person(t.id, t.slug, 'learner', 'learner', cohort.id, ['learn:self']);
  outsider = await person(t.id, t.slug, 'outsider', 'learner', other.id, ['learn:self']);
  otherTenantStaff = await person(t2.id, t2.slug, 'otherstaff', 'tenant_admin', null, ['cohort:manage', 'learn:self']);
  const e = await prisma.enrollment.create({ data: { tenantId: t.id, userId: learner.userId, journeyId: j.id, cohortId: cohort.id } });
  enrollmentId = e.id;
  hackId = (await prisma.hackathon.create({ data: { tenantId: t.id, cohortId: cohort.id, slug: `season-${tag}`, title: 'AI Season' } })).id;
  noCohortHackId = (await prisma.hackathon.create({ data: { tenantId: t.id, slug: `open-${tag}`, title: 'Open weekend' } })).id;
});

describe('Hackathon Season with the database', () => {
  it('only staff of the same institution may save; a season needs a cohort; bad input is a 400', async () => {
    await expectErr(saveSeason(learner, hackId, season()), 403);
    await expectErr(saveSeason(otherTenantStaff, hackId, season()), 404);
    await expectErr(saveSeason(staff, noCohortHackId, season()), 400);
    await expectErr(saveSeason(staff, hackId, season({ startDate: '2027-01-04' })), 400);
  });

  it('AC-10: a saved draft is invisible to learners and to this week; staff can preview it', async () => {
    await saveSeason(staff, hackId, season({ tasks: [task(1)] }));
    expect(await learnerSeason(learner, hackId)).toBeNull();
    expect((await learnerSeason(staff, hackId))?.draft).toBe(true);
    expect((await cohortSeasonEvents(learner.tenantId, learner.cohortId)).sessions).toEqual([]);
  });

  it('AC-13: publishing is refused while a week has no task, or a task uses a draft level', async () => {
    await expectErr(publishSeason(staff, hackId), 400);
    expect((await seasonEditor(staff, hackId)).problems).toContain('Week 2 has no build task.');
    await saveSeason(staff, hackId, season({ tasks: [1, 2, 3, 4, 5].map(w => task(w)).concat(task(6, `L2-${tag}`)) }));
    expect((await seasonEditor(staff, hackId)).problems).toContain(`Week 6: level L2-${tag} is still a draft; publish it before using it.`);
    await expectErr(publishSeason(staff, hackId), 400);
  });

  it('spec §3.4: every save is audited with before and after', async () => {
    const logs = await prisma.auditLog.findMany({ where: { tenantId: staff.tenantId, resourceType: 'HackathonSeason' }, orderBy: { createdAt: 'asc' } });
    expect(logs.map(l => l.action)).toEqual(['hackathon.season_created', 'hackathon.season_updated']);
    expect(logs[1].before).toBeTruthy();
    expect(logs[1].after).toBeTruthy();
  });

  it('AC-10: after publishing, only the season cohort sees it; another cohort and another institution do not', async () => {
    await saveSeason(staff, hackId, season());
    const { publishedAt } = await publishSeason(staff, hackId);
    expect(publishedAt).toBeInstanceOf(Date);
    const view = await learnerSeason(learner, hackId, new Date('2027-01-05T10:00:00Z'));
    expect(view?.draft).toBe(false);
    expect(view?.weeks).toHaveLength(7);
    expect(view?.current).toBe(1);
    expect(await learnerSeason(outsider, hackId)).toBeNull();
    expect(await learnerSeason(otherTenantStaff, hackId)).toBeNull();
  });

  it('AC-3: the cohort\'s This week events include the live classes, deadlines and Demo Day; other cohorts get none', async () => {
    const ev = await cohortSeasonEvents(learner.tenantId, learner.cohortId);
    expect(ev.sessions.filter(s => s.kind === 'live_class')).toHaveLength(6);
    expect(ev.sessions.some(s => s.kind === 'demo_day')).toBe(true);
    expect(ev.deadlines).toHaveLength(6);
    expect((await cohortSeasonEvents(outsider.tenantId, outsider.cohortId)).sessions).toEqual([]);
  });

  it('AC-5, AC-6: task status follows the learner\'s existing progress and latest submission', async () => {
    const at = new Date('2027-01-05T10:00:00Z');
    expect((await learnerSeason(learner, hackId, at))!.weeks[1].task!.status).toBe('level_locked');
    const p = await prisma.progress.create({ data: { tenantId: learner.tenantId, enrollmentId, levelId, userId: learner.userId, state: 'available' } });
    expect((await learnerSeason(learner, hackId, at))!.weeks[1].task!.status).toBe('to_do');
    await prisma.activityProgress.create({ data: { progressId: p.id, activityId: activity5, userId: learner.userId, enrollmentId, state: 'completed' } });
    const sub = await prisma.submission.create({ data: { tenantId: learner.tenantId, userId: learner.userId, progressId: p.id, type: 'link', url: 'https://github.com/x/y', state: 'pending' } });
    expect((await learnerSeason(learner, hackId, at))!.weeks[1].task!.status).toBe('in_review');
    await prisma.submission.update({ where: { id: sub.id }, data: { state: 'needs_changes' } });
    expect((await learnerSeason(learner, hackId, at))!.weeks[1].task!.status).toBe('needs_changes');
    await prisma.submission.create({ data: { tenantId: learner.tenantId, userId: learner.userId, progressId: p.id, type: 'link', url: 'https://github.com/x/z', state: 'approved', submittedAt: new Date(Date.now() + 1000) } });
    expect((await learnerSeason(learner, hackId, at))!.weeks[1].task!.status).toBe('approved');
  });

  it('AC-15: a weekend hackathon without a season row is unchanged (no season view, no events)', async () => {
    expect(await learnerSeason(staff, noCohortHackId)).toBeNull();
    expect(await prisma.hackathonSeason.count({ where: { hackathonId: noCohortHackId } })).toBe(0);
  });
});

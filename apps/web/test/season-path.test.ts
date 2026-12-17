/**
 * Season path with the database (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md). Needs TEST_DATABASE_URL (run with `npm test`).
 * Builds its own institution, course, cohorts and people, so it does not depend on the seed.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { AppError } from '@/lib/server/errors';
import { saveSeason, learnerSeason } from '@/lib/domain/hackathonSeason';
import { learnerPath, activityView, readCard, resetActivity, levelNotes, pathEditor, savePath, readPath } from '@/lib/domain/seasonPath';

const expectErr = async (p: Promise<unknown>, status: number) => { await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.status === status); };
const tag = `p${Date.now().toString(36)}`;
// 2027-01-03 is a Sunday. Week 1 opens 3 Jan 7:00 PM IST; week 2 opens 10 Jan. "now" sits inside week 1.
const NOW = new Date('2027-01-05T06:00:00Z');
let staff: Ctx, reader: Ctx, learner: Ctx, outsider: Ctx, otherTenant: Ctx;
let hackId: string, plainHackId: string, laterHackId: string, tplHackId: string, levelId: string, enrollmentId: string, activity5: string;

async function person(tenantId: string, slug: string, name: string, roleCode: string, cohortId: string | null, perms: Ctx['perms']): Promise<Ctx> {
  const role = await prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
  const u = await prisma.user.create({ data: { email: `${name}.${tag}@test.in`, name } });
  await prisma.membership.create({ data: { tenantId, userId: u.id, roleId: role.id, cohortId, status: 'active' } });
  return { userId: u.id, email: u.email, name, tenantId, tenantSlug: slug, tenantName: slug, role: roleCode as Ctx['role'], cohortId, superAdmin: false, perms };
}
const schedule = (startDate = '2027-01-03') => ({ startDate, tasks: [1, 2, 3, 4, 5, 6].map(w => ({ week: w, title: `Task ${w}`, levelCode: `L1-${tag}` })) });
const cards = (n: number) => [{ name: 'Learn', cards: Array.from({ length: n }, (_, i) => ({ title: `Card ${i + 1}`, body: `Text ${i + 1}` })) }];
const PATH = {
  template: `test-path-${tag}`, name: 'Test Season',
  levels: [1, 2].map(week => ({
    week, title: `Level ${week} title`, words: [{ term: 'Row', meaning: 'one record' }], getReady: [{ item: 'Laptop' }], agenda: [{ title: 'Intro', minutes: 30 }],
    activities: [
      { key: 'intro', title: 'Intro', kind: 'cards', points: 20, youGet: 'the basics', youLeaveWith: ['Basics'], stages: cards(3) },
      { key: 'build-task', title: 'Build', kind: 'task', points: 0 },
    ],
  })),
};

beforeAll(async () => {
  const t = await prisma.tenant.create({ data: { slug: `t-${tag}`, name: 'Path Institute' } });
  const t2 = await prisma.tenant.create({ data: { slug: `t2-${tag}`, name: 'Other Institute' } });
  const j = await prisma.journey.create({ data: { tenantId: t.id, slug: `j-${tag}`, title: 'Path course' } });
  const lv = await prisma.level.create({ data: { tenantId: t.id, journeyId: j.id, idx: 1, code: `L1-${tag}`, title: 'Level one' } });
  levelId = lv.id;
  for (const idx of [1, 2, 3, 4, 5, 6]) {
    const a = await prisma.activity.create({ data: { tenantId: t.id, levelId: lv.id, idx, code: `A${idx}`, title: `Activity ${idx}`, config: '{}' } });
    if (idx === 5) activity5 = a.id;
  }
  const cohort = await prisma.cohort.create({ data: { tenantId: t.id, name: 'Batch P', slug: `c-${tag}`, journeyId: j.id, inviteCode: `JOIN-${tag}`.toUpperCase() } });
  const other = await prisma.cohort.create({ data: { tenantId: t.id, name: 'Batch Q', slug: `c2-${tag}`, journeyId: j.id } });
  staff = await person(t.id, t.slug, 'staff', 'tenant_admin', null, ['cohort:manage', 'cohort:read', 'learn:self']);
  reader = await person(t.id, t.slug, 'mentor', 'mentor', cohort.id, ['cohort:read']);
  learner = await person(t.id, t.slug, 'learner', 'learner', cohort.id, ['learn:self']);
  outsider = await person(t.id, t.slug, 'outsider', 'learner', other.id, ['learn:self']);
  otherTenant = await person(t2.id, t2.slug, 'otherlearner', 'learner', null, ['learn:self']);
  enrollmentId = (await prisma.enrollment.create({ data: { tenantId: t.id, userId: learner.userId, journeyId: j.id, cohortId: cohort.id } })).id;
  const mk = async (slug: string) => (await prisma.hackathon.create({ data: { tenantId: t.id, cohortId: cohort.id, slug: `${slug}-${tag}`, title: `Season ${slug}` } })).id;
  hackId = await mk('main'); plainHackId = await mk('plain'); laterHackId = await mk('later'); tplHackId = await mk('tpl');
  await saveSeason(staff, hackId, schedule());
  await saveSeason(staff, plainHackId, schedule());
  await saveSeason(staff, laterHackId, schedule('2027-03-07'));
  await prisma.hackathonSeason.updateMany({ where: { hackathonId: { in: [hackId, plainHackId, laterHackId] } }, data: { publishedAt: new Date('2026-12-20') } });
});

describe('staff: templates and path editing', () => {
  it('AC-10: a learner and a cohort:read mentor cannot change the path', async () => {
    await expectErr(savePath(learner, hackId, { path: PATH }), 403);
    await expectErr(savePath(reader, hackId, { template: 'sln-da-path-v1' }), 403);
    await expectErr(pathEditor(reader, hackId), 403);
  });
  it('AC-10: staff apply the SLN template to a hackathon with no season: path and weekly tasks are filled', async () => {
    const r = await savePath(staff, tplHackId, { template: 'sln-da-path-v1' }, NOW);
    expect(r).toMatchObject({ levels: 6, template: 'sln-da-path-v1' });
    const row = await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: tplHackId } });
    expect(readPath(row.configJson)?.levels).toHaveLength(6);
    expect(JSON.parse(row.configJson).tasks).toHaveLength(6);
    expect(row.publishedAt).toBeNull();
    await expectErr(savePath(staff, tplHackId, { template: 'nope' }), 400);
  });
  it('AC-8: a path with problems is refused with every problem listed, and nothing is saved', async () => {
    const bad = { ...PATH, levels: [{ ...PATH.levels[0], title: '' }, { ...PATH.levels[1], week: 9 }] };
    await expect(savePath(staff, hackId, { path: bad })).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.status === 400 && Object.keys(e.details ?? {}).length >= 2);
    expect(readPath((await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: hackId } })).configJson)).toBeNull();
  });
  it('staff save a path; saving the schedule afterwards keeps it', async () => {
    await savePath(staff, hackId, { path: PATH });
    await savePath(staff, laterHackId, { path: PATH });
    await saveSeason(staff, hackId, schedule());
    const row = await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: hackId } });
    expect(readPath(row.configJson)?.name).toBe('Test Season');
    expect(row.publishedAt).not.toBeNull();
  });
  it('the editor shows how to invite participants: cohort, join code and links', async () => {
    const e = await pathEditor(staff, hackId);
    expect(e.invite).toMatchObject({ cohort: 'Batch P', code: `JOIN-${tag}`.toUpperCase() });
    expect(e.invite?.joinLink).toContain(`/register?code=${`JOIN-${tag}`.toUpperCase()}`);
    expect(e.invite?.seasonLink).toContain(`/hackathons/main-${tag}`);
    expect(e.learners).toBe(1);
  });
});

describe('learner: Levels, cards and points', () => {
  it('AC-2: a season without a path keeps the week list', async () => {
    expect(await learnerPath(learner, plainHackId, NOW)).toBeNull();
    expect(await learnerSeason(learner, plainHackId, NOW)).not.toBeNull();
  });
  it('AC-1: the learner sees Levels with dates and locks, words, activities and get-ready', async () => {
    const p = (await learnerPath(learner, hackId, NOW))!;
    expect(p.levels.map(l => [l.week, l.state])).toEqual([[1, 'open'], [2, 'locked']]);
    expect(p.levels[0].date).toBe('Sun 3 Jan');
    expect(p.levels[0].words[0].term).toBe('Row');
    expect(p.levels[0].activities.map(a => [a.key, a.kind, a.done])).toEqual([['intro', 'cards', false], ['build-task', 'task', false]]);
    expect(p.levels[0].activities[0].href).toBe(`/hackathons/main-${tag}/levels/1/activities/intro`);
    expect(p.levels[0].activities[1].href).toBe(`/levels/L1-${tag}/activities/5`);
    expect(p.current).toBe(1);
  });
  it('AC-3, AC-4: each card is stored, the activity completes on the last card, and points are given once', async () => {
    expect(await readCard(learner, hackId, { level: 1, key: 'intro', card: 0 }, NOW)).toEqual({ seen: [0], complete: false, awarded: 0 });
    await readCard(learner, hackId, { level: 1, key: 'intro', card: 2 }, NOW);
    const last = await readCard(learner, hackId, { level: 1, key: 'intro', card: 1 }, NOW);
    expect(last).toEqual({ seen: [0, 1, 2], complete: true, awarded: 20 });
    expect((await readCard(learner, hackId, { level: 1, key: 'intro', card: 1 }, NOW)).awarded).toBe(0);
    const xp = await prisma.xpLedger.findMany({ where: { userId: learner.userId, source: 'season_activity' } });
    expect(xp.map(x => x.amount)).toEqual([20]);
    const v = await activityView(learner, hackId, 1, 'intro', NOW);
    expect(v).toMatchObject({ completed: true, xp: 20, seen: [0, 1, 2] });
    await expectErr(readCard(learner, hackId, { level: 1, key: 'intro', card: 3 }, NOW), 400);
    await expectErr(readCard(learner, hackId, { level: 1, key: 'build-task', card: 0 }, NOW), 400);
  });
  it('AC-4: a reset clears the cards but keeps the points; finishing again gives nothing more', async () => {
    await resetActivity(learner, hackId, { level: 1, key: 'intro' }, NOW);
    const v = await activityView(learner, hackId, 1, 'intro', NOW);
    expect(v).toMatchObject({ completed: false, seen: [], xp: 20, start: 0 });
    for (const card of [0, 1, 2]) await readCard(learner, hackId, { level: 1, key: 'intro', card }, NOW);
    expect(await prisma.xpLedger.count({ where: { userId: learner.userId, source: 'season_activity' } })).toBe(1);
    expect((await learnerPath(learner, hackId, NOW))!.levels[0].done).toBe(1);
  });
  it('AC-5: a card in a Level that has not opened is refused and nothing is stored; staff may preview without points', async () => {
    await expectErr(readCard(learner, hackId, { level: 2, key: 'intro', card: 0 }, NOW), 403);
    await expectErr(activityView(learner, hackId, 2, 'intro', NOW), 403);
    expect(await prisma.seasonActivityProgress.count({ where: { userId: learner.userId, activityKey: '2-intro' } })).toBe(0);
    for (const card of [0, 1, 2]) await readCard(staff, hackId, { level: 2, key: 'intro', card }, NOW);
    expect(await prisma.xpLedger.count({ where: { userId: staff.userId } })).toBe(0);
  });
  it('AC-6: the task activity is done when its submission is approved, with no extra points', async () => {
    const p = await prisma.progress.create({ data: { tenantId: learner.tenantId, enrollmentId, levelId, userId: learner.userId, state: 'available' } });
    await prisma.activityProgress.create({ data: { progressId: p.id, activityId: activity5, userId: learner.userId, enrollmentId, state: 'completed' } });
    await prisma.submission.create({ data: { tenantId: learner.tenantId, userId: learner.userId, progressId: p.id, type: 'link', url: 'https://github.com/x/y', state: 'approved' } });
    const task = (await learnerPath(learner, hackId, NOW))!.levels[0].activities[1];
    expect(task).toMatchObject({ done: true, taskStatus: 'approved', points: 0 });
    expect(await prisma.xpLedger.count({ where: { userId: learner.userId, source: 'season_activity' } })).toBe(1);
  });
  it('AC-11: another cohort or institution cannot read cards, reset or see the path', async () => {
    await expectErr(readCard(outsider, hackId, { level: 1, key: 'intro', card: 0 }, NOW), 404);
    await expectErr(resetActivity(outsider, hackId, { level: 1, key: 'intro' }, NOW), 404);
    await expectErr(readCard(otherTenant, hackId, { level: 1, key: 'intro', card: 0 }, NOW), 404);
    expect(await learnerPath(outsider, hackId, NOW)).toBeNull();
  });
  it('AC-11: a draft season is staff-only', async () => {
    await savePath(staff, tplHackId, { template: 'blank-path-v1' }, NOW);
    expect(await learnerPath(learner, tplHackId, NOW)).toBeNull();
    expect(await learnerPath(staff, tplHackId, NOW)).not.toBeNull();
  });
  it('AC-12: two seasons of the same template show in the batch switcher, newest first, current marked', async () => {
    const p = (await learnerPath(learner, hackId, NOW))!;
    expect(p.batches.map(b => [b.slug, b.current])).toEqual([[`later-${tag}`, false], [`main-${tag}`, true]]);
    expect(p.batches[1].label).toBe('Batch P · 3 Jan 2027');
  });
  it('AC-13: Level notes list the activities and cards; a locked Level\'s notes are refused', async () => {
    const n = await levelNotes(learner, hackId, 1, NOW);
    expect(n.level.activities[0].stages[0].cards).toHaveLength(3);
    expect(n.level.activities[0].youLeaveWith).toEqual(['Basics']);
    await expectErr(levelNotes(learner, hackId, 2, NOW), 403);
  });
  it('AC-10: once a learner has progress, a template can no longer replace the path', async () => {
    await expectErr(savePath(staff, hackId, { template: 'sln-da-path-v1' }), 409);
  });
});

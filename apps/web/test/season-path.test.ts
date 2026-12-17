/**
 * Season path with the database (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md). Needs TEST_DATABASE_URL (run with `npm test`).
 * Builds its own institution, course, cohorts and people, so it does not depend on the seed.
 */
import { describe, it, expect, beforeAll, vi, afterEach } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { AppError } from '@/lib/server/errors';
import { saveSeason, learnerSeason } from '@/lib/domain/hackathonSeason';
import { learnerPath, activityView, readCard, resetActivity, levelNotes, pathEditor, savePath, readPath, saveAsTemplate, listTemplates, updateTemplate, deleteTemplate, saveValues, generateStep, submitProof } from '@/lib/domain/seasonPath';
import { langchainProvider } from '@/lib/ai/providers/langchain';
import { toTemplateFile, EXAMPLE_VALUES } from '@/lib/domain/seasonPathCore';
import { nicheExample } from '@/lib/domain/nicheExamples';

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

describe('your own templates', () => {
  let ownId: string, ownCode: string;
  it('AC-17: staff save a season as a template; without a name it is refused; a learner is refused', async () => {
    await expectErr(saveAsTemplate(staff, hackId, { name: '' }), 400);
    await expectErr(saveAsTemplate(learner, hackId, { name: 'Mine' }), 403);
    const t = await saveAsTemplate(staff, hackId, { name: 'Test Season v2', description: 'From the main batch' });
    expect(t.code).toMatch(/^custom-test-season-v2-[0-9a-f]{6}$/);
    ownId = t.id; ownCode = t.code;
    const row = await prisma.seasonPathTemplate.findUniqueOrThrow({ where: { id: t.id } });
    expect(JSON.parse(row.tasksJson)).toHaveLength(6);
    expect(JSON.parse(row.pathJson).template).toBe(t.code);
  });
  it('AC-18: the list has built-in templates first, then only this institution\'s', async () => {
    const list = await listTemplates(staff);
    expect(list.slice(0, 2).map(t => t.own)).toEqual([false, false]);
    expect(list.filter(t => t.own).map(t => t.code)).toEqual([ownCode]);
    const otherStaff = { ...otherTenant, userId: otherTenant.userId, perms: ['cohort:manage'] as Ctx['perms'] };
    expect((await listTemplates(otherStaff)).some(t => t.own)).toBe(false);
    await expectErr(updateTemplate(otherStaff, ownId, { name: 'Taken' }), 404);
    await expectErr(listTemplates(reader), 403);
  });
  it('AC-18: an institution template applies like a built-in one', async () => {
    await savePath(staff, tplHackId, { template: ownCode }, NOW);
    const row = await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: tplHackId } });
    expect(readPath(row.configJson)?.name).toBe('Test Season');
  });
  it('AC-16: an exported file imports; a broken one is refused and nothing changes', async () => {
    const file = JSON.stringify(toTemplateFile({ name: 'Imported', description: '', path: { ...readPath((await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: hackId } })).configJson)!, name: 'Imported Season' }, tasks: [] }));
    await savePath(staff, tplHackId, { import: file }, NOW);
    expect(readPath((await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: tplHackId } })).configJson)?.name).toBe('Imported Season');
    await expectErr(savePath(staff, tplHackId, { import: '{"format":"other"}' }, NOW), 400);
    expect(readPath((await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: tplHackId } })).configJson)?.name).toBe('Imported Season');
    await expectErr(savePath(staff, hackId, { import: file }, NOW), 409); // learners already started here
  });
  it('AC-18: rename and delete; seasons made from it keep their path', async () => {
    await updateTemplate(staff, ownId, { name: 'Renamed', description: '' });
    expect((await listTemplates(staff)).find(t => t.code === ownCode)?.name).toBe('Renamed');
    await deleteTemplate(staff, ownId);
    expect((await listTemplates(staff)).some(t => t.own)).toBe(false);
    expect(readPath((await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: hackId } })).configJson)).not.toBeNull();
    await expectErr(savePath(staff, tplHackId, { template: ownCode }, NOW), 400);
  });
});


// ── docs/HACKATHON_SEASON_PROJECT_SPEC.md: step activities with the database ─────────────────────────────────
describe('one real project: steps, values, AI and proof', () => {
  let projHackId: string;
  const STEP_PATH = {
    template: `steps-${tag}`, name: 'Project Season',
    levels: [
      { week: 0, title: 'Find your niche', activities: [{ key: 'niche', title: 'Niche', kind: 'steps', points: 30, flow: [
        { name: 'Answer', steps: [
          { kind: 'read', title: 'Read me' },
          { kind: 'ask', title: 'About you', fields: [{ key: 'city', label: 'City' }, { key: 'industry', label: 'Industry' }] },
        ] },
        { name: 'Niche', steps: [
          { kind: 'generate', title: 'Niche for {{city}}', instruction: 'Suggest a niche', outputs: [{ key: 'niche', label: 'Niche' }, { key: 'client', label: 'Client' }] },
          { kind: 'check', title: 'Ready', items: ['a', 'b'] },
          { kind: 'proof', title: 'Repo', checklist: ['A repo for {{client}}'], proofKind: 'link', hosts: ['github.com'] },
        ] },
      ] }] },
      { week: 1, title: 'Level one', activities: [
        { key: 'answers', title: 'Answers', kind: 'steps', points: 20, flow: [{ name: 'Go', steps: [{ kind: 'prompt', title: 'P', prompt: 'Data for {{niche}}' }] }] },
        { key: 'build-task', title: 'Build', kind: 'task' },
      ] },
      { week: 2, title: 'Level two', activities: [{ key: 'later', title: 'Later', kind: 'steps', flow: [{ name: 'Go', steps: [{ kind: 'read', title: 'R' }] }] }] },
    ],
  };
  const W0 = { level: 0, key: 'niche' };
  afterEach(() => { vi.restoreAllMocks(); });

  beforeAll(async () => {
    const h = await prisma.hackathon.findUniqueOrThrow({ where: { id: hackId } });
    projHackId = (await prisma.hackathon.create({ data: { tenantId: h.tenantId, cohortId: h.cohortId, slug: `proj-${tag}`, title: 'Project season' } })).id;
    await saveSeason(staff, projHackId, schedule());
    await savePath(staff, projHackId, { path: STEP_PATH });
    await prisma.hackathonSeason.update({ where: { hackathonId: projHackId }, data: { publishedAt: new Date('2026-12-20') } });
  });

  it('AC-11: the two new tables exist and start empty for this season', async () => {
    const season = await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: projHackId } });
    expect(await prisma.seasonLearnerValues.count({ where: { seasonId: season.id } })).toBe(0);
    expect(await prisma.seasonStepProof.count({ where: { seasonId: season.id } })).toBe(0);
  });
  it('rule 7: Week 0 is open with the season and shows on the path', async () => {
    const p = await learnerPath(learner, projHackId, NOW);
    expect(p!.levels.map(l => [l.week, l.state])).toEqual([[0, 'open'], [1, 'open'], [2, 'locked']]);
    expect(p!.levels[0].activities[0]).toMatchObject({ kind: 'steps', cards: 5, read: 0 });
  });
  it('AC-3: read is done with Done; ask, generate and proof steps cannot be marked done directly; check needs every item', async () => {
    expect((await readCard(learner, projHackId, { ...W0, card: 0 }, NOW)).seen).toEqual([0]);
    await expectErr(readCard(learner, projHackId, { ...W0, card: 1 }, NOW), 400);
    await expectErr(readCard(learner, projHackId, { ...W0, card: 2 }, NOW), 400);
    await expectErr(readCard(learner, projHackId, { ...W0, card: 4 }, NOW), 400);
    await expectErr(readCard(learner, projHackId, { ...W0, card: 3, checked: 1 }, NOW), 400);
    expect((await readCard(learner, projHackId, { ...W0, card: 3, checked: 2 }, NOW)).seen).toEqual([0, 3]);
  });
  it('AC-4: answers are saved and the ask step is done; a missing answer is refused', async () => {
    await expectErr(saveValues(learner, projHackId, { ...W0, step: 1, values: { city: 'Pune' } }, NOW), 400);
    const r = await saveValues(learner, projHackId, { ...W0, step: 1, values: { city: 'Pune', industry: 'Clinics', sneaky: 'x' } }, NOW);
    expect(r.values).toEqual({ city: 'Pune', industry: 'Clinics' });
    expect(r.seen).toContain(1);
  });
  it('AC-5: with no AI configured, generate returns manual and saves nothing', async () => {
    vi.spyOn(langchainProvider, 'configured').mockReturnValue(false);
    expect(await generateStep(learner, projHackId, { ...W0, step: 2 }, NOW)).toEqual({ manual: true });
    const v = await activityView(learner, projHackId, 0, 'niche', NOW);
    expect(v.steps!.values.niche).toBeUndefined();
  });
  it('AC-5: with AI, only the output keys are saved and the step is done; a bad reply is manual', async () => {
    vi.spyOn(langchainProvider, 'configured').mockReturnValue(true);
    const chat = vi.spyOn(langchainProvider, 'chat').mockResolvedValueOnce({ text: 'nope', tokensIn: 0, tokensOut: 0, model: 'm', refused: false });
    expect(await generateStep(learner, projHackId, { ...W0, step: 2 }, NOW)).toEqual({ manual: true });
    chat.mockResolvedValueOnce({ text: '{"niche":"No-show reports for Pune clinics","client":"Clinics in Pune","city":"Hacked"}', tokensIn: 1, tokensOut: 1, model: 'm', refused: false });
    const r = await generateStep(learner, projHackId, { ...W0, step: 2 }, NOW);
    expect(r).toMatchObject({ manual: false, generated: { niche: 'No-show reports for Pune clinics', client: 'Clinics in Pune' } });
    if (r.manual) throw new Error('expected generated');
    expect(r.values.city).toBe('Pune');
    expect(r.seen).toContain(2);
    expect(chat.mock.calls[1][2][0].content).toContain('Pune');
  });
  it('AC-2: the activity page fills values into steps and lists them under "From your earlier work"', async () => {
    const v = await activityView(learner, projHackId, 0, 'niche', NOW);
    expect(v.steps!.items[2].title).toBe('Niche for Pune');
    expect(v.steps!.items[4].proof!.checklist).toEqual(['A repo for Clinics in Pune']);
    expect(v.steps!.items[4].fromEarlier).toEqual([{ key: 'client', value: 'Clinics in Pune' }]);
    const l1 = await activityView(learner, projHackId, 1, 'answers', NOW);
    expect(l1.steps!.items[0].prompt).toBe('Data for No-show reports for Pune clinics');
  });
  it('AC-6: a proof failing the rules is stored as a failed try with a fix, and no AI is asked', async () => {
    vi.spyOn(langchainProvider, 'configured').mockReturnValue(true);
    const chat = vi.spyOn(langchainProvider, 'chat');
    const r = await submitProof(learner, projHackId, { ...W0, step: 4, content: 'https://gitlab.com/me/repo' }, NOW);
    expect(r).toMatchObject({ passed: false, checkedBy: 'rules', score: null });
    expect(r.fixes[0]).toMatch(/github\.com/);
    expect(chat).not.toHaveBeenCalled();
  });
  it('AC-7: the AI scores the proof; under 6 fails with fixes; 6 or more passes and completes the activity with points once (AC-8)', async () => {
    vi.spyOn(langchainProvider, 'configured').mockReturnValue(true);
    const chat = vi.spyOn(langchainProvider, 'chat')
      .mockResolvedValueOnce({ text: '{"score":4,"summary":"Empty repo","fixes":["Add a README"]}', tokensIn: 0, tokensOut: 0, model: 'm', refused: false })
      .mockResolvedValueOnce({ text: '{"score":8,"summary":"Looks right","fixes":[]}', tokensIn: 0, tokensOut: 0, model: 'm', refused: false });
    const low = await submitProof(learner, projHackId, { ...W0, step: 4, content: 'https://github.com/me/client-insight-kit' }, NOW);
    expect(low).toMatchObject({ passed: false, score: 4, fixes: ['Add a README'], checkedBy: 'ai' });
    const ok = await submitProof(learner, projHackId, { ...W0, step: 4, content: 'https://github.com/me/client-insight-kit' }, NOW);
    expect(ok).toMatchObject({ passed: true, score: 8, complete: true, awarded: 30 });
    expect(chat.mock.calls[0][2][0].content).toContain('A repo for Clinics in Pune');
    const season = await prisma.hackathonSeason.findUniqueOrThrow({ where: { hackathonId: projHackId } });
    expect(await prisma.seasonStepProof.count({ where: { seasonId: season.id, userId: learner.userId } })).toBe(3);
  });
  it('AC-8: reset clears steps but keeps points and values; finishing again gives no new points', async () => {
    await resetActivity(learner, projHackId, W0, NOW);
    const v = await activityView(learner, projHackId, 0, 'niche', NOW);
    expect(v).toMatchObject({ seen: [], completed: false, xp: 30 });
    expect(v.steps!.values.niche).toBe('No-show reports for Pune clinics');
  });
  it('AC-7: after 10 tries in a day the next is refused', async () => {
    vi.spyOn(langchainProvider, 'configured').mockReturnValue(false);
    for (let i = 0; i < 7; i++) await submitProof(learner, projHackId, { ...W0, step: 4, content: 'http://bad' }, NOW);
    await expectErr(submitProof(learner, projHackId, { ...W0, step: 4, content: 'https://github.com/a/b' }, NOW), 409);
    const v = await activityView(learner, projHackId, 0, 'niche', NOW);
    expect(v.steps!.items[4].proof!.triesLeft).toBe(0);
    expect((await submitProof(learner, projHackId, { ...W0, step: 4, content: 'https://github.com/a/b' }, new Date('2027-01-06T06:00:00Z'))).passed).toBe(true);
  });
  it('AC-10: another cohort and another institution are refused; a locked Level is refused for learners', async () => {
    await expectErr(saveValues(outsider, projHackId, { ...W0, step: 1, values: { city: 'x', industry: 'y' } }, NOW), 404);
    await expectErr(submitProof(otherTenant, projHackId, { ...W0, step: 4, content: 'https://github.com/a/b' }, NOW), 404);
    await expectErr(readCard(learner, projHackId, { level: 2, key: 'later', card: 0 }, NOW), 403);
    await expectErr(generateStep(learner, projHackId, { ...W0, step: 0 }, NOW), 400);
  });
  it('§2.6: Level notes carry the participant\'s values and passed proofs', async () => {
    const n = await levelNotes(learner, projHackId, 0, NOW);
    expect(n.values.city).toBe('Pune');
    expect(n.proofFor['niche:4']).toMatchObject({ content: 'https://github.com/a/b' });
  });
  it('AC-13: on a prompt step, a participant with no niche can make a worked example theirs; the step stays not done; a second pick is refused', async () => {
    const lv = await prisma.level.findUniqueOrThrow({ where: { id: levelId } });
    const h = await prisma.hackathon.findUniqueOrThrow({ where: { id: projHackId } });
    const fresh = await person(lv.tenantId, `t-${tag}`, 'fresh', 'learner', h.cohortId, ['learn:self']);
    await prisma.enrollment.create({ data: { tenantId: lv.tenantId, userId: fresh.userId, journeyId: lv.journeyId, cohortId: h.cohortId } });
    const L1 = { level: 1, key: 'answers', step: 0 };
    const before = await activityView(fresh, projHackId, 1, 'answers', NOW);
    expect(before.steps!.items[0]).toMatchObject({ prompt: `Data for [e.g. ${EXAMPLE_VALUES.niche}]`, promptRaw: 'Data for {{niche}}' });
    await expectErr(saveValues(fresh, projHackId, { ...L1, values: { example: 'nope' } }, NOW), 400);
    const r = await saveValues(fresh, projHackId, { ...L1, values: { example: 'bakery-koramangala' } }, NOW);
    expect(r.values).toMatchObject({ niche: nicheExample('bakery-koramangala')!.values.niche, city: 'Bengaluru' });
    expect(r.seen).not.toContain(0);
    expect((await activityView(fresh, projHackId, 1, 'answers', NOW)).steps!.items[0].prompt).toBe(`Data for ${nicheExample('bakery-koramangala')!.values.niche}`);
    await expectErr(saveValues(fresh, projHackId, { ...L1, values: { example: 'gym-pune' } }, NOW), 409);
  });
});

/**
 * Capability placement on the database (docs/CAPABILITY_PLACEMENT_SPEC.md AC-1, AC-3, AC-4, AC-7 to AC-10, AC-12 to AC-17).
 * Builds its own institutions, pilot journey and people, so it does not depend on the seed or other tests.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { AppError } from '@/lib/server/errors';
import { PILOT_JOURNEY_SLUG } from '@/lib/domain/capabilityClaims';
import { PLACEMENT_BANK, PLACEMENT_COOLDOWN_MS } from '@/lib/domain/capabilityPlacementCore';
import {
  myMatrix, saveSelfRatings, placementCheck, submitPlacement, tierForDay, chooseTier, staffMatrix, saveTemplate, overrideTier, awardTierBadge, templates,
} from '@/lib/domain/capabilityPlacement';

const expectErr = async (p: Promise<unknown>, status: number) => { await expect(p).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.status === status); };
const tag = `cp${Date.now().toString(36)}`;
const SQL = `SQL-${tag}`, PY = `PY-${tag}`, WEL = `WEL-${tag}`;
let tenantId: string, otherTenantId: string;
let manager: Ctx, reader: Ctx, cohortStaff: Ctx, strong: Ctx, weak: Ctx, kid: Ctx, other: Ctx, otherStaff: Ctx;
let sqlLevel: string, pyLevel: string, welLevel: string, outsideLevel: string;

async function person(tid: string, name: string, roleCode: string, cohortId: string | null, perms: Ctx['perms']): Promise<Ctx> {
  const role = await prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
  const u = await prisma.user.create({ data: { email: `${name}.${tag}@test.in`, name } });
  await prisma.membership.create({ data: { tenantId: tid, userId: u.id, roleId: role.id, cohortId, status: 'active' } });
  return { userId: u.id, email: u.email, name, tenantId: tid, tenantSlug: '', tenantName: '', role: roleCode as Ctx['role'], cohortId, superAdmin: false, perms };
}
const right = (skill: keyof typeof PLACEMENT_BANK) => PLACEMENT_BANK[skill].map(q => q.answer);
const wrong = (skill: keyof typeof PLACEMENT_BANK) => PLACEMENT_BANK[skill].map(q => (q.answer + 1) % q.choices.length);
const learnerPerms: Ctx['perms'] = ['learn:self'];

beforeAll(async () => {
  tenantId = (await prisma.tenant.create({ data: { slug: `t-${tag}`, name: 'Placement Institute' } })).id;
  otherTenantId = (await prisma.tenant.create({ data: { slug: `t2-${tag}`, name: 'Other Institute' } })).id;
  const j = await prisma.journey.create({ data: { tenantId, slug: PILOT_JOURNEY_SLUG, title: 'AI-Powered Data Analytics Journey', isPublished: true } });
  const cohortA = await prisma.cohort.create({ data: { tenantId, name: `A ${tag}`, slug: `a-${tag}`, journeyId: j.id } });
  const cohortB = await prisma.cohort.create({ data: { tenantId, name: `B ${tag}`, slug: `b-${tag}`, journeyId: j.id } });
  const j2 = await prisma.journey.create({ data: { tenantId, slug: `other-${tag}`, title: 'Another journey', isPublished: true } });
  sqlLevel = (await prisma.level.create({ data: { tenantId, journeyId: j.id, idx: 2, code: SQL, title: 'SQL for Data Analytics', tags: JSON.stringify(['Joins']) } })).id;
  pyLevel = (await prisma.level.create({ data: { tenantId, journeyId: j.id, idx: 3, code: PY, title: 'Python Fundamentals', tags: JSON.stringify(['Loops']) } })).id;
  welLevel = (await prisma.level.create({ data: { tenantId, journeyId: j.id, idx: 1, code: WEL, title: 'Welcome', tags: JSON.stringify(['Getting started']) } })).id;
  outsideLevel = (await prisma.level.create({ data: { tenantId, journeyId: j2.id, idx: 1, code: `OUT-${tag}`, title: 'SQL elsewhere' } })).id;
  const oj = await prisma.journey.create({ data: { tenantId: otherTenantId, slug: PILOT_JOURNEY_SLUG, title: 'Other DA', isPublished: true } });
  await prisma.level.create({ data: { tenantId: otherTenantId, journeyId: oj.id, idx: 2, code: SQL, title: 'SQL for Data Analytics' } });

  manager = await person(tenantId, 'Manager', 'program_mgr', null, ['cohort:read', 'cohort:manage']);
  reader = await person(tenantId, 'Reader', 'mentor', null, ['cohort:read']);
  cohortStaff = await person(tenantId, 'CohortStaff', 'instructor', cohortA.id, ['cohort:read', 'cohort:manage']);
  strong = await person(tenantId, 'Strong', 'learner', cohortA.id, learnerPerms);
  weak = await person(tenantId, 'Weak', 'learner', cohortB.id, learnerPerms);
  kid = await person(tenantId, 'Kid', 'learner', cohortA.id, learnerPerms);
  await prisma.userSetting.create({ data: { tenantId, userId: kid.userId, ageBand: 'minor' } });
  other = await person(otherTenantId, 'Other', 'learner', null, learnerPerms);
  otherStaff = await person(otherTenantId, 'OtherStaff', 'program_mgr', null, ['cohort:read', 'cohort:manage']);
});

describe('capability placement on the database', () => {
  it('AC-1: self-ratings are stored as scores; saving again replaces them; unrated skills keep no row', async () => {
    await saveSelfRatings(weak, { SQL: 2, Python: 1 });
    await saveSelfRatings(weak, { SQL: 3 });
    const rows = await prisma.skillRating.findMany({ where: { userId: weak.userId, source: 'self' } });
    expect(rows.map(r => [r.skill, r.score])).toEqual([['SQL', 100]]);
    await expectErr(saveSelfRatings(weak, { SQL: 5 }), 400);
  });

  it('AC-3, AC-4: a placement score is stored; a second attempt inside 24 hours is refused and the score stays', async () => {
    await expectErr(submitPlacement(strong, 'SQL', [0, 1]), 400);
    expect(await prisma.skillRating.count({ where: { userId: strong.userId, source: 'placement' } })).toBe(0);
    const r = await submitPlacement(strong, 'SQL', right('SQL'));
    expect(r).toEqual({ score: 100, correct: 4, total: 4 });
    await expectErr(submitPlacement(strong, 'SQL', wrong('SQL')), 409);
    expect((await prisma.skillRating.findFirstOrThrow({ where: { userId: strong.userId, skill: 'SQL', source: 'placement' } })).score).toBe(100);
    const check = await placementCheck(strong, 'SQL');
    expect(check.nextAt).not.toBeNull();
    expect(JSON.stringify(check.questions)).not.toContain('"answer":');
    // After 24 hours the check opens again and the latest score is kept.
    const later = new Date(Date.now() + PLACEMENT_COOLDOWN_MS + 1000);
    expect((await submitPlacement(strong, 'SQL', wrong('SQL'), later)).score).toBe(0);
    await prisma.skillRating.updateMany({ where: { userId: strong.userId, skill: 'SQL', source: 'placement' }, data: { score: 100, updatedAt: new Date(Date.now() - PLACEMENT_COOLDOWN_MS - 1000) } });
  });

  it('AC-6: unsaved levels get a default template; a level with no mapped skill has none', async () => {
    const views = await templates(prisma, tenantId);
    expect(views.find(v => v.levelCode === SQL)?.template).toMatchObject({ name: 'Advanced SQL Analyst', skill: 'SQL', threshold: 70, active: true });
    expect(views.find(v => v.levelCode === WEL)?.template).toBeNull();
  });

  it('AC-7, AC-8: the first visit stores advanced for a strong learner, standard for a weak one; later scores do not change it', async () => {
    await prisma.skillRating.deleteMany({ where: { userId: strong.userId, source: 'placement' } });
    await prisma.skillRating.create({ data: { tenantId, userId: strong.userId, skill: 'SQL', source: 'placement', score: 100 } });
    await saveSelfRatings(strong, { SQL: 3 });
    await prisma.skillClaim.create({ data: { tenantId, userId: strong.userId, skill: 'SQL', levelCode: SQL, status: 'claimed', source: 'resume' } });
    const t = await tierForDay(strong, sqlLevel);
    expect(t).toMatchObject({ tier: 'advanced', name: 'Advanced SQL Analyst', mode: 'auto' });
    expect(t.rules).toEqual({ plans: true, code: true, fixes: true, samples: true });
    expect((await tierForDay(weak, sqlLevel)).tier).toBe('standard');
    expect(await prisma.tierAssignment.findFirst({ where: { userId: weak.userId, levelId: sqlLevel } })).toMatchObject({ tier: 'standard', mode: 'auto' });
    // AC-8: scores drop, the stored tier stays.
    await prisma.skillRating.deleteMany({ where: { userId: strong.userId } });
    expect((await tierForDay(strong, sqlLevel)).tier).toBe('advanced');
  });

  it('AC-9: cohort:manage sets and clears a tier; cohort:read and learners are refused', async () => {
    expect(await overrideTier(manager, weak.userId, SQL, 'advanced')).toMatchObject({ tier: 'advanced', mode: 'staff' });
    expect((await tierForDay(weak, sqlLevel)).tier).toBe('advanced');
    expect(await overrideTier(manager, weak.userId, SQL, null)).toMatchObject({ tier: null });
    expect(await prisma.tierAssignment.findFirst({ where: { userId: weak.userId, levelId: sqlLevel } })).toBeNull();
    await expectErr(overrideTier(reader, weak.userId, SQL, 'advanced'), 403);
    await expectErr(overrideTier(strong, weak.userId, SQL, 'advanced'), 403);
    await expectErr(overrideTier(manager, other.userId, SQL, 'advanced'), 404); // another tenant's learner
  });

  it('AC-10: a learner steps down to standard; stepping up is refused', async () => {
    await overrideTier(manager, weak.userId, PY, 'advanced');
    expect(await chooseTier(weak, PY, 'standard')).toMatchObject({ tier: 'standard', mode: 'learner' });
    await expectErr(chooseTier(weak, PY, 'advanced'), 403);
    expect((await prisma.tierAssignment.findFirstOrThrow({ where: { userId: weak.userId, levelId: pyLevel } })).tier).toBe('standard');
  });

  it('AC-12: completing a level on advanced gives the gold badge once, with no XP; standard gives none', async () => {
    await overrideTier(manager, strong.userId, SQL, 'advanced');
    await overrideTier(manager, weak.userId, PY, 'standard');
    const code = await awardTierBadge(prisma, tenantId, strong.userId, sqlLevel);
    expect(code).toBe(`adv-${sqlLevel}`);
    const badge = await prisma.badge.findUniqueOrThrow({ where: { code: code! } });
    expect(badge).toMatchObject({ name: 'Advanced SQL Analyst', tier: 'gold', xpBonus: 0 });
    expect(await awardTierBadge(prisma, tenantId, strong.userId, sqlLevel)).toBeNull();
    expect(await prisma.userBadge.count({ where: { userId: strong.userId, badgeId: badge.id } })).toBe(1);
    expect(await prisma.xpLedger.count({ where: { userId: strong.userId } })).toBe(0);
    expect(await awardTierBadge(prisma, tenantId, weak.userId, pyLevel)).toBeNull(); // weak is on standard for PY
  });

  it('AC-13: an invalid template is refused and nothing changes; a learner cannot edit; a valid one is saved', async () => {
    await expectErr(saveTemplate(manager, SQL, { name: 'ab', skill: 'SQL', threshold: 70, rules: { plans: true, code: true, fixes: true, samples: true }, active: true }), 400);
    await expectErr(saveTemplate(manager, SQL, { name: 'Fine name', skill: 'Cooking', threshold: 70, rules: { plans: true, code: true, fixes: true, samples: true }, active: true }), 400);
    await expectErr(saveTemplate(manager, SQL, { name: 'Fine name', skill: 'SQL', threshold: 0, rules: { plans: true, code: true, fixes: true, samples: true }, active: true }), 400);
    expect(await prisma.levelTier.count({ where: { tenantId } })).toBe(0);
    await expectErr(saveTemplate(strong, SQL, { name: 'Fine name', skill: 'SQL', threshold: 70, rules: { plans: true, code: true, fixes: true, samples: true }, active: true }), 403);
    await expectErr(saveTemplate(reader, SQL, { name: 'Fine name', skill: 'SQL', threshold: 70, rules: { plans: true, code: true, fixes: true, samples: true }, active: true }), 403);
    await saveTemplate(manager, PY, { name: 'Python Pro', skill: 'Python', threshold: 90, rules: { plans: true, code: false, fixes: true, samples: false }, active: true });
    const v = (await templates(prisma, tenantId)).find(x => x.levelCode === PY)!;
    expect(v).toMatchObject({ saved: true, template: { name: 'Python Pro', threshold: 90, rules: { plans: true, code: false, fixes: true, samples: false } } });
  });

  it('AC-14: staff see only their tenant, and cohort staff only their cohort; a learner reads only their own scores', async () => {
    const all = await staffMatrix(manager);
    const ids = all.learners.map(l => l.userId);
    expect(ids).toEqual(expect.arrayContaining([strong.userId, weak.userId, kid.userId]));
    expect(ids).not.toContain(other.userId);
    expect(ids).not.toContain(manager.userId);
    const mine = await staffMatrix(cohortStaff);
    expect(mine.learners.map(l => l.userId).sort()).toEqual([strong.userId, kid.userId].sort());
    const elsewhere = await staffMatrix(otherStaff);
    expect(elsewhere.learners.map(l => l.userId)).toEqual([other.userId]);
    await expectErr(staffMatrix(strong), 403);
    await expectErr(overrideTier(cohortStaff, weak.userId, SQL, 'advanced'), 404); // weak is in another cohort
    const m = await myMatrix(other);
    expect(m.scores.every(s => s.score === 0)).toBe(true);
    expect(m.tiers).toEqual([]);
  });

  it('AC-15: a minor can rate themselves and take a placement check', async () => {
    await saveSelfRatings(kid, { Python: 2 });
    expect((await submitPlacement(kid, 'Python', right('Python'))).score).toBe(100);
    expect((await myMatrix(kid)).scores.find(s => s.skill === 'Python')!.score).toBe(Math.round(70 + 6.7));
  });

  it('AC-16: a level outside the pilot journey is standard and stores nothing', async () => {
    expect(await tierForDay(strong, outsideLevel)).toMatchObject({ tier: 'standard', rules: null });
    expect(await prisma.tierAssignment.count({ where: { levelId: outsideLevel } })).toBe(0);
    expect((await tierForDay(strong, welLevel)).tier).toBe('standard'); // no mapped skill: no tier
  });

  it('AC-17: migration 0041 added the three tables', async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`SELECT table_name FROM information_schema.tables WHERE table_name IN ('skill_ratings','level_tiers','tier_assignments')`;
    expect(rows.map(r => r.table_name).sort()).toEqual(['level_tiers', 'skill_ratings', 'tier_assignments']);
  });
});

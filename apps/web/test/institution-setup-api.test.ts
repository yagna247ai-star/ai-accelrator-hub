/** docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md AC-3, AC-4, AC-5: a cohort follows one course, and its code enrols learners in it. Runs on the test database. */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { register, signupOptions } from '@/lib/domain/account';
import { createCohortAdmin, updateCohortAdmin } from '@/lib/domain/settingsAdmin';
import { setupSnapshot } from '@/lib/domain/setup';

const PW = 'Setup-pass-12345';
let admin: Ctx; let tenantId: string; let courses: { id: string; slug: string }[] = [];

beforeAll(async () => {
  await register({ name: 'Setup Admin', email: 'setup.admin@test.in', password: PW, birthYear: 1985, acceptTerms: true });
  const u = await prisma.user.findUniqueOrThrow({ where: { email: 'setup.admin@test.in' } });
  const m = await prisma.membership.findFirstOrThrow({ where: { userId: u.id } });
  tenantId = m.tenantId;
  const t = await prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { slug: true, name: true } });
  admin = { userId: u.id, email: u.email, name: 'Setup Admin', tenantId, tenantSlug: t.slug, tenantName: t.name, role: 'tenant_admin', cohortId: null, superAdmin: false, perms: ['cohort:manage', 'cohort:read', 'institute:manage'] };
  courses = await prisma.journey.findMany({ where: { tenantId, isPublished: true, levels: { some: { idx: 1 } } }, select: { id: true, slug: true } });
});

describe('cohort follows one course', () => {
  it('AC-4: a new cohort needs a published course of this institution when it offers any, and stores it', async () => {
    if (!courses.length) return; // a test database with no published course has nothing to choose
    await expect(createCohortAdmin(admin, { name: 'Setup Cohort Missing' })).rejects.toMatchObject({ status: 400 });
    await expect(createCohortAdmin(admin, { name: 'Setup Cohort Foreign', journeyId: 'no-such-course' })).rejects.toMatchObject({ status: 400 });
    const c = await createCohortAdmin(admin, { name: 'Setup Cohort One', journeyId: courses[0].id });
    expect((await prisma.cohort.findUniqueOrThrow({ where: { id: c.id } })).journeyId).toBe(courses[0].id);
  });

  it('AC-4: an existing cohort without a course keeps working and can be given one later', async () => {
    if (!courses.length) return;
    const old = await prisma.cohort.create({ data: { tenantId, name: 'Setup Old Cohort', slug: 'setup-old-cohort', inviteCode: 'SETUPOLD-1' } });
    const snap = await setupSnapshot(admin);
    expect(snap.cohorts.withoutCourse).toBeGreaterThanOrEqual(1);
    await updateCohortAdmin(admin, old.id, { name: 'Setup Old Cohort Renamed' }); // no course needed to edit
    await updateCohortAdmin(admin, old.id, { journeyId: courses[0].id });
    expect((await prisma.cohort.findUniqueOrThrow({ where: { id: old.id } })).journeyId).toBe(courses[0].id);
  });

  it('AC-5: registering with the batch code enrols in the batch course and ignores another choice', async () => {
    if (courses.length < 2) return;
    const c = await createCohortAdmin(admin, { name: 'Setup Cohort Batch', journeyId: courses[0].id });
    const opts = await signupOptions(c.inviteCode!);
    expect(opts.cohort).toMatchObject({ name: 'Setup Cohort Batch', fixedCourse: true });
    expect(opts.courses.map(x => x.slug)).toEqual([courses[0].slug]);
    await register({ name: 'Batch Learner', email: 'batch.learner@test.in', password: PW, birthYear: 1995, acceptTerms: true, inviteCode: c.inviteCode!, journeySlug: courses[1].slug });
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'batch.learner@test.in' } });
    const e = await prisma.enrollment.findFirstOrThrow({ where: { userId: u.id, state: 'active' } });
    expect(e.journeyId).toBe(courses[0].id); expect(e.cohortId).toBe(c.id);
  });

  it('AC-5: a cohort without a course leaves the learner to choose', async () => {
    const old = await prisma.cohort.create({ data: { tenantId, name: 'Setup Free Choice', slug: 'setup-free-choice', inviteCode: 'SETUPFREE-1' } });
    const opts = await signupOptions(old.inviteCode!);
    expect(opts.cohort).toBeNull();
  });
});

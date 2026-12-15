/**
 * Profile Doctor and Profile to Web Page access and evidence (docs/PROFILE_TOOLS_SPEC.md AC-7, AC-11). Runs on the test database.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { register } from '@/lib/domain/account';
import { runDoctor, buildSite } from '@/lib/domain/profileTools';

const PW = 'Tools-pass-12345';
const RESUME = `Roopa Manidi\nroopa@example.com | +91 98765 43210\n\nSummary\nAnalyst who builds dashboards.\n\nExperience\nAnalyst, Acme\n2021 - Present\n- Built a Power BI dashboard that cut reporting time by 6 hours\n\nSkills\nSQL, Python, Power BI, Excel, pandas, Tableau, Dashboards, Statistics\n\nEducation\nB.Com, Osmania University`;
let adult: Ctx, kid: Ctx;
const ctxFor = async (email: string): Promise<Ctx> => { const u = await prisma.user.findUniqueOrThrow({ where: { email } }); const m = await prisma.membership.findFirstOrThrow({ where: { userId: u.id } }); return { userId: u.id, email, name: u.name ?? '', tenantId: m.tenantId, tenantSlug: '', tenantName: '', role: 'learner', cohortId: null, superAdmin: false, perms: ['learn:self'] }; };

beforeAll(async () => {
  await register({ name: 'Tools Adult', email: 'tools.adult@test.in', password: PW, birthYear: 1993, acceptTerms: true });
  await register({ name: 'Tools Kid', email: 'tools.kid@test.in', password: PW, birthYear: new Date().getFullYear() - 15, guardianEmail: 'parent.tools@test.in', acceptTerms: true });
  adult = await ctxFor('tools.adult@test.in'); kid = await ctxFor('tools.kid@test.in');
  const p = await prisma.project.create({ data: { tenantId: adult.tenantId, userId: adult.userId, title: 'Churn Notebook', slug: 'churn-notebook', status: 'visible', problem: 'Which customers leave?', solution: 'A baseline model.', tech: JSON.stringify(['Python']) } });
  expect(p.id).toBeTruthy();
});

describe('profile tools access', () => {
  it('AC-11: an under-18 learner is refused; short text is refused with a clear message', async () => {
    await expect(runDoctor(kid, { resume: RESUME })).rejects.toThrow(/18 and over/);
    await expect(buildSite(kid, { text: RESUME, theme: 'clean' })).rejects.toThrow(/18 and over/);
    await expect(runDoctor(adult, { resume: 'too short' })).rejects.toThrow(/at least 80/);
    await expect(runDoctor(adult, {})).rejects.toThrow(/Paste your resume/);
  });

  it('AC-7: the doctor lists platform evidence missing from the resume, and stores nothing', async () => {
    const before = await prisma.auditLog.count();
    const r = await runDoctor(adult, { resume: RESUME, targetRole: 'data' });
    expect(r.resume?.score).toBeGreaterThan(0);
    expect(r.resume?.evidenceGaps.map(g => g.item)).toContain('Churn Notebook');
    expect(await prisma.auditLog.count()).toBe(before); // no record of the content or the run
  });

  it('builds a page from the same text', async () => {
    const r = await buildSite(adult, { text: RESUME, theme: 'spotlight' });
    expect(r.html).toContain('Roopa Manidi'); expect(r.jsonResume.basics.email).toBe('roopa@example.com');
  });
});

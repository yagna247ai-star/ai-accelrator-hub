/**
 * Capability claims on the database (docs/CAPABILITY_CLAIMS_SPEC.md AC-2, AC-4 to AC-10). Runs on the test database.
 * Each test sets its own state, so the order of tests does not matter.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { register } from '@/lib/domain/account';
import { saveResumeClaims, listClaims, deleteResumeClaims, PILOT_JOURNEY_SLUG } from '@/lib/domain/capabilityClaims';

const PW = 'Capability-pass-12345';
const RESUME = 'Data analyst. Built pandas pipelines and wrote SQL joins for sales reports. Power BI dashboards.';
const OTHER_RESUME = 'Python scripts for stock reports.';

let adult: Ctx, kid: Ctx;
const ctxFor = async (email: string): Promise<Ctx> => { const u = await prisma.user.findUniqueOrThrow({ where: { email } }); const m = await prisma.membership.findFirstOrThrow({ where: { userId: u.id } }); return { userId: u.id, email, name: u.name ?? '', tenantId: m.tenantId, tenantSlug: '', tenantName: '', role: 'learner', cohortId: null, superAdmin: false, perms: ['learn:self'] }; };

const resumeRows = (ctx: Ctx) => prisma.skillClaim.findMany({ where: { userId: ctx.userId, source: 'resume' } });

beforeAll(async () => {
  await register({ name: 'Capability Adult', email: 'capability.adult@test.in', password: PW, birthYear: 1993, acceptTerms: true });
  await register({ name: 'Capability Kid', email: 'capability.kid@test.in', password: PW, birthYear: new Date().getFullYear() - 15, guardianEmail: 'parent.capability@test.in', acceptTerms: true });
  adult = await ctxFor('capability.adult@test.in');
  kid = await ctxFor('capability.kid@test.in');

  // The pilot journey, with two published levels and one unpublished level (the unpublished one must not count).
  const journey = await prisma.journey.upsert({
    where: { tenantId_slug: { tenantId: adult.tenantId, slug: PILOT_JOURNEY_SLUG } },
    update: {},
    create: { tenantId: adult.tenantId, slug: PILOT_JOURNEY_SLUG, title: 'AI-Powered Data Analytics Journey', isPublished: true },
  });
  const levels = [
    { code: 'CAP_DA02_SQL', idx: 2, title: 'SQL for Data Analytics', tags: JSON.stringify(['Joins', 'Aggregates and GROUP BY']), isPublished: true },
    { code: 'CAP_DA03_PY', idx: 3, title: 'Python Fundamentals', tags: JSON.stringify(['Loops']), isPublished: true },
    { code: 'CAP_DA05_BI', idx: 5, title: 'Power BI', tags: JSON.stringify(['Power BI Desktop and Service']), isPublished: false },
  ];
  for (const l of levels) {
    await prisma.level.upsert({
      where: { tenantId_code: { tenantId: adult.tenantId, code: l.code } },
      update: { tags: l.tags, isPublished: l.isPublished, title: l.title, idx: l.idx },
      create: { tenantId: adult.tenantId, journeyId: journey.id, code: l.code, idx: l.idx, title: l.title, tags: l.tags, isPublished: l.isPublished },
    });
  }
});

// The pilot journey slug is also the app's fallback default course (FALLBACK_DEFAULT_SLUG). Left published in the shared test
// institution without a Level 1, it would stop later test sign-ups from being enrolled, so it is unpublished when this file ends.
afterAll(async () => {
  await prisma.journey.updateMany({ where: { tenantId: adult.tenantId, slug: PILOT_JOURNEY_SLUG }, data: { isPublished: false } });
});

describe('capability claims on the database', () => {
  it('AC-2: a parsed resume stores one row per level that needs the skill', async () => {
    await saveResumeClaims(adult, RESUME);
    const rows = await resumeRows(adult);
    expect(rows).toContainEqual(expect.objectContaining({ skill: 'SQL', levelCode: 'CAP_DA02_SQL', status: 'claimed', source: 'resume' }));
    expect(rows).toContainEqual(expect.objectContaining({ skill: 'Python', levelCode: 'CAP_DA03_PY', status: 'claimed' }));
    expect(rows.some(r => r.levelCode === 'CAP_DA05_BI')).toBe(false); // unpublished level does not count
    const view = await listClaims(adult);
    expect(view.levels.find(l => l.levelCode === 'CAP_DA02_SQL')?.levelTitle).toBe('SQL for Data Analytics'); // a title, not only a code
  });

  it('AC-4: a resume with no skill terms stores nothing and returns no levels', async () => {
    await saveResumeClaims(adult, RESUME);
    const view = await saveResumeClaims(adult, 'I enjoy hiking, cooking and reading.');
    expect(view.levels).toEqual([]);
    expect(await resumeRows(adult)).toHaveLength(0);
  });

  it('AC-5: the resume text is not in the claims, the response, or the audit log', async () => {
    const view = await saveResumeClaims(adult, RESUME);
    const claims = JSON.stringify(await resumeRows(adult));
    expect(claims).not.toContain('sales reports');
    expect(JSON.stringify(view)).not.toContain('sales reports');
    const audit = await prisma.auditLog.findMany({ where: { tenantId: adult.tenantId, action: 'capability.resume_parsed' } });
    expect(audit.length).toBeGreaterThan(0);
    expect(JSON.stringify(audit)).not.toContain('pandas');
    expect(JSON.stringify(audit)).not.toContain('sales reports');
  });

  it('AC-6: parsing again replaces the earlier resume claims', async () => {
    await saveResumeClaims(adult, RESUME);
    await saveResumeClaims(adult, OTHER_RESUME);
    const rows = await resumeRows(adult);
    expect(rows.some(r => r.skill === 'SQL')).toBe(false);
    expect(rows.some(r => r.skill === 'Python' && r.levelCode === 'CAP_DA03_PY')).toBe(true);
  });

  it('AC-7: deleting resume claims removes every resume row for the learner', async () => {
    await saveResumeClaims(adult, RESUME);
    const out = await deleteResumeClaims(adult);
    expect(out.deleted).toBeGreaterThan(0);
    expect(await resumeRows(adult)).toHaveLength(0);
    expect((await listClaims(adult)).levels).toEqual([]);
  });

  it('AC-8: a learner under 18 is refused and nothing is stored', async () => {
    await expect(saveResumeClaims(kid, RESUME)).rejects.toThrow(/18 and over/);
    await expect(listClaims(kid)).rejects.toThrow(/18 and over/);
    expect(await resumeRows(kid)).toHaveLength(0);
  });

  it('AC-9: a learner only sees claims from their own tenant', async () => {
    const other = await prisma.tenant.create({ data: { slug: `capability-other-${Date.now()}`, name: 'Other tenant', plan: 'free' } });
    await prisma.skillClaim.create({ data: { tenantId: other.id, userId: adult.userId, skill: 'Python', levelCode: 'CAP_DA03_PY', status: 'claimed', source: 'resume' } });
    expect((await listClaims(adult)).levels).toEqual([]);
  });

  it('AC-10: over-long text is refused, and the stored claims are unchanged', async () => {
    await saveResumeClaims(adult, RESUME);
    const before = (await resumeRows(adult)).length;
    await expect(saveResumeClaims(adult, 'x'.repeat(30_001))).rejects.toThrow(/too long/);
    expect((await resumeRows(adult)).length).toBe(before);
  });
});

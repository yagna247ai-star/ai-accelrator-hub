/**
 * Proof Page (docs/SKILL_ELEVATION_SPEC.md AC-10 to AC-12). Runs on the test database.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { register } from '@/lib/domain/account';
import { getKit, saveProofPage, getPublicPage } from '@/lib/domain/proofPage';

const PW = 'Proof-pass-12345';
let adult: Ctx, kid: Ctx;
const ctxFor = async (email: string): Promise<Ctx> => { const u = await prisma.user.findUniqueOrThrow({ where: { email } }); const m = await prisma.membership.findFirstOrThrow({ where: { userId: u.id } }); return { userId: u.id, email, name: u.name ?? '', tenantId: m.tenantId, tenantSlug: '', tenantName: '', role: 'learner', cohortId: null, superAdmin: false, perms: ['learn:self'] }; };

beforeAll(async () => {
  await register({ name: 'Roopa Manidi', email: 'roopa.proof@test.in', password: PW, birthYear: 1994, acceptTerms: true });
  await register({ name: 'Young Learner', email: 'young.proof@test.in', password: PW, birthYear: new Date().getFullYear() - 15, guardianEmail: 'parent.proof@test.in', acceptTerms: true });
  adult = await ctxFor('roopa.proof@test.in'); kid = await ctxFor('young.proof@test.in');
  const p = await prisma.project.create({ data: { tenantId: adult.tenantId, userId: adult.userId, title: 'Retail Sales Dashboard', slug: 'retail-sales-dashboard', isPublic: true, status: 'visible', problem: 'Managers could not see weekly sales.', solution: 'A Power BI dashboard on cleaned SQL tables.', tech: JSON.stringify(['SQL', 'Power BI']) } });
  await prisma.projectRepo.create({ data: { projectId: p.id, repoUrl: 'https://github.com/roopa/retail-dashboard', linkStatus: 'open' } });
});

describe('Proof Page', () => {
  it('the kit is built from evidence and marks what the learner must add', async () => {
    const kit = await getKit(adult);
    expect(kit.evidence.projects.map(p => p.title)).toContain('Retail Sales Dashboard');
    expect(kit.linkedin.about).toContain('[add your number]');
    expect(kit.score.items.find(i => i.id === 'repos')?.done).toBe(false); // needs two projects with code links
    expect(kit.canPublish.ok).toBe(true);
  });

  it('AC-8: links on the wrong site are refused', async () => {
    await expect(saveProofPage(adult, { linkedinUrl: 'https://evil.example/in/x' })).rejects.toThrow(/highlighted links/);
  });

  it('AC-10: an under-18 learner cannot publish; an adult must tick the consent box, then can, and it is audited', async () => {
    await expect(saveProofPage(kid, { published: true, understandPublic: true })).rejects.toThrow(/Under-18/);
    await expect(saveProofPage(adult, { published: true })).rejects.toThrow(/Tick the box/);
    const r = await saveProofPage(adult, { published: true, understandPublic: true, handle: 'roopa-manidi', linkedinUrl: 'https://www.linkedin.com/in/roopa-manidi' });
    expect(r).toMatchObject({ handle: 'roopa-manidi', published: true });
    expect(await prisma.auditLog.count({ where: { action: 'proof_page.published', actorUserId: adult.userId } })).toBe(1);
    await expect(saveProofPage(kid, { handle: 'roopa-manidi' })).rejects.toThrow(/taken/);
  });

  it('AC-11: the public data has the evidence and no email; unknown, unpublished and under-18 handles all give null', async () => {
    const page = await getPublicPage('roopa-manidi');
    expect(page?.projects[0].title).toBe('Retail Sales Dashboard');
    expect(JSON.stringify(page)).not.toMatch(/roopa\.proof@test\.in/);
    expect(page?.links.linkedin).toBe('https://www.linkedin.com/in/roopa-manidi');
    expect(await getPublicPage('no-such-handle')).toBeNull();
    await prisma.publicProfile.create({ data: { userId: kid.userId, handle: 'young-learner', published: true } }); // even if a row somehow says published
    expect(await getPublicPage('young-learner')).toBeNull();
    await saveProofPage(adult, { published: false });
    expect(await getPublicPage('roopa-manidi')).toBeNull();
  });

  it('AC-12: the page is not searchable unless the learner opts in', async () => {
    await saveProofPage(adult, { published: true, understandPublic: true });
    expect((await getPublicPage('roopa-manidi'))?.searchable).toBe(false);
    await saveProofPage(adult, { searchable: true });
    expect((await getPublicPage('roopa-manidi'))?.searchable).toBe(true);
  });
});

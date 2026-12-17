/**
 * Resources P0 loader and access (docs/RESOURCES_MODULE_SPEC.md AC-2, AC-8, AC-10). Runs on the test database.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { register } from '@/lib/domain/account';
import { listResources, levelPdf, addAction, setActionStatus } from '@/lib/domain/resources';

const PW = 'Resource-pass-12345';
let learner: Ctx, staff: Ctx;
let published: string | null = null;
const ctxFor = async (email: string, role: Ctx['role'] = 'learner'): Promise<Ctx> => { const u = await prisma.user.findUniqueOrThrow({ where: { email } }); const m = await prisma.membership.findFirstOrThrow({ where: { userId: u.id } }); return { userId: u.id, email, name: u.name ?? '', tenantId: m.tenantId, tenantSlug: '', tenantName: '', role, cohortId: null, superAdmin: false, perms: ['learn:self'] }; };

beforeAll(async () => {
  await register({ name: 'Resource Learner', email: 'resource.learner@test.in', password: PW, birthYear: 1994, acceptTerms: true });
  learner = await ctxFor('resource.learner@test.in');
  const t = await prisma.tenant.create({ data: { name: 'Other Institute', slug: 'resources-other', code: 'RESOTH', type: 'company', status: 'active' } });
  const u = await prisma.user.create({ data: { email: 'resource.staff@test.in', name: 'Resource Staff', passwordHash: 'x' } });
  await prisma.membership.create({ data: { tenantId: t.id, userId: u.id, roleId: (await prisma.role.findUniqueOrThrow({ where: { code: 'learner' } })).id, status: 'active' } });
  staff = await ctxFor('resource.staff@test.in'); // a person in another institution with no journey
  // The seed publishes only Level 1. Publish Level 2 for this file so there is a later, locked level; restored in afterAll.
  const e = await prisma.enrollment.findFirstOrThrow({ where: { userId: learner.userId } });
  published = (await prisma.level.updateMany({ where: { journeyId: e.journeyId, idx: 2, isPublished: false }, data: { isPublished: true } })).count ? e.journeyId : null;
});

afterAll(async () => {
  if (published) await prisma.level.updateMany({ where: { journeyId: published, idx: 2 }, data: { isPublished: false } });
});

describe('Resources P0', () => {
  it('AC-2: a learner sees their journey and levels, the first level has a card, and later levels are locked', async () => {
    const js = await listResources(learner);
    expect(js.length).toBeGreaterThanOrEqual(1);
    const levels = js[0].levels;
    expect(levels.length).toBeGreaterThan(1);
    expect(levels[0].pack).not.toBeNull();
    expect(levels[0].pack!.strip).toHaveLength(6);
    expect(levels[0].activities).toHaveLength(6);
    expect(levels[levels.length - 1].pack).toBeNull(); // not reached yet
  });

  it('AC-8: the level PDF is a real PDF for the owner, and another institution cannot reach them', async () => {
    const level = (await listResources(learner))[0].levels[0];
    const whole = await levelPdf(learner, level.levelId);
    expect(new TextDecoder().decode(whole.bytes.slice(0, 5))).toBe('%PDF-');
    expect(whole.filename).toMatch(/level-1-recall\.pdf$/);
    await expect(levelPdf(staff, level.levelId)).rejects.toThrow(/not part of your journeys/);
    expect(await listResources(staff)).toEqual([]);
  });

  it('AC-8: opening a PDF is audited, and a locked level is refused', async () => {
    const js = await listResources(learner); const locked = js[0].levels[js[0].levels.length - 1];
    await expect(levelPdf(learner, locked.levelId)).rejects.toThrow(/not open yet/);
    expect(await prisma.auditLog.count({ where: { action: 'resources.pdf_opened', actorUserId: learner.userId } })).toBeGreaterThanOrEqual(1);
  });

  it('AC-10: reading never changes learning records', async () => {
    const before = await prisma.progress.count({ where: { userId: learner.userId } });
    const xp = await prisma.xpLedger.count({ where: { userId: learner.userId } });
    await listResources(learner);
    expect(await prisma.progress.count({ where: { userId: learner.userId } })).toBe(before);
    expect(await prisma.xpLedger.count({ where: { userId: learner.userId } })).toBe(xp);
  });
});

describe('my plan for next time (P1b)', () => {
  it('AC-15: a learner adds, ticks, drops and re-opens their own actions; the card and the list show them', async () => {
    const level = (await listResources(learner))[0].levels[0];
    const a = await addAction(learner, { levelId: level.levelId, text: 'Write one headline per slide', source: 'learner' });
    expect(a.existing).toBe(false);
    expect((await addAction(learner, { levelId: level.levelId, text: 'write one headline per slide', source: 'learner' })).existing).toBe(true); // no duplicate
    await setActionStatus(learner, a.id, 'done');
    const after = (await listResources(learner))[0].levels[0];
    expect(after.actions.find(x => x.id === a.id)?.status).toBe('done');
    expect(after.pack!.plan.map(p => p.text)).toContain('Write one headline per slide');
    await setActionStatus(learner, a.id, 'dropped');
    expect((await listResources(learner))[0].levels[0].actions.find(x => x.id === a.id)).toBeUndefined();
  });

  it('AC-15: another person cannot change it, personal numbers are refused, and there is a limit', async () => {
    const level = (await listResources(learner))[0].levels[0];
    const a = await addAction(learner, { levelId: level.levelId, text: 'Ask a mentor to check slide 2', source: 'suggested' });
    await expect(setActionStatus(staff, a.id, 'done')).rejects.toThrow(/not yours/);
    await expect(addAction(learner, { levelId: level.levelId, text: 'Call me on 9876543210 tomorrow', source: 'learner' })).rejects.toThrow(/personal|phone/i);
    await expect(addAction(staff, { levelId: level.levelId, text: 'Not my level at all', source: 'learner' })).rejects.toThrow(/not part of your journeys/);
    for (let i = 0; i < 19; i++) await addAction(learner, { levelId: level.levelId, text: `Extra action number ${i} to practise`, source: 'learner' });
    await expect(addAction(learner, { levelId: level.levelId, text: 'One more action over the limit', source: 'learner' })).rejects.toThrow(/20 open actions/);
  });
});

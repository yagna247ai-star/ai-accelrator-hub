/** Integration (Postgres): confirming, overruling, flagging and replacing screenshot proof (docs/PROOF_CONFIRM_SPEC.md). The AI is mocked. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { AppError } from '@/lib/server/errors';
import { _resetRateLimits } from '@/lib/server/http';
import { langchainProvider } from '@/lib/ai/providers/langchain';
import { register } from '@/lib/domain/account';
import { completeActivity, completeStep, guidedStepsOf, levelState } from '@/lib/domain/journey';
import { decideProof, proofChecks } from '@/lib/domain/proofConfirm';
import { uploadFile } from '@/lib/domain/files';
import { totalXp } from '@/lib/domain/xp';
import { makePng } from './helpers/png';

const fail = async (p: Promise<unknown>): Promise<AppError> => { try { await p; } catch (e) { return e as AppError; } throw new Error('expected a rejection'); };
const RUN = Date.now().toString(36); let seed = 40;
const ai = langchainProvider as Required<typeof langchainProvider>;
const says = (text: string) => vi.spyOn(ai, 'vision').mockResolvedValue({ text, tokensIn: 0, tokensOut: 0, model: 'mock', refused: false });

describe('screenshot proof confirmation (integration)', () => {
  let me: Ctx, staff: Ctx, code = '', day = 0, i = -1;
  const shot = async () => (await uploadFile(me, { filename: 's.png', mime: 'image/png', bytes: makePng(1280, 720, seed++) }, { entityType: 'level_evidence', entityId: code })).id;
  beforeAll(async () => {
    const email = `proof.${RUN}@example.test`;
    await register({ name: 'Proof Learner', email, password: 'Guidedxx@1234', birthYear: new Date().getFullYear() - 22, journeySlug: 'da-bfsi-easy', acceptTerms: true } as never);
    const m = await prisma.membership.findFirstOrThrow({ where: { user: { email } }, include: { role: true, tenant: true } });
    me = { userId: m.userId, email, name: 'Proof Learner', tenantId: m.tenantId, tenantSlug: m.tenant.slug, tenantName: m.tenant.name, role: m.role.code as Ctx['role'], cohortId: m.cohortId, superAdmin: false };
    const other = await prisma.user.findFirstOrThrow({ where: { id: { not: me.userId } } });
    staff = { ...me, userId: other.id, email: other.email, name: 'Staff', role: 'reviewer' as Ctx['role'] };
    // The first day of this course with a screenshot step; everything before it is opened directly.
    const e = await prisma.enrollment.findFirstOrThrow({ where: { userId: me.userId, state: 'active' } });
    const pages = await prisma.content.findMany({ where: { kind: 'md', level: { journeyId: e.journeyId } }, orderBy: { position: 'asc' }, include: { level: true } });
    const page = pages.find(p => guidedStepsOf(p.payload)?.some(s => s.check.kind === 'screenshot'))!;
    code = page.level.code; day = page.position; i = guidedStepsOf(page.payload)!.findIndex(s => s.check.kind === 'screenshot');
    await prisma.progress.upsert({ where: { enrollmentId_levelId: { enrollmentId: e.id, levelId: page.levelId } }, update: { state: 'available' }, create: { tenantId: e.tenantId, enrollmentId: e.id, levelId: page.levelId, userId: me.userId, state: 'available', unlockedAt: new Date() } });
    for (let k = 0; k < i; k++) await completeStep(me, code, day, k, { skip: true });
  });
  beforeEach(() => { _resetRateLimits(); vi.spyOn(langchainProvider, 'configured').mockReturnValue(true); });
  afterAll(() => { vi.restoreAllMocks(); });

  it('a wrong screenshot is refused with the reason; confirming alone cannot skip the check', async () => {
    says('{"shows":"no","feedback":"This is a photo of a cat."}');
    const e = await fail(completeStep(me, code, day, i, { fileId: await shot(), confirmed: true }));
    expect(e.status).toBe(422); expect(e.code).toBe('PROOF_MISMATCH'); expect(e.message).toMatch(/photo of a cat/);
    expect(await proofChecks(staff)).toEqual([]);
  });

  it('the learner overrules it: points once, no second AI call, and staff see it', async () => {
    const call = says('{"shows":"no","feedback":"This looks like another app."}');
    const id = await shot();
    expect((await fail(completeStep(me, code, day, i, { fileId: id }))).code).toBe('PROOF_MISMATCH');
    call.mockClear();
    const r = await completeStep(me, code, day, i, { fileId: id, confirmed: true });
    expect(r.xp).toBe(5); expect(call).not.toHaveBeenCalled();
    expect(await proofChecks(staff)).toMatchObject([{ fileId: id, source: 'learner', reason: 'This looks like another app.', level: code }]);
    expect(await proofChecks({ ...staff, userId: me.userId })).toEqual([]); // never your own
  });

  it('staff ask for a new one, the learner is told, and replacing it adds no points', async () => {
    const [item] = await proofChecks(staff);
    expect((await fail(decideProof(staff, item.fileId, { ok: false, note: '' }))).status).toBe(400);
    expect((await fail(decideProof(me, item.fileId, { ok: true }))).status).toBe(403);
    await decideProof(staff, item.fileId, { ok: false, note: 'Show the whole Excel window, please.' });
    expect(await proofChecks(staff)).toEqual([]);
    expect((await fail(decideProof(staff, item.fileId, { ok: true }))).status).toBe(409);
    const n = await prisma.notification.findFirstOrThrow({ where: { userId: me.userId, template: 'proof_new_screenshot' } });
    expect(n.payload).toContain(`/levels/${code}/days/${day}`);
    says('{"shows":"yes","feedback":""}');
    const before = await totalXp(me.tenantId, me.userId); const id = await shot();
    expect((await completeStep(me, code, day, i, { fileId: id })).xp).toBe(0);
    expect(await totalXp(me.tenantId, me.userId)).toBe(before);
    const row = await prisma.dayProgress.findFirstOrThrow({ where: { userId: me.userId, day } });
    expect(row.steps).toContain(id); expect(row.steps).not.toContain(item.fileId);
    expect(await proofChecks(staff)).toEqual([]);
  });

  it('an unclear image and an AI outage are accepted but listed; a replaced one leaves the list', async () => {
    says('{"shows":"unsure","feedback":"Too small to read."}');
    await completeStep(me, code, day, i, { fileId: await shot() });
    expect((await proofChecks(staff)).map(x => x.source)).toEqual(['unsure']);
    vi.spyOn(ai, 'vision').mockRejectedValue(new Error('quota'));
    await completeStep(me, code, day, i, { fileId: await shot() });
    expect((await proofChecks(staff)).map(x => x.source)).toEqual(['unchecked']);
  });

  it('another learner’s image cannot be overruled, and other institutions see nothing', async () => {
    const png = makePng(1280, 720, 999);
    await prisma.file.create({ data: { tenantId: me.tenantId, ownerId: staff.userId, s3Key: `x/${RUN}`, mime: 'image/png', sha256: (await import('@/lib/domain/imageProof')).sha256(png) } });
    const f = await uploadFile(me, { filename: 'c.png', mime: 'image/png', bytes: png }, { entityType: 'level_evidence', entityId: code });
    expect((await fail(completeStep(me, code, day, i, { fileId: f.id, confirmed: true }))).message).toMatch(/another learner/);
    expect(await proofChecks({ ...staff, tenantId: 'other' })).toEqual([]);
  });

  it('the module screenshot activity follows the same rules', async () => {
    const acts = await prisma.activity.findMany({ where: { level: { code, tenantId: me.tenantId } }, orderBy: { idx: 'asc' } });
    const act = acts.find(a => JSON.parse(a.config || '{}').kind === 'screenshot');
    if (!act) return;
    const st = await levelState(me, code); if (st.locked) throw new Error('locked');
    for (const a of acts.filter(a => a.idx < act.idx)) await prisma.activityProgress.upsert({ where: { progressId_activityId: { progressId: st.progress.id, activityId: a.id } }, update: { state: 'completed' }, create: { progressId: st.progress.id, activityId: a.id, userId: me.userId, enrollmentId: st.progress.enrollmentId, state: 'completed' } });
    const checklist = JSON.parse(act.config!).checklist.map(() => true);
    says('{"shows":"no","feedback":"A wallpaper."}');
    const id = await shot();
    expect((await fail(completeActivity(me, code, act.idx, { fileId: id, checklist }))).code).toBe('PROOF_MISMATCH');
    await completeActivity(me, code, act.idx, { fileId: id, checklist, confirmed: true });
    expect((await proofChecks(staff))[0]).toMatchObject({ fileId: id, source: 'learner' });
  });
});

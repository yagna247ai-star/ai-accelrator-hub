/**
 * Learning engine: six-activity framework (§9), competence-gated unlocking (§6), server-side grading.
 * Every read and write is scoped to ctx.tenantId and ctx.userId.
 */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { AppError, badRequest, conflict, forbidden, notFound } from '@/lib/server/errors';
import { audit, notify } from '@/lib/server/audit';
import { notEnrolled } from './enrolmentErrors';
import { awardXp } from './xp';
import { touchStreak } from './streak';
import { evaluateBadges } from './badges';
import { awardTierBadge } from './capabilityPlacement';
import { resolveConfig } from './personalise';
import { personaOf } from './profile';
import { createHash } from 'crypto';
import { readTable, validateDataset, DatasetError, type DatasetReport, type DatasetSchema } from './daDomains/datasetCheck';
import { checkAll, checkAnswer, judgeAnswers } from './answerQuality';
import { normaliseShareUrl } from './linkHealthCore';
import { proofLinkProblem, linkUsedByOthers, linkPrivateProblem, reusedShot, checkShot } from './proofRelevance';
import { PROOF_MISMATCH, type FlagSource, type ShotVerdict } from './proofConfirmCore';
import { flagProof, recordRejection, rejectionFor, type ProofPlace } from './proofConfirm';
import { fileBytes } from './files';
import { doText, validateStep, stepPoints, stepsFinished, learnerStep, type GuidedStep, type StepState } from './guidedSteps';
import { DAY_XP, dayStepsFrom, finished, levelComplete, moveOnMessage } from './levelFlowRules';

/* ---------- config helpers ---------- */
type AnyCfg = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export const parseCfg = (s: string | null | undefined): AnyCfg => { try { return s ? JSON.parse(s) : {}; } catch { return {}; } };

/** Remove answer keys and explanations before sending config to the browser. */
export function publicConfig(cfg: AnyCfg): AnyCfg {
  const strip = (q: AnyCfg) => { const { answer, why, correct, ...rest } = q; void answer; void why; void correct; return rest; };
  const out: AnyCfg = { ...cfg };
  if (out.check) out.check = strip(out.check);
  if (Array.isArray(out.quiz)) out.quiz = out.quiz.map(strip);
  if (Array.isArray(out.questions)) out.questions = out.questions.map(strip);
  if (Array.isArray(out.scenarios)) out.scenarios = out.scenarios.map(strip);
  return out;
}

const tokens = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9ऀ-෿]+/).filter(w => w.length > 2));
const similarity = (a: string, b: string) => { const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return 0; let i = 0; A.forEach(t => { if (B.has(t)) i++; }); return i / (A.size + B.size - i); };
const PII = [/\b[6-9]\d{9}\b/, /\b[\w.+-]+@[\w-]+\.[\w.]+\b/, /\b\d{4}\s?\d{4}\s?\d{4}\b/]; // Indian mobile, email, 12-digit ID-like numbers

/** Accept only public https URLs (no credentials, no private hosts). Reviewers open these, so treat them as untrusted. */
export function safePublicUrl(raw: string): string | null {
  let u: URL; try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^(\d+\.){3}\d+$/.test(h) || h.includes(':') || !h.includes('.')) return null;
  return u.toString();
}

/* ---------- state ---------- */
export async function getEnrollment(ctx: Ctx) {
  const e = await prisma.enrollment.findFirst({ where: { tenantId: ctx.tenantId, userId: ctx.userId, state: { in: ['active', 'completed'] } }, orderBy: [{ state: 'asc' }, { updatedAt: 'desc' }], include: { journey: true, cohort: true } });
  if (!e) throw notEnrolled();
  return e;
}

export async function journeyOverview(ctx: Ctx) {
  const e = await getEnrollment(ctx);
  const levels = await prisma.level.findMany({ where: { tenantId: ctx.tenantId, journeyId: e.journeyId }, orderBy: { idx: 'asc' }, include: { stage: true } });
  const progress = await prisma.progress.findMany({ where: { tenantId: ctx.tenantId, enrollmentId: e.id } });
  const byLevel = new Map(progress.map(p => [p.levelId, p]));
  return { enrollment: e, levels: levels.map(l => ({ id: l.id, idx: l.idx, code: l.code, title: l.title, summary: l.summary, description: l.description, xp: l.xpReward, published: l.isPublished, stage: l.stage ? { idx: l.stage.idx, title: l.stage.title } : null, state: byLevel.get(l.id)?.state || 'locked' })) };
}

export async function levelState(ctx: Ctx, code: string) {
  const e = await getEnrollment(ctx);
  const level = await prisma.level.findFirst({ where: { tenantId: ctx.tenantId, journeyId: e.journeyId, code }, include: { activities: { orderBy: { idx: 'asc' } }, stage: true } });
  if (!level) throw notFound('Level not found.');
  const progress = await prisma.progress.findUnique({ where: { enrollmentId_levelId: { enrollmentId: e.id, levelId: level.id } }, include: { activityProgress: true, bossProgress: true, submissions: { orderBy: { submittedAt: 'desc' }, include: { reviews: { orderBy: { reviewedAt: 'desc' }, include: { reviewer: { select: { name: true } } } } } } } });
  if (!progress || progress.state === 'locked') return { level, locked: true as const };
  const ap = new Map(progress.activityProgress.map(a => [a.activityId, a]));
  const persona = await personaOf(ctx.tenantId, ctx.userId);
  const latest = progress.submissions[0] || null;
  const acts = level.activities.map((a, i) => {
    // Skipping counts as finishing: the next activity opens, and the skipped one can still be done later for its points.
    const rec = ap.get(a.id); const prevDone = i === 0 || finished(ap.get(level.activities[i - 1].id)?.state);
    let state: string = rec?.state === 'completed' ? 'completed' : rec?.state === 'skipped' ? 'skipped' : prevDone ? 'available' : 'locked';
    if (a.idx === 6 && !finished(state) && latest) state = latest.state === 'needs_changes' ? 'needs_changes' : latest.state === 'pending' ? 'in_review' : state;
    if (a.idx === 5 && latest?.state === 'needs_changes') state = 'available';
    const cfg = resolveConfig(parseCfg(a.config), persona);
    return { id: a.id, idx: a.idx, code: a.code, title: a.title, xp: a.xpReward, state, config: publicConfig(cfg), data: rec?.data ? JSON.parse(rec.data) : null, authored: cfg.kind && cfg.kind !== 'unauthored' };
  });
  const boss = progress.bossProgress;
  const days = await levelDays(level.id, e.id);
  const complete = levelComplete({ activities: level.activities.map(a => ({ idx: a.idx, state: ap.get(a.id)?.state })), bossAttempts: boss?.attempts ?? 0, days });
  const next = complete ? await prisma.level.findFirst({ where: { journeyId: level.journeyId, idx: level.idx + 1 }, select: { code: true, title: true } }) : null;
  const total = level.xpReward + days.reduce((n, x) => n + x.points, 0);
  const completion = { complete, earned: progress.xpEarned, total, next, message: complete ? moveOnMessage(progress.xpEarned, total, next?.title ?? null) : null };
  return { level, locked: false as const, persona, progress, activities: acts, latest, days, completion, boss: boss ? { attempts: boss.attempts, max: boss.maxAttempts, result: boss.harnessResult ? JSON.parse(boss.harnessResult) : null } : { attempts: 0, max: 3, result: null } };
}

async function loadForWrite(ctx: Ctx, code: string, idx: number) {
  if (ctx.role !== 'learner' && ctx.role !== 'team_lead') throw forbidden('Only learners can complete activities.');
  const st = await levelState(ctx, code);
  if (st.locked) throw forbidden('This level is locked.');
  const act = st.activities.find(a => a.idx === idx); if (!act) throw notFound('Activity not found.');
  if (!act.authored) throw conflict('This activity has not been published yet.');
  if (act.state === 'locked') throw forbidden('Finish the previous activity first.');
  const raw = await prisma.activity.findUniqueOrThrow({ where: { id: act.id } });
  return { st, act, cfg: resolveConfig(parseCfg(raw.config), st.persona) };
}

async function markComplete(ctx: Ctx, st: Extract<Awaited<ReturnType<typeof levelState>>, { locked: false }>, act: { id: string; idx: number; xp: number; code: string }, data: unknown) {
  const r = await markCompleteTx(ctx, st, act, data);
  const advanced = await advanceIfComplete(ctx.tenantId, st.progress.id);
  return { ...r, advanced };
}
async function markCompleteTx(ctx: Ctx, st: Extract<Awaited<ReturnType<typeof levelState>>, { locked: false }>, act: { id: string; idx: number; xp: number; code: string }, data: unknown) {
  return prisma.$transaction(async tx => {
    const already = await tx.activityProgress.findUnique({ where: { progressId_activityId: { progressId: st.progress.id, activityId: act.id } } });
    const first = already?.state !== 'completed';
    await tx.activityProgress.upsert({ where: { progressId_activityId: { progressId: st.progress.id, activityId: act.id } }, update: { state: 'completed', data: JSON.stringify(data), ...(first ? { completedAt: new Date(), xpEarned: act.xp } : {}) }, create: { progressId: st.progress.id, activityId: act.id, userId: ctx.userId, enrollmentId: st.progress.enrollmentId, state: 'completed', xpEarned: act.xp, completedAt: new Date(), data: JSON.stringify(data) } });
    let xp = 0, streak = false;
    if (first && act.xp > 0) {
      const r = await awardXp(tx, { tenantId: ctx.tenantId, userId: ctx.userId, amount: act.xp, source: 'activity_complete', idempotencyKey: `act:${st.progress.id}:${act.id}`, levelId: st.level.id, activityId: act.id, metadata: { code: act.code } });
      xp = r.amount;
      if (r.awarded) await tx.progress.update({ where: { id: st.progress.id }, data: { xpEarned: { increment: xp }, state: st.progress.state === 'available' ? 'in_progress' : undefined } });
      streak = (await touchStreak(tx, ctx.tenantId, ctx.userId)).changed;
      await evaluateBadges(tx, ctx.tenantId, ctx.userId);
    }
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'activity.completed', resourceType: 'Activity', resourceId: act.id, after: { code: act.code, xp } });
    return { xp, first, streak };
  });
}

/* ---------- activities 1–4: server grading ---------- */
export async function completeActivity(ctx: Ctx, code: string, idx: number, payload: AnyCfg) {
  if (idx === 5 || idx === 6) throw badRequest('Use the proof or boss endpoints for activities 5 and 6.');
  const { st, act, cfg } = await loadForWrite(ctx, code, idx);
  if (st.locked) throw forbidden();

  if (cfg.kind === 'briefing') {
    const choice = Number(payload.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice >= cfg.check.options.length) throw badRequest('Choose an answer.');
    // A wrong choice does not complete the briefing: the learner thinks again. The reason is shown only once it is right.
    if (choice !== cfg.check.answer) return { passed: false, correct: false, xp: 0 };
    const r = await markComplete(ctx, st, act, { choice });
    return { ...r, passed: true, correct: true, why: cfg.check.why };
  }
  if (cfg.kind === 'learn') {
    const answers: unknown[] = Array.isArray(payload.answers) ? payload.answers : [];
    if (answers.length !== cfg.quiz.length) throw badRequest(`Answer all ${cfg.quiz.length} questions.`);
    const wrong = cfg.quiz.map((q: AnyCfg, i: number) => (Number(answers[i]) === q.answer ? -1 : i)).filter((i: number) => i >= 0);
    const score = Math.round(((cfg.quiz.length - wrong.length) / cfg.quiz.length) * 100);
    if (score < cfg.passPct) return { passed: false, score, wrong, xp: 0 };
    const r = await markComplete(ctx, st, act, { score, wrong }); // docs/RESOURCES_MODULE_SPEC.md P1: the questions missed are kept so the Recall Card can name them
    return { passed: true, score, wrong, ...r };
  }
  if (cfg.kind === 'explore') {
    if (payload.attested !== true) throw badRequest('Confirm that you opened the repository.');
    const answers: unknown[] = Array.isArray(payload.answers) ? payload.answers : [];
    if (answers.length !== cfg.questions.length) throw badRequest('Answer every question.');
    const right = cfg.questions.filter((q: AnyCfg, i: number) => Number(answers[i]) === q.answer).length;
    const wrong = cfg.questions.map((q: AnyCfg, i: number) => (Number(answers[i]) === q.answer ? -1 : i)).filter((i: number) => i >= 0);
    if (right < cfg.passMin) return { passed: false, right, wrong, xp: 0 };
    const r = await markComplete(ctx, st, act, { right, attested: true, wrong });
    return { passed: true, right, wrong, ...r };
  }
  if (cfg.kind === 'build') {
    const errors: Record<string, string> = {};
    const f = (payload.fields || {}) as Record<string, string>;
    // Quality, not length: a real, relevant answer in the learner's own words (no word counts).
    Object.assign(errors, checkAll(cfg.fields.map((fld: AnyCfg) => ({ key: fld.key, text: f[fld.key], topic: fld.label, hint: fld.hint, depth: 'detail' as const }))));
    if (!cfg.tools.includes(payload.tool)) errors.tool = 'Choose the AI tool you used.';
    const its = (Array.isArray(payload.iterations) ? payload.iterations : []) as { prompt?: string; output?: string; change?: string }[];
    const rules = cfg.iterationRules;
    for (let i = 0; i < cfg.iterations; i++) {
      const it = its[i] || {};
      Object.assign(errors, checkAll([
        { key: `it${i}.prompt`, text: it.prompt, topic: 'the prompt you gave the AI tool' },
        { key: `it${i}.output`, text: it.output, topic: 'what the AI returned' },
        ...(i > 0 ? [{ key: `it${i}.change`, text: it.change, topic: 'what you changed in the prompt, and why' }] : []),
      ]));
      if (i > 0 && it.prompt && its[i - 1]?.prompt && similarity(it.prompt, its[i - 1].prompt!) > rules.maxSimilarity) errors[`it${i}.prompt`] = `Prompt ${i + 1} is almost the same as prompt ${i}. Change it meaningfully.`;
    }
    const all = [...Object.values(f), ...its.flatMap(x => [x.prompt, x.output, x.change])].join(' ');
    if (PII.some(re => re.test(all))) errors.pii = 'Remove phone numbers, email addresses or ID numbers before saving.';
    if (!Object.keys(errors).length) Object.assign(errors, await judgeAnswers(cfg.fields.map((fld: AnyCfg) => ({ key: fld.key, topic: fld.label, text: String(f[fld.key]) })), `${st.level.title}: ${st.level.summary ?? ''}`));
    if (Object.keys(errors).length) throw badRequest('Your brief needs a few fixes.', errors);
    const brief = { tool: payload.tool, fields: Object.fromEntries(cfg.fields.map((x: AnyCfg) => [x.key, String(f[x.key]).trim()])), iterations: its.slice(0, cfg.iterations).map(x => ({ prompt: String(x.prompt).trim(), output: String(x.output).trim(), change: String(x.change || '').trim() })) };
    return markComplete(ctx, st, act, { brief, savedAt: new Date().toISOString() });
  }
  if (cfg.kind === 'screenshot') {
    // Evidence screenshot (domain journeys): the learner's own image, uploaded for this step, big enough to read.
    const fileId = typeof payload.fileId === 'string' ? payload.fileId : '';
    const f = fileId ? await prisma.file.findFirst({ where: { id: fileId, tenantId: ctx.tenantId, ownerId: ctx.userId } }) : null;
    if (!f || !f.mime.startsWith('image/')) throw badRequest('Upload your screenshot (PNG, JPG or WebP) first.', { fileId: 'Upload your own screenshot for this step.' });
    if (f.avStatus === 'infected') throw badRequest('That file failed the security check. Upload a different screenshot.');
    if (f.entityType !== 'level_evidence' || f.entityId !== code) throw badRequest('Upload the screenshot from this step’s page.', { fileId: 'Upload it here, on this step.' });
    const minW = Number(cfg.minWidth) || 800, minH = Number(cfg.minHeight) || 450;
    if ((f.width ?? 0) < minW || (f.height ?? 0) < minH) throw badRequest(`The screenshot is too small to read (${f.width ?? '?'}×${f.height ?? '?'}). Use at least ${minW}×${minH} pixels.`, { fileId: 'Too small to read.' });
    const ticks = Array.isArray(payload.checklist) ? payload.checklist : [];
    if (ticks.length !== cfg.checklist.length || !ticks.every((x: unknown) => x === true)) throw badRequest('Confirm every item in the checklist.', { checklist: 'Tick every item.' });
    const at: ProofPlace = { level: code, place: `act:${idx}`, title: act.title };
    const flag = await checkProofShot(ctx, f, `${act.title}. It should show: ${(Array.isArray(cfg.shows) ? cfg.shows : []).join('; ')}`, at, payload.confirmed === true);
    const r = await markComplete(ctx, st, act, { fileId: f.id, width: f.width, height: f.height, submittedAt: new Date().toISOString() });
    await flagShot(ctx, f.id, at, flag);
    return r;
  }
  if (cfg.kind === 'dataset') throw badRequest('Upload your CSV or Excel file to the dataset check.');
  throw badRequest('Unsupported activity.');
}

/* ---------- dataset check (domain journeys): validate an uploaded CSV/XLSX in memory, never store it ---------- */
export async function checkDataset(ctx: Ctx, code: string, idx: number, filename: string, bytes: Buffer): Promise<{ passed: boolean; report?: DatasetReport; error?: string; xp?: number; first?: boolean }> {
  const { st, act, cfg } = await loadForWrite(ctx, code, idx);
  if (st.locked) throw forbidden();
  if (cfg.kind !== 'dataset') throw badRequest('This step does not take a dataset.');
  let report: DatasetReport;
  try {
    report = validateDataset(readTable(bytes, filename), cfg.schema as DatasetSchema);
  } catch (e) {
    if (e instanceof DatasetError) return { passed: false, error: e.message };
    throw e;
  }
  if (!report.passed) return { passed: false, report };
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const r = await markComplete(ctx, st, act, { dataset: cfg.schema.name, filename: filename.slice(0, 120), sha256, rows: report.rows, columns: report.columns, checkedAt: new Date().toISOString() });
  return { passed: true, report, xp: r.xp, first: r.first };
}

/* ---------- activity 5: proof ---------- */
/** After proof or boss is saved, decide the review by template if both are in. Never fails the learner's save. */
async function runAutoReview(tenantId: string, progressId: string) {
  try {
    const m = await import('./autoReview');
    await m.autoReviewSubmission(tenantId, progressId);
  } catch (e) {
    console.error('auto-review failed', e);
  }
}

export async function submitProof(ctx: Ctx, code: string, p: { evidenceUrl: string; demoUrl?: string; reflection: string; checklist: boolean[] }) {
  const { st, act, cfg } = await loadForWrite(ctx, code, 5);
  if (st.locked) throw forbidden();
  if (st.latest && (st.latest.state === 'pending' || st.latest.state === 'approved')) throw conflict(st.latest.state === 'approved' ? 'This level is already approved.' : 'Your proof is already waiting for review.');
  const errors: Record<string, string> = {};
  const evidence = safePublicUrl(normaliseShareUrl(p.evidenceUrl || '')); if (!evidence) errors.evidenceUrl = 'Use a public https link (Google Docs, Notion, GitHub…).';
  const demo = p.demoUrl ? safePublicUrl(normaliseShareUrl(p.demoUrl)) : null; if (p.demoUrl && !demo) errors.demoUrl = 'Demo link must be a public https URL.';
  // Irrelevant links are rejected straight away: not a place work is kept, a home page, or someone else's proof.
  if (evidence) { const why = proofLinkProblem(evidence); if (why) errors.evidenceUrl = why; else if (await linkUsedByOthers(ctx, evidence)) errors.evidenceUrl = 'Another learner already handed in this link. Link to your own work.'; else { const priv = await linkPrivateProblem(evidence); if (priv) errors.evidenceUrl = priv; } }
  if (demo) { const why = proofLinkProblem(demo); if (why) errors.demoUrl = why; }
  const refl = checkAnswer(p.reflection, { topic: 'what you did, what surprised you, and what you learned', depth: 'detail' });
  if (!refl.ok) errors.reflection = refl.reason!;
  if (!Array.isArray(p.checklist) || p.checklist.length !== cfg.checklist.length || !p.checklist.every(Boolean)) errors.checklist = 'Confirm every item in the checklist.';
  if (PII.some(re => re.test(p.reflection || ''))) errors.reflection = 'Remove phone numbers, email addresses or ID numbers.';
  if (!Object.keys(errors).length) Object.assign(errors, await judgeAnswers([{ key: 'reflection', topic: 'Reflect on what you did in this level, what surprised you, and what you learned', text: p.reflection }], `${st.level.title}: ${st.level.summary ?? ''}`));
  if (Object.keys(errors).length) throw badRequest('Your proof needs a few fixes.', errors);
  const brief = st.activities.find(a => a.idx === 4)?.data?.brief || null;
  const attempt = st.progress.submissions.length + 1;
  const out = await prisma.$transaction(async tx => {
    const sub = await tx.submission.create({ data: { tenantId: ctx.tenantId, userId: ctx.userId, progressId: st.progress.id, type: 'link', url: evidence, deployedUrl: demo, reflectionMd: p.reflection.trim(), state: 'pending', metadata: JSON.stringify({ attempt, brief, checklist: p.checklist }) } });
    await tx.activityProgress.upsert({ where: { progressId_activityId: { progressId: st.progress.id, activityId: act.id } }, update: { state: 'completed', data: JSON.stringify({ submissionId: sub.id }) }, create: { progressId: st.progress.id, activityId: act.id, userId: ctx.userId, enrollmentId: st.progress.enrollmentId, state: 'completed', xpEarned: act.xp, completedAt: new Date(), data: JSON.stringify({ submissionId: sub.id }) } });
    const xp = await awardXp(tx, { tenantId: ctx.tenantId, userId: ctx.userId, amount: act.xp, source: 'proof_submitted', idempotencyKey: `act:${st.progress.id}:${act.id}`, levelId: st.level.id, activityId: act.id });
    await tx.progress.update({ where: { id: st.progress.id }, data: { state: 'submitted', attempts: { increment: 1 }, ...(xp.awarded ? { xpEarned: { increment: xp.amount } } : {}) } });
    await touchStreak(tx, ctx.tenantId, ctx.userId);
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'submission.created', resourceType: 'Submission', resourceId: sub.id, after: { attempt, level: code } });
    await notify(tx, ctx.tenantId, ctx.userId, 'submission_received', { title: 'Proof received', body: `Attempt ${attempt} is in. It is reviewed automatically as soon as your Boss challenge is done.`, href: `/levels/${code}?a=6`, tone: 'info' });
    // No reviewer notification: the automated reviewer decides (docs/AUTO_REVIEW_ONLY_SPEC.md). People are asked only on escalation.
    return { submissionId: sub.id, attempt, xp: xp.amount };
  });
  await runAutoReview(ctx.tenantId, st.progress.id);
  const advanced = await advanceIfComplete(ctx.tenantId, st.progress.id);
  return { ...out, advanced };
}

/* ---------- activity 6: boss ---------- */
export async function runBoss(ctx: Ctx, code: string, answers: { choice: number; why: string }[]) {
  const { st, cfg } = await loadForWrite(ctx, code, 6);
  if (st.locked) throw forbidden();
  if (st.latest?.state === 'approved') throw conflict('This level is already approved.');
  if (!Array.isArray(answers) || answers.length !== cfg.scenarios.length) throw badRequest(`Answer all ${cfg.scenarios.length} scenarios.`);
  const results = cfg.scenarios.map((s: AnyCfg, i: number) => {
    const a = answers[i] || { choice: -1, why: '' };
    const choiceOk = (s.correct as number[]).includes(Number(a.choice));
    const why = checkAnswer(a.why, { topic: `why this is the right move: ${s.s}` });
    return { pass: choiceOk && why.ok, reason: !choiceOk ? 'Not the best tool for this situation.' : !why.ok ? why.reason! : 'Correct.' };
  });
  const passed = results.filter((r: { pass: boolean }) => r.pass).length;
  const out = await prisma.$transaction(async tx => {
    const bp = await tx.bossChallengeProgress.upsert({ where: { progressId: st.progress.id }, update: {}, create: { progressId: st.progress.id, state: 'in_progress', maxAttempts: cfg.attempts } });
    if (bp.attempts >= bp.maxAttempts) throw conflict('No attempts left. Your best result has been shared with your reviewer.');
    const prev = bp.harnessResult ? JSON.parse(bp.harnessResult) : { best: 0 };
    const best = Math.max(prev.best || 0, passed);
    await tx.bossChallengeProgress.update({ where: { id: bp.id }, data: { attempts: { increment: 1 }, state: best >= 4 ? 'passed' : 'in_progress', passed: best >= 4, harnessResult: JSON.stringify({ best, total: cfg.scenarios.length, last: passed, answers }) } });
    await touchStreak(tx, ctx.tenantId, ctx.userId);
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'boss.attempt', resourceType: 'BossChallengeProgress', resourceId: bp.id, after: { passed, attempt: bp.attempts + 1 } });
    return { passed, total: cfg.scenarios.length, best, attemptsLeft: bp.maxAttempts - bp.attempts - 1, results };
  });
  await runAutoReview(ctx.tenantId, st.progress.id);
  const advanced = await advanceIfComplete(ctx.tenantId, st.progress.id);
  return { ...out, advanced };
}

/* ---------- free progression: skip, day pages, and opening the next level ---------- */

/** The day pages of a level and the learner's state on each: open | done | skipped. */
export async function levelDays(levelId: string, enrollmentId: string) {
  const [pages, rows] = await Promise.all([
    prisma.content.findMany({ where: { levelId, kind: 'md' }, select: { position: true, title: true, payload: true }, orderBy: { position: 'asc' } }),
    prisma.dayProgress.findMany({ where: { enrollmentId, levelId }, select: { day: true, state: true, xpEarned: true } }),
  ]);
  const by = new Map(rows.map(r => [r.day, r]));
  return pages.map(p => {
    const steps = guidedStepsOf(p.payload);
    return { day: p.position, title: p.title ?? `Day ${p.position}`, state: by.get(p.position)?.state ?? 'open', xp: by.get(p.position)?.xpEarned ?? 0, points: steps ? steps.reduce((n, x) => n + stepPoints(x), 0) : DAY_XP, stepCount: steps?.length ?? 0 };
  });
}

/**
 * Open the next level once every activity and day of this one is done or skipped. Review never blocks this.
 * Idempotent: safe to call after every save. Never resets a level the learner has already opened.
 */
export async function advanceIfComplete(tenantId: string, progressId: string): Promise<{ next: string | null; message: string; earned: number; total: number; nextTitle: string | null } | null> {
  const p = await prisma.progress.findUnique({ where: { id: progressId }, include: { level: { include: { activities: { select: { id: true, idx: true } } } }, activityProgress: { select: { activityId: true, state: true } }, bossProgress: { select: { attempts: true } } } });
  if (!p) return null;
  const st = new Map(p.activityProgress.map(a => [a.activityId, a.state]));
  const days = await levelDays(p.levelId, p.enrollmentId);
  if (!levelComplete({ activities: p.level.activities.map(a => ({ idx: a.idx, state: st.get(a.id) })), bossAttempts: p.bossProgress?.attempts ?? 0, days })) return null;
  const next = await prisma.level.findFirst({ where: { tenantId, journeyId: p.level.journeyId, idx: p.level.idx + 1 } });
  const total = p.level.xpReward + days.reduce((n, x) => n + x.points, 0);
  const message = moveOnMessage(p.xpEarned, total, next?.title ?? null);
  const opened = await prisma.$transaction(async tx => {
    // docs/CAPABILITY_PLACEMENT_SPEC.md AC-12: the advanced tier's gold badge, once, at the level's first completion.
    if (!p.completedAt) { await tx.progress.update({ where: { id: p.id }, data: { completedAt: new Date() } }); await awardTierBadge(tx, tenantId, p.userId, p.levelId); }
    if (!next) return false;
    const cur = await tx.progress.findUnique({ where: { enrollmentId_levelId: { enrollmentId: p.enrollmentId, levelId: next.id } }, select: { state: true } });
    if (cur && cur.state !== 'locked') return false;
    await tx.progress.upsert({ where: { enrollmentId_levelId: { enrollmentId: p.enrollmentId, levelId: next.id } }, update: { state: 'available', unlockedAt: new Date() }, create: { tenantId, enrollmentId: p.enrollmentId, levelId: next.id, userId: p.userId, state: 'available', unlockedAt: new Date() } });
    await tx.unlockEvent.create({ data: { tenantId, userId: p.userId, levelId: next.id, reason: 'level_completed' } });
    await tx.enrollment.updateMany({ where: { id: p.enrollmentId, currentLevelIdx: { lt: next.idx } }, data: { currentLevelIdx: next.idx } });
    await audit(tx, { tenantId, actorUserId: p.userId, action: 'level.unlocked', resourceType: 'Level', resourceId: next.id, after: { idx: next.idx, earned: p.xpEarned, total, by: 'completion' } });
    await notify(tx, tenantId, p.userId, 'level_completed', { title: `${p.level.title} complete: ${p.xpEarned} of ${total} points`, body: message, href: `/levels/${next.code}`, tone: 'ok' });
    return true;
  });
  return { next: opened && next ? next.code : null, message, earned: p.xpEarned, total, nextTitle: next?.title ?? null };
}

/** Skip an activity for now: no points, the next activity opens, and it can still be done later for its points. */
export async function skipActivity(ctx: Ctx, code: string, idx: number) {
  const { st, act } = await loadForWrite(ctx, code, idx);
  if (st.locked) throw forbidden();
  if (act.state === 'completed') throw conflict('This activity is already done.');
  if (idx === 5 && st.latest && (st.latest.state === 'pending' || st.latest.state === 'approved')) throw conflict('Your proof is already submitted.');
  await prisma.$transaction(async tx => {
    await tx.activityProgress.upsert({ where: { progressId_activityId: { progressId: st.progress.id, activityId: act.id } }, update: { state: 'skipped' }, create: { progressId: st.progress.id, activityId: act.id, userId: ctx.userId, enrollmentId: st.progress.enrollmentId, state: 'skipped', xpEarned: 0 } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'activity.skipped', resourceType: 'Activity', resourceId: act.id, after: { code: act.code, level: code } });
  });
  const advanced = await advanceIfComplete(ctx.tenantId, st.progress.id);
  return { skipped: true, advanced };
}

async function loadDay(ctx: Ctx, code: string, day: number) {
  if (ctx.role !== 'learner' && ctx.role !== 'team_lead') throw forbidden('Only learners can complete days.');
  if (!Number.isInteger(day) || day < 1 || day > 400) throw badRequest('Unknown day.');
  const st = await levelState(ctx, code);
  if (st.locked) throw forbidden('This level is locked.');
  const page = await prisma.content.findFirst({ where: { levelId: st.level.id, kind: 'md', position: day } });
  if (!page) throw notFound(`Day ${day} is not in this level.`);
  const prev = await prisma.dayProgress.findUnique({ where: { enrollmentId_levelId_day: { enrollmentId: st.progress.enrollmentId, levelId: st.level.id, day } } });
  return { st, page, prev };
}

/** Mark a day done: every step ticked and one screenshot of the learner's own work. Earns DAY_XP once. */
export async function completeDay(ctx: Ctx, code: string, day: number, p: { steps?: unknown; fileId?: unknown; confirmed?: boolean }) {
  const { st, page, prev } = await loadDay(ctx, code, day);
  if (guidedStepsOf(page.payload)) throw badRequest('This day is done step by step: complete or skip each step.');
  const steps = dayStepsFrom(String(parseCfg(page.payload).body || ''));
  const ticks = Array.isArray(p.steps) ? p.steps : [];
  if (steps.length && (ticks.length !== steps.length || !ticks.every(x => x === true))) throw badRequest('Tick every step you completed.', { steps: 'Tick every step, or skip the day.' });
  const at: ProofPlace = { level: code, place: `day:${day}`, title: page.title ?? `Day ${day}` };
  const f = await verifyShot(ctx, code, p.fileId, `${at.title}: the learner's own work for this day${steps.length ? `. The day's steps, any of which may be shown: ${steps.join('; ').slice(0, 1500)}` : ''}`, at, p.confirmed === true);
  const first = prev?.state !== 'done';
  const xp = await prisma.$transaction(async tx => {
    await tx.dayProgress.upsert({ where: { enrollmentId_levelId_day: { enrollmentId: st.progress.enrollmentId, levelId: st.level.id, day } }, update: { state: 'done', steps: JSON.stringify(ticks), fileId: f.id, ...(first ? { completedAt: new Date() } : {}) }, create: { tenantId: ctx.tenantId, enrollmentId: st.progress.enrollmentId, levelId: st.level.id, userId: ctx.userId, day, state: 'done', steps: JSON.stringify(ticks), fileId: f.id, completedAt: new Date() } });
    let amount = 0;
    if (first) {
      const r = await awardXp(tx, { tenantId: ctx.tenantId, userId: ctx.userId, amount: DAY_XP, source: 'day_complete', idempotencyKey: `day:${st.progress.id}:${day}`, levelId: st.level.id, metadata: { day } });
      if (r.awarded) {
        amount = r.amount;
        await tx.dayProgress.update({ where: { enrollmentId_levelId_day: { enrollmentId: st.progress.enrollmentId, levelId: st.level.id, day } }, data: { xpEarned: amount } });
        await tx.progress.update({ where: { id: st.progress.id }, data: { xpEarned: { increment: amount }, state: st.progress.state === 'available' ? 'in_progress' : undefined } });
      }
      await touchStreak(tx, ctx.tenantId, ctx.userId);
    }
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'day.completed', resourceType: 'Level', resourceId: st.level.id, after: { day, fileId: f.id, xp: amount } });
    return amount;
  });
  await flagShot(ctx, f.id, at, f.flag);
  const advanced = await advanceIfComplete(ctx.tenantId, st.progress.id);
  return { done: true, xp, first, advanced };
}

/** Skip a day for now: no points. It can still be completed later for its points. */
export async function skipDay(ctx: Ctx, code: string, day: number) {
  const { st, prev } = await loadDay(ctx, code, day);
  if (prev?.state === 'done') throw conflict('This day is already done.');
  await prisma.$transaction(async tx => {
    await tx.dayProgress.upsert({ where: { enrollmentId_levelId_day: { enrollmentId: st.progress.enrollmentId, levelId: st.level.id, day } }, update: { state: 'skipped' }, create: { tenantId: ctx.tenantId, enrollmentId: st.progress.enrollmentId, levelId: st.level.id, userId: ctx.userId, day, state: 'skipped' } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'day.skipped', resourceType: 'Level', resourceId: st.level.id, after: { day } });
  });
  const advanced = await advanceIfComplete(ctx.tenantId, st.progress.id);
  return { skipped: true, advanced };
}

/** The learner's own screenshot, uploaded on this level, readable. */
async function verifyShot(ctx: Ctx, code: string, fileIdRaw: unknown, what: string, at: ProofPlace, confirmed: boolean) {
  const fileId = typeof fileIdRaw === 'string' ? fileIdRaw : '';
  const f = fileId ? await prisma.file.findFirst({ where: { id: fileId, tenantId: ctx.tenantId, ownerId: ctx.userId } }) : null;
  if (!f || !f.mime.startsWith('image/')) throw badRequest('Upload a screenshot of your work (PNG, JPG or WebP).', { fileId: 'Upload your screenshot.' });
  if (f.avStatus === 'infected') throw badRequest('That file failed the security check. Upload a different screenshot.');
  if (f.entityType !== 'level_evidence' || f.entityId !== code) throw badRequest('Upload the screenshot from this page.', { fileId: 'Upload it here.' });
  if ((f.width ?? 0) < 640 || (f.height ?? 0) < 360) throw badRequest(`The screenshot is too small to read (${f.width ?? '?'}×${f.height ?? '?'}). Use at least 640×360 pixels.`, { fileId: 'Too small to read.' });
  return { id: f.id, flag: await checkProofShot(ctx, f, what, at, confirmed) };
}

/**
 * Someone else's image, or one already used for another step, is always refused. When the AI says the image does not show
 * this work, the learner may overrule it (confirmed) after seeing the image and the reason. Returns what staff should
 * look at, if anything; the caller saves the proof first, then flags it (docs/PROOF_CONFIRM_SPEC.md).
 */
async function checkProofShot(ctx: Ctx, f: { id: string; sha256: string | null; mime: string; s3Key: string; bucket: string }, what: string, at: ProofPlace, confirmed: boolean): Promise<ShotFlag> {
  const reused = await reusedShot(ctx, f);
  if (reused) throw badRequest(reused, { fileId: reused });
  if (confirmed) {
    const reason = await rejectionFor(ctx, f.id, at);
    if (reason !== null) return { source: 'learner', reason };
  }
  const bytes = await fileBytes(f).catch(() => null);
  const v: ShotVerdict = bytes ? await checkShot(bytes, f.mime, what) : { kind: 'unchecked' };
  if (v.kind === 'mismatch') {
    await recordRejection(ctx, f.id, at, v.feedback);
    throw new AppError(422, PROOF_MISMATCH, `This screenshot does not look like your work for this step. ${v.feedback}`.trim(), { proofId: f.id });
  }
  if (v.kind === 'unsure') return { source: 'unsure', reason: v.feedback };
  return v.kind === 'unchecked' ? { source: 'unchecked', reason: '' } : null;
}
type ShotFlag = { source: FlagSource; reason: string } | null;
/** After the proof is saved. A failure here never undoes the learner's save. */
async function flagShot(ctx: Ctx, fileId: string, at: ProofPlace, flag: ShotFlag) {
  if (flag) await flagProof(ctx, fileId, at, flag.source, flag.reason).catch(e => console.error('proof flag failed', e));
}

/* ---------- guided steps: concept → do → check → points, one step at a time ---------- */

export const guidedStepsOf = (payload: string | null | undefined): GuidedStep[] | null => {
  const s = parseCfg(payload).steps;
  return Array.isArray(s) && s.length ? (s as GuidedStep[]) : null;
};
const statesOf = (raw: string | null | undefined): (StepState | null)[] => { const v = parseCfg(raw); return Array.isArray(v) ? v : []; };

/** Steps of a guided day and this learner's progress on each. */
export async function guidedDay(ctx: Ctx, code: string, day: number) {
  const { page, prev } = await loadDay(ctx, code, day);
  const steps = guidedStepsOf(page.payload);
  if (!steps) return null;
  return { steps: steps.map(learnerStep), states: statesOf(prev?.steps), dayState: prev?.state ?? 'open' };
}

/** Do one step: checked against its rule, points awarded once. The day is done when every step is done or skipped. */
export async function completeStep(ctx: Ctx, code: string, day: number, i: number, input: { answer?: unknown; paste?: unknown; fileId?: unknown; skip?: boolean; confirmed?: boolean }) {
  const { st, page, prev } = await loadDay(ctx, code, day);
  const steps = guidedStepsOf(page.payload);
  if (!steps) throw badRequest('This day has no guided steps.');
  if (!Number.isInteger(i) || i < 0 || i >= steps.length) throw badRequest('Unknown step.');
  // A day skipped as a whole: every step counts as skipped, so doing one later never re-opens the day.
  const saved = statesOf(prev?.steps).filter(x => x && typeof x === 'object');
  // A day finished before it had steps stays done: every step counts as done, and its points were already given.
  const states: (StepState | null)[] = prev?.state === 'skipped' && !saved.length ? steps.map(() => ({ s: 'skipped' as const, xp: 0, at: '' }))
    : prev?.state === 'done' && !saved.length ? steps.map(() => ({ s: 'done' as const, xp: 0, at: '' })) : statesOf(prev?.steps);
  const firstOpen = steps.findIndex((_, k) => !states[k]);
  // A finished screenshot step takes a better screenshot; its points and state stay as they are.
  const replacing = states[i]?.s === 'done' && steps[i].check.kind === 'screenshot' && !input.skip && !!input.fileId;
  if (states[i]?.s === 'done' && !replacing) throw conflict('This step is already done.');
  if (!replacing && firstOpen !== -1 && i > firstOpen) throw forbidden('Finish or skip the earlier steps first.');
  const step = steps[i];
  let fileId: string | undefined; let flag: ShotFlag = null;
  const at: ProofPlace = { level: code, place: `step:${day}:${i}`, title: `Day ${day}, ${step.title}` };
  if (!input.skip) {
    if (step.check.kind === 'screenshot') ({ id: fileId, flag } = await verifyShot(ctx, code, input.fileId, `${step.title}: ${step.check.prompt}. ${step.do.map(doText).join(' ')}`, at, input.confirmed === true));
    const r = validateStep(step, { answer: typeof input.answer === 'string' ? input.answer : undefined, paste: typeof input.paste === 'string' ? input.paste : undefined, fileOk: !!fileId });
    if (!r.ok) throw badRequest(r.reason, { step: r.reason });
  }
  if (replacing && fileId) {
    const next = states.map((s, k) => (k === i && s ? { ...s, fileId } : s));
    await prisma.$transaction(async tx => {
      await tx.dayProgress.update({ where: { enrollmentId_levelId_day: { enrollmentId: st.progress.enrollmentId, levelId: st.level.id, day } }, data: { steps: JSON.stringify(next) } });
      await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'step.proof_replaced', resourceType: 'Level', resourceId: st.level.id, after: { day, step: i, fileId } });
    });
    await flagShot(ctx, fileId, at, flag);
    return { xp: 0, dayDone: prev?.state === 'done', fileId, advanced: null };
  }
  const pts = input.skip ? 0 : stepPoints(step);
  const out = await prisma.$transaction(async tx => {
    let xp = 0;
    if (pts) {
      const a = await awardXp(tx, { tenantId: ctx.tenantId, userId: ctx.userId, amount: pts, source: 'step_complete', idempotencyKey: `step:${st.progress.id}:${day}:${i}`, levelId: st.level.id, metadata: { day, step: i } });
      if (a.awarded) { xp = a.amount; await tx.progress.update({ where: { id: st.progress.id }, data: { xpEarned: { increment: xp }, state: st.progress.state === 'available' ? 'in_progress' : undefined } }); }
      await touchStreak(tx, ctx.tenantId, ctx.userId);
    }
    const next = [...states]; while (next.length < steps.length) next.push(null);
    next[i] = { s: input.skip ? 'skipped' : 'done', xp, at: new Date().toISOString(), ...(typeof input.answer === 'string' ? { answer: input.answer.slice(0, 4000) } : {}), ...(typeof input.paste === 'string' ? { paste: input.paste.slice(0, 4000) } : {}), ...(fileId ? { fileId } : {}) };
    const allDone = stepsFinished(steps, next);
    const anyDone = next.some(x => x?.s === 'done');
    const state = allDone ? (anyDone ? 'done' : 'skipped') : 'in_progress';
    const where = { enrollmentId_levelId_day: { enrollmentId: st.progress.enrollmentId, levelId: st.level.id, day } };
    await tx.dayProgress.upsert({ where, update: { state, steps: JSON.stringify(next), xpEarned: { increment: xp }, ...(allDone ? { completedAt: new Date() } : {}) }, create: { tenantId: ctx.tenantId, enrollmentId: st.progress.enrollmentId, levelId: st.level.id, userId: ctx.userId, day, state, steps: JSON.stringify(next), xpEarned: xp, completedAt: allDone ? new Date() : null } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: input.skip ? 'step.skipped' : 'step.completed', resourceType: 'Level', resourceId: st.level.id, after: { day, step: i, xp } });
    return { xp, dayDone: allDone };
  });
  if (fileId) await flagShot(ctx, fileId, at, flag);
  const advanced = out.dayDone ? await advanceIfComplete(ctx.tenantId, st.progress.id) : null;
  return { ...out, fileId, advanced };
}

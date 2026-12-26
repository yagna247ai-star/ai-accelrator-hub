/**
 * Season path (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md): the learner's Levels, activities and cards, card progress with
 * points given once, reset, batches, and the staff template/editor. Rules live in seasonPathCore.ts.
 * The path is stored in hackathon_seasons.configJson under "path"; the weekly schedule, task status and visibility
 * come from hackathonSeason.ts, so a path never changes who can see a season or when a week opens.
 */
import { guestScope, isGuest } from './hackathonGuestCore';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, conflict, forbidden, notFound } from '@/lib/server/errors';
import { audit } from '@/lib/server/audit';
import { appUrl } from '@/lib/server/mail';
import { awardXp } from './xp';
import { langchainProvider } from '@/lib/ai/providers/langchain';
import { learnerSeason } from './hackathonSeason';
import { parseSeason, seasonSchedule, seasonVisible, audienceOf, type SeasonConfig } from './hackathonSeasonCore';
import { randomBytes } from 'node:crypto';
import {
  parseTemplateFile, templateMetaSchema, activityTotal, flatSteps, flowCounts, parseValues, mergeValues, askAnswers, aiValues, generatePrompt, proofRules, proofPrompt, proofVerdict, istDayStart, withinTime, PROOF_AI_MS, fillShown, keysIn, PROOF_TRIES_PER_DAY, PROOF_PASS, type Values, customTemplateCode, templateTaskSchema, type TemplateTask,
  activityKey, checkPath, flatCards, markRead, parseSeen, pathSchema, seasonXpKey, shortDay, longDay, orderBatches, stageCounts, firstUnread, taskDone,
  type SeasonPath, type PathProblem,
} from './seasonPathCore';
import { PATH_TEMPLATES, pathTemplate } from './seasonPathTemplates';
import { nicheExample } from './nicheExamples';

const staff = (ctx: Ctx) => hasPerm(ctx, 'cohort:manage');

function rawConfig(json: string | null | undefined): Record<string, unknown> {
  try { const v = JSON.parse(json ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

/** The stored path, or null when there is none or it no longer passes the schema. */
export function readPath(configJson: string | null | undefined): SeasonPath | null {
  const r = pathSchema.safeParse(rawConfig(configJson).path);
  return r.success ? r.data : null;
}

const problemFields = (ps: PathProblem[]) => Object.fromEntries(ps.slice(0, 40).map((p, i) => [`problem${i + 1}`, `${p.where}: ${p.message}`]));

async function viewerCohorts(ctx: Ctx) {
  const es = await prisma.enrollment.findMany({ where: { tenantId: ctx.tenantId, userId: ctx.userId, state: { in: ['active', 'completed'] } }, select: { cohortId: true } });
  return [...new Set([ctx.cohortId, ...es.map(e => e.cohortId)].filter((x): x is string => !!x))];
}

/** The season row with its path, if the viewer may see it (same rule as learnerSeason, AC-10 of the season spec). */
async function visibleSeason(ctx: Ctx, hackathonId: string) {
  const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: ctx.tenantId, ...guestScope(ctx) }, include: { season: true } });
  if (!h?.season) return null;
  const audience = audienceOf(h.season.configJson);
  if (!seasonVisible({ tenantId: h.season.tenantId, cohortId: h.cohortId, publishedAt: h.season.publishedAt, audience, hackathonId: h.id }, { tenantId: ctx.tenantId, guestOf: isGuest(ctx) ? [h.id] : undefined, cohortIds: audience === 'everyone' ? [] : await viewerCohorts(ctx), staff: staff(ctx) })) return null;
  const path = readPath(h.season.configJson);
  if (!path) return null;
  return { h, season: h.season, path };
}

const levelHref = (slug: string, week: number) => `/hackathons/${slug}?level=${week}`;
const activityHref = (slug: string, week: number, key: string) => `/hackathons/${slug}/levels/${week}/activities/${key}`;

/** AC-1, AC-2, AC-6: the learner's Level view: every Level with its state and date, and each activity with progress. */
export async function learnerPath(ctx: Ctx, hackathonId: string, now = new Date()) {
  const v = await visibleSeason(ctx, hackathonId);
  if (!v) return null;
  const s = await learnerSeason(ctx, hackathonId, now);
  if (!s) return null;
  const config = parseSeason(JSON.parse(v.season.configJson)) as SeasonConfig;
  const sched = seasonSchedule(config);
  const rows = await prisma.seasonActivityProgress.findMany({ where: { seasonId: v.season.id, userId: ctx.userId }, select: { activityKey: true, seen: true, completedAt: true, xp: true } });
  const byKey = new Map(rows.map(r => [r.activityKey, r]));
  const levels = v.path.levels.slice().sort((a, b) => a.week - b.week).map(l => {
    const wk = s.weeks.find(w => w.week === l.week);
    const sw = sched.weeks.find(w => w.week === l.week);
    const state = l.week === 0 ? (s ? 'open' : 'locked') : wk?.state ?? 'locked';
    const activities = l.activities.map((a, i) => {
      const p = byKey.get(activityKey(l.week, a.key));
      const total = activityTotal(a);
      const read = a.kind !== 'task' ? parseSeen(p?.seen).filter(x => x < total).length : 0;
      const taskStatus = a.kind === 'task' ? wk?.task?.status ?? null : null;
      return {
        n: i + 1, key: a.key, title: a.title, kind: a.kind, minutes: a.minutes, points: a.points, youGet: a.youGet,
        cards: total, read,
        done: a.kind !== 'task' ? !!p?.completedAt : taskDone(taskStatus),
        taskStatus,
        href: a.kind === 'task' ? wk?.task?.href ?? null : activityHref(v.h.slug, l.week, a.key),
      };
    });
    return {
      week: l.week, title: l.title, subtitle: l.subtitle, state,
      date: sw?.live ? shortDay(sw.live.at) : sw ? shortDay(sw.opensAt) : '',
      opensLabel: wk?.opensLabel ?? '', dueLabel: wk?.dueLabel ?? '',
      live: wk?.live ?? null,
      words: l.words, getReady: l.getReady, classHours: l.classHours, agenda: l.agenda,
      activities,
      minutes: l.activities.reduce((n, a) => n + a.minutes, 0),
      done: activities.filter(a => a.done).length,
      notesHref: `/hackathons/${v.h.slug}/levels/${l.week}/notes`,
      href: levelHref(v.h.slug, l.week),
    };
  });
  return {
    seasonId: v.season.id, hackathon: { id: v.h.id, slug: v.h.slug, title: v.h.title },
    name: v.path.name || v.h.title, template: v.path.template, draft: s.draft, staff: staff(ctx),
    current: s.current, demoDay: s.demoDay, levels,
    batches: await batchesFor(ctx, v.season.id, v.path.template),
  };
}

/** AC-12: other runs ("batches") of the same template the viewer can see, newest first. */
async function batchesFor(ctx: Ctx, currentSeasonId: string, template: string) {
  const isStaff = staff(ctx);
  const cohortIds = isStaff ? null : await viewerCohorts(ctx);
  const rows = await prisma.hackathonSeason.findMany({
    // Open seasons (HACKATHON_OPEN_SEASON_SPEC) are listed for every member; the stored JSON is compact, so the key reads exactly so.
    where: { tenantId: ctx.tenantId, ...(isStaff ? {} : { publishedAt: { not: null }, OR: [{ hackathon: { cohortId: { in: cohortIds ?? [] } } }, { configJson: { contains: '"audience":"everyone"' } }] }) },
    select: { id: true, configJson: true, publishedAt: true, hackathon: { select: { slug: true, title: true, cohort: { select: { name: true } } } } },
    take: 50,
  });
  const list = rows.flatMap(r => {
    const p = readPath(r.configJson);
    if (!p || p.template !== template) return [];
    let startsAt: Date;
    try { startsAt = seasonSchedule(parseSeason(JSON.parse(r.configJson))).weeks.find(w => w.week === 1)?.opensAt ?? new Date(0); } catch { return []; }
    return [{ id: r.id, slug: r.hackathon.slug, label: `${r.hackathon.cohort?.name ?? r.hackathon.title} · ${longDay(startsAt)}`, startsAt, draft: !r.publishedAt }];
  });
  return orderBatches(list, currentSeasonId).map(({ startsAt: _s, ...b }) => b); // eslint-disable-line @typescript-eslint/no-unused-vars
}

/** Find one Level and activity, refusing a locked Level unless the viewer is staff (AC-9). */
async function locate(ctx: Ctx, hackathonId: string, week: number, key: string, now: Date) {
  const v = await visibleSeason(ctx, hackathonId);
  if (!v) throw notFound('Season not found.');
  const level = v.path.levels.find(l => l.week === week);
  const activity = level?.activities.find(a => a.key === key);
  if (!level || !activity) throw notFound('Activity not found.');
  const s = await learnerSeason(ctx, hackathonId, now);
  const state = week === 0 ? (s ? 'open' : 'locked') : s?.weeks.find(w => w.week === week)?.state ?? 'locked';
  if (state === 'locked' && !staff(ctx)) throw forbidden(`Level ${week} is not open yet.`);
  return { ...v, level, activity, state, s };
}

/** The steps of a steps activity, with the participant's values filled in, and each proof step's last try (AC-2, AC-7). */
async function stepsView(ctx: Ctx, seasonId: string, week: number, activity: Located['activity'], values: Values, now: Date) {
  if (activity.kind !== 'steps') return null;
  const flat = flatSteps(activity);
  const aKey = activityKey(week, activity.key);
  const proofs = await prisma.seasonStepProof.findMany({ where: { seasonId, userId: ctx.userId, activityKey: aKey }, orderBy: { createdAt: 'desc' }, take: 200 });
  const dayStart = istDayStart(now);
  const used = (keys: string[]) => keys.filter(k => values[k]?.trim()).map(k => ({ key: k, value: values[k] }));
  return {
    values,
    items: flat.map(f => {
      const st = f.step;
      const last = proofs.find(p => p.step === f.index);
      const fb = last ? (() => { try { return JSON.parse(last.feedbackJson) as { summary?: string; fixes?: string[] }; } catch { return {}; } })() : null;
      return {
        index: f.index, stage: f.stage, stageName: f.stageName, inStage: f.inStage, stageSteps: f.stageSteps, kind: st.kind,
        title: fillShown(st.title, values), body: fillShown(st.body ?? '', values), takeaway: fillShown(st.takeaway ?? '', values), code: fillShown(st.code ?? '', values),
        fromEarlier: used(keysIn(JSON.stringify(st))),
        instructions: st.kind === 'do' ? st.instructions.map(x => fillShown(x, values)) : [],
        link: st.kind === 'do' ? st.link ?? null : null,
        prompt: st.kind === 'prompt' ? fillShown(st.prompt, values) : '',
        // AC-13: the unfilled prompt, so the screen can preview it with a worked example before the participant picks one.
        promptRaw: st.kind === 'prompt' ? st.prompt : '',
        items: st.kind === 'check' ? st.items.map(x => fillShown(x, values)) : [],
        fields: st.kind === 'ask' ? st.fields.map(x => ({ ...x, value: values[x.key] ?? '' })) : [],
        outputs: st.kind === 'generate' ? st.outputs.map(o => ({ ...o, value: values[o.key] ?? '' })) : [],
        proof: st.kind === 'proof' ? {
          proofKind: st.proofKind, checklist: st.checklist.map(x => fillShown(x, values)), example: fillShown(st.example ?? '', values), hosts: st.hosts,
          last: last ? { content: last.content, score: last.score, passed: last.passed, checkedBy: last.checkedBy, summary: fb?.summary ?? '', fixes: fb?.fixes ?? [] } : null,
          triesLeft: Math.max(0, PROOF_TRIES_PER_DAY - proofs.filter(p => p.step === f.index && p.createdAt >= dayStart).length),
          passMark: PROOF_PASS,
        } : null,
      };
    }),
  };
}

/** AC-3: the activity page: header, stages, cards, where the learner left off, and the next/previous activity. */
export async function activityView(ctx: Ctx, hackathonId: string, week: number, key: string, now = new Date()) {
  const { h, season, path, level, activity, state } = await locate(ctx, hackathonId, week, key, now);
  const row = await prisma.seasonActivityProgress.findUnique({ where: { seasonId_userId_activityKey: { seasonId: season.id, userId: ctx.userId, activityKey: activityKey(week, key) } } });
  const cards = flatCards(activity);
  const total = activityTotal(activity);
  const seen = parseSeen(row?.seen).filter(x => x < total);
  const idx = level.activities.findIndex(a => a.key === key);
  const nav = (a: (typeof level.activities)[number] | undefined) => (a ? { title: a.title, href: a.kind !== 'task' ? activityHref(h.slug, week, a.key) : levelHref(h.slug, week) } : null);
  const values = await valuesOf(season.id, ctx.userId);
  const steps = await stepsView(ctx, season.id, week, activity, values, now);
  return {
    hackathon: { id: h.id, slug: h.slug, title: h.title }, seasonName: path.name || h.title, state,
    level: { week: level.week, title: level.title, href: levelHref(h.slug, week), activities: level.activities.length },
    activity: {
      n: idx + 1, key: activity.key, title: activity.title, kind: activity.kind, minutes: activity.minutes, points: activity.points,
      purpose: activity.purpose ? fillShown(activity.purpose, values) : activity.purpose, whatYouDo: activity.whatYouDo, youLeaveWith: activity.youLeaveWith.map(x => fillShown(x, values)),
      whereYouAre: activity.whereYouAre ? fillShown(activity.whereYouAre, values) : '', referenceUrl: activity.referenceUrl ?? null, nextUp: activity.nextUp ? fillShown(activity.nextUp, values) : '',
    },
    steps,
    cards: cards.map(c => ({ index: c.index, stage: c.stage, stageName: c.stageName, inStage: c.inStage, stageCards: c.stageCards, title: c.card.title, body: c.card.body, whatItIs: c.card.whatItIs ?? null })),
    stages: activity.kind === 'steps' ? flowCounts(activity, seen) : stageCounts(activity, seen),
    seen, start: firstUnread(seen, total),
    completed: !!row?.completedAt, xp: row?.xp ?? 0,
    prev: nav(level.activities[idx - 1]), next: nav(level.activities[idx + 1]),
  };
}

/** AC-3, AC-4: mark a card read; on the last card the activity completes and its points are given once. */
type Located = Awaited<ReturnType<typeof locate>>;
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Mark one card or step done; on the last one the activity completes and its points are given once (AC-3, AC-4, AC-8). */
async function markDone(tx: Tx, ctx: Ctx, l: Located, index: number, now: Date) {
  const total = activityTotal(l.activity);
  const aKey = activityKey(l.level.week, l.activity.key);
  const where = { seasonId_userId_activityKey: { seasonId: l.season.id, userId: ctx.userId, activityKey: aKey } };
  const row = await tx.seasonActivityProgress.upsert({ where, update: {}, create: { tenantId: ctx.tenantId, seasonId: l.season.id, userId: ctx.userId, activityKey: aKey } });
  const r = markRead(parseSeen(row.seen), index, total);
  const finishing = r.complete && !row.completedAt;
  let awarded = 0;
  // Points only while the Level is open for a learner: staff previews and closed weeks never award.
  if (finishing && row.xp === 0 && l.activity.points > 0 && l.state === 'open' && !staff(ctx)) {
    const a = await awardXp(tx, { tenantId: ctx.tenantId, userId: ctx.userId, amount: l.activity.points, source: 'season_activity', idempotencyKey: seasonXpKey(l.season.id, aKey, ctx.userId), metadata: { seasonId: l.season.id, activityKey: aKey } });
    awarded = a.amount;
  }
  await tx.seasonActivityProgress.update({ where: { id: row.id }, data: { seen: JSON.stringify(r.seen), ...(finishing ? { completedAt: now } : {}), ...(awarded ? { xp: awarded } : {}) } });
  return { seen: r.seen, complete: r.complete, awarded };
}

/** A step of a steps activity, or a 400. */
function stepAt(l: Located, index: number) {
  if (l.activity.kind !== 'steps') throw badRequest('This activity has no steps.');
  const f = flatSteps(l.activity)[index];
  if (!Number.isInteger(index) || !f) throw badRequest('That step is not in this activity.');
  return f.step;
}

/** AC-3: mark a card read, or a read, do, prompt or check step done (a check step needs every item ticked). */
export async function readCard(ctx: Ctx, hackathonId: string, input: { level: number; key: string; card: number; checked?: number }, now = new Date()) {
  const l = await locate(ctx, hackathonId, input.level, input.key, now);
  if (l.activity.kind === 'task') throw badRequest('This activity is a build task; submit it on its task page.');
  const total = activityTotal(l.activity);
  if (!Number.isInteger(input.card) || input.card < 0 || input.card >= total) throw badRequest(l.activity.kind === 'cards' ? 'That card is not in this activity.' : 'That step is not in this activity.');
  if (l.activity.kind === 'steps') {
    const step = stepAt(l, input.card);
    if (step.kind === 'ask' || step.kind === 'generate') throw badRequest('Save your answers to finish this step.');
    if (step.kind === 'proof') throw badRequest('Send your proof to finish this step.');
    if (step.kind === 'check' && input.checked !== step.items.length) throw badRequest('Tick every item first.');
  }
  return prisma.$transaction(tx => markDone(tx, ctx, l, input.card, now));
}

async function valuesOf(seasonId: string, userId: string) {
  const r = await prisma.seasonLearnerValues.findUnique({ where: { seasonId_userId: { seasonId, userId } } });
  return parseValues(r?.valuesJson);
}

async function storeValues(tx: Tx, ctx: Ctx, seasonId: string, add: Values) {
  const row = await tx.seasonLearnerValues.findUnique({ where: { seasonId_userId: { seasonId, userId: ctx.userId } } });
  const m = mergeValues(parseValues(row?.valuesJson), add);
  if (!m.values) throw badRequest(m.problem ?? 'Those values cannot be saved.');
  const valuesJson = JSON.stringify(m.values);
  await tx.seasonLearnerValues.upsert({ where: { seasonId_userId: { seasonId, userId: ctx.userId } }, update: { valuesJson }, create: { tenantId: ctx.tenantId, seasonId, userId: ctx.userId, valuesJson } });
  return m.values;
}

/** AC-4: save an ask step's answers, or the (edited) outputs of a generate step; the step is then done. */
export async function saveValues(ctx: Ctx, hackathonId: string, input: { level: number; key: string; step: number; values: Record<string, unknown> }, now = new Date()) {
  const l = await locate(ctx, hackathonId, input.level, input.key, now);
  const step = stepAt(l, input.step);
  let add: Values;
  if (step.kind === 'ask') {
    const r = askAnswers(step, input.values);
    if (!r.answers) throw badRequest('A few answers are missing.', Object.fromEntries(r.problems.map((p, i) => [`problem${i + 1}`, p])));
    add = r.answers;
  } else if (step.kind === 'generate') {
    add = {};
    for (const o of step.outputs) {
      const v = typeof input.values[o.key] === 'string' ? (input.values[o.key] as string).trim() : '';
      if (!v) throw badRequest(`${o.label}: please fill this in.`);
      add[o.key] = v;
    }
  } else if (step.kind === 'prompt') {
    // AC-13: on any prompt step, a participant with no niche yet can make a worked micro-niche theirs. The step is not marked done.
    const ex = nicheExample(typeof input.values.example === 'string' ? input.values.example : '');
    if (!ex) throw badRequest('Pick one of the example niches.');
    const have = await valuesOf(l.season.id, ctx.userId);
    if (have.niche?.trim()) throw conflict('You already have a niche. Change it in Week 0 → Find your niche.');
    add = { ...ex.values, ...(have.city?.trim() ? {} : { city: ex.city }) };
    const aKey = activityKey(l.level.week, l.activity.key);
    const row = await prisma.seasonActivityProgress.findUnique({ where: { seasonId_userId_activityKey: { seasonId: l.season.id, userId: ctx.userId, activityKey: aKey } } });
    const values = await prisma.$transaction(tx => storeValues(tx, ctx, l.season.id, add));
    return { values, seen: parseSeen(row?.seen), complete: Boolean(row?.completedAt), awarded: 0 };
  } else throw badRequest('This step does not take answers.');
  return prisma.$transaction(async tx => {
    const values = await storeValues(tx, ctx, l.season.id, add);
    const done = await markDone(tx, ctx, l, input.step, now);
    return { values, ...done };
  });
}

/** AC-5: the AI fills a generate step's outputs from the participant's values. Without AI it returns manual and saves nothing. */
export async function generateStep(ctx: Ctx, hackathonId: string, input: { level: number; key: string; step: number }, now = new Date()) {
  const l = await locate(ctx, hackathonId, input.level, input.key, now);
  const step = stepAt(l, input.step);
  if (step.kind !== 'generate') throw badRequest('This step does not generate anything.');
  if (!langchainProvider.configured()) return { manual: true as const };
  const p = generatePrompt(step, await valuesOf(l.season.id, ctx.userId));
  let out: Values | null = null;
  const reply = await withinTime(langchainProvider.chat('season-generate', p.system, [{ role: 'user', content: p.user }]).catch(e => { console.error('season generate failed', e instanceof Error ? e.message : e); return null; }), PROOF_AI_MS);
  if (reply) out = aiValues(reply.text, step.outputs);
  if (!out) return { manual: true as const };
  return prisma.$transaction(async tx => {
    const values = await storeValues(tx, ctx, l.season.id, out!);
    const done = await markDone(tx, ctx, l, input.step, now);
    return { manual: false as const, generated: out!, values, ...done };
  });
}

/** AC-6, AC-7: check a proof (rules, then AI when configured), store the try, and finish the step when it passes. */
export async function submitProof(ctx: Ctx, hackathonId: string, input: { level: number; key: string; step: number; content: string }, now = new Date()) {
  const l = await locate(ctx, hackathonId, input.level, input.key, now);
  const step = stepAt(l, input.step);
  if (step.kind !== 'proof') throw badRequest('This step does not take a proof.');
  const content = input.content.trim().slice(0, 8000);
  const aKey = activityKey(l.level.week, l.activity.key);
  const tries = await prisma.seasonStepProof.count({ where: { seasonId: l.season.id, userId: ctx.userId, activityKey: aKey, step: input.step, createdAt: { gte: istDayStart(now) } } });
  if (tries >= PROOF_TRIES_PER_DAY) throw conflict(`You have used all ${PROOF_TRIES_PER_DAY} tries for this step today. Try again tomorrow, or ask your mentor.`);
  const ruleFixes = proofRules(step, content);
  let score: number | null = null, passed = false, fixes = ruleFixes, summary = '', checkedBy: 'rules' | 'ai' = 'rules';
  if (!ruleFixes.length) {
    if (langchainProvider.configured()) {
      const p = proofPrompt(step, await valuesOf(l.season.id, ctx.userId), content);
      // AC-15: never keep the learner waiting past the time budget; a slow or failed AI check falls back to the rules.
      const reply = await withinTime(langchainProvider.chat('season-proof', p.system, [{ role: 'user', content: p.user }]).catch(e => { console.error('season proof check failed', e instanceof Error ? e.message : e); return 'failed' as const; }), PROOF_AI_MS);
      const v = reply && reply !== 'failed' ? proofVerdict(reply.text) : null;
      if (v) { checkedBy = 'ai'; score = v.score; passed = v.score >= PROOF_PASS; fixes = passed ? [] : v.fixes; summary = v.summary; }
      else { passed = true; summary = reply === null ? 'Checked by rules (the AI check took too long).' : 'Checked by rules (the AI check was not available).'; }
    } else { passed = true; summary = 'Checked by rules.'; }
  }
  return prisma.$transaction(async tx => {
    await tx.seasonStepProof.create({ data: { tenantId: ctx.tenantId, seasonId: l.season.id, userId: ctx.userId, activityKey: aKey, step: input.step, content, score, passed, feedbackJson: JSON.stringify({ summary, fixes }), checkedBy, createdAt: now } });
    const done = passed ? await markDone(tx, ctx, l, input.step, now) : null;
    return { passed, score, summary, fixes, checkedBy, triesLeft: PROOF_TRIES_PER_DAY - tries - 1, ...(done ?? {}) };
  });
}

/** AC-5: start the activity again. Cards are unread, the activity is not complete, points already given stay given. */
export async function resetActivity(ctx: Ctx, hackathonId: string, input: { level: number; key: string }, now = new Date()) {
  const { season, activity } = await locate(ctx, hackathonId, input.level, input.key, now);
  if (activity.kind === 'task') throw badRequest('A build task cannot be reset here.');
  await prisma.seasonActivityProgress.updateMany({ where: { seasonId: season.id, userId: ctx.userId, activityKey: activityKey(input.level, input.key) }, data: { seen: '[]', completedAt: null } });
  return { ok: true as const };
}

/** AC-11: printable Level notes: words, activities with their cards, agenda and get-ready list. */
export async function levelNotes(ctx: Ctx, hackathonId: string, week: number, now = new Date()) {
  const v = await visibleSeason(ctx, hackathonId);
  if (!v) throw notFound('Season not found.');
  const level = v.path.levels.find(l => l.week === week);
  if (!level) throw notFound('Level not found.');
  const s = await learnerSeason(ctx, hackathonId, now);
  const state = week === 0 ? (s ? 'open' : 'locked') : s?.weeks.find(w => w.week === week)?.state ?? 'locked';
  if (state === 'locked' && !staff(ctx)) throw forbidden(`Level ${week} is not open yet.`);
  // The notes are the participant's own session summary: their values filled in and their passed proofs (spec §2.6).
  const values = await valuesOf(v.season.id, ctx.userId);
  const proofs = await prisma.seasonStepProof.findMany({ where: { seasonId: v.season.id, userId: ctx.userId, passed: true, activityKey: { startsWith: `${week}-` } }, orderBy: { createdAt: 'desc' }, select: { activityKey: true, step: true, content: true, score: true } });
  const proofFor = (key: string, step: number) => proofs.find(p => p.activityKey === activityKey(week, key) && p.step === step) ?? null;
  return { hackathon: { slug: v.h.slug, title: v.h.title }, seasonName: v.path.name || v.h.title, level, values, proofFor: Object.fromEntries(level.activities.filter(a => a.kind === 'steps').flatMap(a => flatSteps(a).map(f => [`${a.key}:${f.index}`, proofFor(a.key, f.index)]))) };
}

// ── Staff ────────────────────────────────────────────────────────────────────────────────────────────────────

const nextSunday = (now: Date) => { const d = new Date(now.getTime() + 330 * 60_000); d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7 || 7)); return d.toISOString().slice(0, 10); };

/** AC-10, AC-13: what the staff path editor needs, including how to invite participants to the season's cohort. */
export async function pathEditor(ctx: Ctx, hackathonId: string) {
  if (!staff(ctx)) throw forbidden();
  const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: ctx.tenantId, ...guestScope(ctx) }, include: { season: true, cohort: { select: { id: true, name: true, inviteCode: true } } } });
  if (!h) throw notFound('Hackathon not found.');
  const progress = h.season ? await prisma.seasonActivityProgress.count({ where: { seasonId: h.season.id } }) : 0;
  const learners = h.cohortId ? await prisma.enrollment.count({ where: { tenantId: ctx.tenantId, cohortId: h.cohortId, state: { in: ['active', 'completed'] } } }) : 0;
  return {
    path: h.season ? readPath(h.season.configJson) : null,
    weeks: h.season ? (parseSeason(JSON.parse(h.season.configJson)).weeks) : 6,
    hasSeason: !!h.season, progress, learners,
    templates: await listTemplates(ctx),
    tasks: h.season ? seasonTasks(h.season.configJson) : [],
    invite: h.cohort ? {
      cohort: h.cohort.name, code: h.cohort.inviteCode,
      joinLink: h.cohort.inviteCode ? `${appUrl()}/register?code=${encodeURIComponent(h.cohort.inviteCode)}` : null,
      seasonLink: `${appUrl()}/hackathons/${h.slug}`,
    } : null,
  };
}

/** AC-8, AC-10: save an edited path, or apply a template (refused once any learner has progress). */
export async function savePath(ctx: Ctx, hackathonId: string, input: { path?: unknown; template?: string; import?: string }, now = new Date()) {
  if (!staff(ctx)) throw forbidden();
  const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: ctx.tenantId, ...guestScope(ctx) }, include: { season: true } });
  if (!h) throw notFound('Hackathon not found.');
  if (!h.cohortId) throw badRequest('A season belongs to one cohort. Pick a cohort for this hackathon first.');
  const before = h.season ? rawConfig(h.season.configJson) : null;
  let config: Record<string, unknown> = before ?? { startDate: nextSunday(now) };
  let path: unknown = input.path;
  const replacing = input.template !== undefined || input.import !== undefined;
  if (replacing) {
    let t: { path: unknown; tasks: TemplateTask[] } | null;
    if (input.import !== undefined) {
      const f = parseTemplateFile(input.import, 6);
      if (!f.file) throw badRequest('The template file needs a few fixes.', problemFields(f.problems));
      t = f.file;
    } else t = await resolveTemplate(ctx, input.template!);
    if (!t) throw badRequest('Unknown template.');
    if (h.season && await prisma.seasonActivityProgress.count({ where: { seasonId: h.season.id } })) throw conflict('Learners have already started this season, so a template cannot replace it. Edit the Levels instead.');
    path = t.path;
    const tasks = Array.isArray(config.tasks) ? (config.tasks as { week: number }[]) : [];
    const filled = [...tasks, ...t.tasks.filter(x => !tasks.some(y => y.week === x.week)).map(x => ({ ...x, evidence: ['link'] }))];
    config = { ...config, tasks: filled };
  }
  let weeks: number;
  try { weeks = parseSeason({ ...config, path: undefined }).weeks; } catch { throw badRequest('Fix the season schedule first, then the path.'); }
  const r = checkPath(path, weeks);
  if (!r.path) throw badRequest('The path needs a few fixes.', problemFields(r.problems));
  const configJson = JSON.stringify({ ...parseSeason({ ...config, path: undefined }), path: r.path });
  const row = await prisma.$transaction(async tx => {
    const saved = await tx.hackathonSeason.upsert({
      where: { hackathonId },
      update: { configJson },
      create: { tenantId: ctx.tenantId, hackathonId, configJson, templateVersion: String((config.templateVersion as string | undefined) ?? 'season-6w-v1') },
    });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: input.import !== undefined ? 'hackathon.season_path_imported' : input.template !== undefined ? 'hackathon.season_path_applied' : 'hackathon.season_path_updated', resourceType: 'HackathonSeason', resourceId: saved.id, before: before ? { path: before.path ?? null } : null, after: { template: r.path!.template, levels: r.path!.levels.length } });
    return saved;
  });
  return { id: row.id, levels: r.path.levels.length, template: r.path.template };
}

/** The hackathon id for a slug in the viewer's institution, or null. */
export async function hackathonIdBySlug(ctx: Ctx, slug: string) {
  const h = await prisma.hackathon.findFirst({ where: { slug, tenantId: ctx.tenantId, ...guestScope(ctx) }, select: { id: true } });
  return h?.id ?? null;
}


// ── Institution templates (spec §9) ───────────────────────────────────────────────────────────────────────────

function seasonTasks(configJson: string): TemplateTask[] {
  const raw = rawConfig(configJson).tasks;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap(x => { const r = templateTaskSchema.safeParse(x); return r.success ? [r.data] : []; });
}

/** AC-18: built-in templates first, then this institution's own, newest first. Never another institution's. */
export async function listTemplates(ctx: Ctx) {
  if (!staff(ctx)) throw forbidden();
  const own = await prisma.seasonPathTemplate.findMany({ where: { tenantId: ctx.tenantId }, orderBy: { updatedAt: 'desc' }, select: { id: true, code: true, name: true, description: true } });
  return [
    ...PATH_TEMPLATES.map(t => ({ id: null as string | null, code: t.code, name: t.name, description: t.description, own: false })),
    ...own.map(t => ({ id: t.id as string | null, code: t.code, name: t.name, description: t.description, own: true })),
  ];
}

async function resolveTemplate(ctx: Ctx, code: string): Promise<{ path: unknown; tasks: TemplateTask[] } | null> {
  const b = pathTemplate(code);
  if (b) return { path: b.path, tasks: b.tasks };
  const t = await prisma.seasonPathTemplate.findFirst({ where: { tenantId: ctx.tenantId, code } });
  if (!t) return null;
  let tasks: TemplateTask[] = [];
  try { tasks = (JSON.parse(t.tasksJson) as unknown[]).flatMap(x => { const r = templateTaskSchema.safeParse(x); return r.success ? [r.data] : []; }); } catch { tasks = []; }
  let path: unknown = null;
  try { path = JSON.parse(t.pathJson); } catch { path = null; }
  return { path, tasks };
}

const metaOrThrow = (input: unknown) => {
  const m = templateMetaSchema.safeParse(input);
  if (!m.success) throw badRequest('Give the template a name.', Object.fromEntries(m.error.issues.map(i => [i.path.join('.') || 'name', i.message])));
  return m.data;
};

/** AC-17: save this season's path and weekly tasks as the institution's own template. */
export async function saveAsTemplate(ctx: Ctx, hackathonId: string, input: unknown) {
  if (!staff(ctx)) throw forbidden();
  const meta = metaOrThrow(input);
  const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: ctx.tenantId, ...guestScope(ctx) }, include: { season: true } });
  if (!h) throw notFound('Hackathon not found.');
  const path = h.season ? readPath(h.season.configJson) : null;
  if (!path) throw badRequest('This season has no path yet. Apply a template or build the Levels first, then save it as a template.');
  if (await prisma.seasonPathTemplate.count({ where: { tenantId: ctx.tenantId } }) >= 50) throw conflict('Your institution has 50 templates. Delete one before saving another.');
  const code = customTemplateCode(meta.name, randomBytes(3).toString('hex'));
  const t = await prisma.$transaction(async tx => {
    const row = await tx.seasonPathTemplate.create({ data: { tenantId: ctx.tenantId, code, name: meta.name, description: meta.description, pathJson: JSON.stringify({ ...path, template: code }), tasksJson: JSON.stringify(seasonTasks(h.season!.configJson)), createdById: ctx.userId } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'season_template.created', resourceType: 'SeasonPathTemplate', resourceId: row.id, after: { code, name: meta.name, from: hackathonId } });
    return row;
  });
  return { id: t.id, code: t.code, name: t.name };
}

/** AC-18: rename or re-describe an institution template. */
export async function updateTemplate(ctx: Ctx, id: string, input: unknown) {
  if (!staff(ctx)) throw forbidden();
  const meta = metaOrThrow(input);
  const t = await prisma.seasonPathTemplate.findFirst({ where: { id, tenantId: ctx.tenantId } });
  if (!t) throw notFound('Template not found.');
  await prisma.$transaction(async tx => {
    await tx.seasonPathTemplate.update({ where: { id }, data: { name: meta.name, description: meta.description } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'season_template.updated', resourceType: 'SeasonPathTemplate', resourceId: id, before: { name: t.name }, after: { name: meta.name } });
  });
  return { ok: true as const };
}

/** AC-18: delete an institution template. Seasons already made from it keep their path. */
export async function deleteTemplate(ctx: Ctx, id: string) {
  if (!staff(ctx)) throw forbidden();
  const t = await prisma.seasonPathTemplate.findFirst({ where: { id, tenantId: ctx.tenantId } });
  if (!t) throw notFound('Template not found.');
  await prisma.$transaction(async tx => {
    await tx.seasonPathTemplate.delete({ where: { id } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'season_template.deleted', resourceType: 'SeasonPathTemplate', resourceId: id, before: { code: t.code, name: t.name } });
  });
  return { ok: true as const };
}

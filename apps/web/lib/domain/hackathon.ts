/**
 * Weekend hackathon engine (§8) + peer review. Every project belongs to one person (docs/HACKATHON_INDIVIDUAL_SPEC.md).
 * Old team entries (made before 2026-12-26) stay readable and still count for their members; nothing creates teams any more.
 * Status is the schedule: draft → open → building → submit → review → closed (forward only).
 * Judges decide winners; peers give structured feedback that never decides (§12, §27).
 * XP is server-side only, idempotent per entry/person.
 */
import { isGuest, guestScope } from './hackathonGuestCore';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { AppError, badRequest, conflict, forbidden, notFound } from '@/lib/server/errors';
import { audit, notify } from '@/lib/server/audit';
import { awardXp } from './xp';
import { safePublicUrl } from './journey';
import { assertChildAllowed } from './childSafety';
import { checkAnswer } from './answerQuality';
import { viewerCohorts } from './hackathonSeason';
import { audienceOf } from './hackathonSeasonCore';
import { entryOwners, entryLabel, projectFeedback } from './hackathonEntryCore';

export const STATUSES = ['draft', 'open', 'building', 'submit', 'review', 'closed'] as const;
type Status = (typeof STATUSES)[number];
const PEER_DIMS = ['problem', 'build', 'reflection'] as const;

async function hackathonOrThrow(tenantId: string, id: string, scope: ReturnType<typeof guestScope> = {}) {
  const h = await prisma.hackathon.findFirst({ where: { id, tenantId, ...scope }, include: { season: { select: { publishedAt: true, configJson: true } }, entries: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], include: { user: { select: { name: true } }, team: { include: { members: true } }, peer: true } } } });
  if (!h) throw notFound('Hackathon not found.');
  return h;
}

async function assertCohortScope(ctx: Ctx, h: { cohortId: string | null; season: { publishedAt: Date | null; configJson: string } | null }) {
  if (!h.cohortId) return;
  if (isGuest(ctx)) return; // docs/HACKATHON_GUEST_SPEC.md rule 7: guests reach only their own hackathons (guestScope), cohort or not
  if (h.season?.publishedAt && audienceOf(h.season.configJson) === 'everyone') return; // docs/HACKATHON_OPEN_SEASON_SPEC.md: everyone in the institution takes part
  if (!(await viewerCohorts(ctx)).includes(h.cohortId)) throw forbidden('This hackathon is limited to its cohort.');
}

export async function createHackathon(ctx: Ctx, input: { slug: string; title: string; briefMd?: string; cohortId?: string; rubricCode?: string }) {
  if (!hasPerm(ctx, 'cohort:manage')) throw forbidden();
  const slug = input.slug.trim().toLowerCase();
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) throw badRequest('Slug is 3-40 lowercase letters, numbers or dashes.');
  if (!input.title.trim()) throw badRequest('Title is required.');
  if (input.cohortId) {
    const c = await prisma.cohort.findFirst({ where: { id: input.cohortId, tenantId: ctx.tenantId } });
    if (!c) throw notFound('Cohort not found.');
  }
  try {
    const h = await prisma.hackathon.create({ data: { tenantId: ctx.tenantId, slug, title: input.title.trim(), briefMd: input.briefMd?.trim() || '', cohortId: input.cohortId || null, maxTeamSize: 1, rubricCode: input.rubricCode || null } });
    await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'hackathon.created', resourceType: 'Hackathon', resourceId: h.id, after: { slug } });
    return h;
  } catch (e) { if ((e as { code?: string }).code === 'P2002') throw conflict('Slug is taken in this tenant.'); throw e; }
}

export async function setHackathonStatus(ctx: Ctx, id: string, status: Status) {
  if (!hasPerm(ctx, 'cohort:manage')) throw forbidden();
  if (!STATUSES.includes(status)) throw badRequest('Unknown status.');
  const h = await hackathonOrThrow(ctx.tenantId, id, guestScope(ctx));
  if (STATUSES.indexOf(status) <= STATUSES.indexOf(h.status as Status)) throw conflict(`Hackathon is already ${h.status}; statuses only move forward.`);
  await prisma.hackathon.update({ where: { id }, data: { status } });
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: `hackathon.${status}`, resourceType: 'Hackathon', resourceId: id });
  if (status === 'review') await assignPeerReviews(ctx.tenantId, id);
  return { ok: true as const, status };
}

export async function listHackathons(ctx: Ctx) {
  const hs = await prisma.hackathon.findMany({ where: { tenantId: ctx.tenantId, ...guestScope(ctx) }, orderBy: { createdAt: 'desc' }, include: { _count: { select: { entries: { where: { state: { not: 'draft' } } } } } } });
  return hs.map(h => ({ id: h.id, slug: h.slug, title: h.title, status: h.status, entries: h._count.entries, submitDueAt: h.submitDueAt }));
}

/** The old team endpoints stay, so an old page or script gets a clear answer, but teams are gone (docs/HACKATHON_INDIVIDUAL_SPEC.md rule 8). */
export function teamsRetired(): never {
  throw new AppError(410, 'TEAMS_RETIRED', 'Hackathons are individual now. Submit your own project on the hackathon page.');
}

/** One project per person. Submitting again while submissions are open replaces the earlier version. */
export async function submitEntry(ctx: Ctx, hackathonId: string, input: { title: string; repoUrl: string; deployedUrl?: string; reflectionMd: string }) {
  if (!hasPerm(ctx, 'learn:self')) throw forbidden();
  await assertChildAllowed(ctx.tenantId, ctx.userId, 'hackathon_submit');
  const h = await hackathonOrThrow(ctx.tenantId, hackathonId, guestScope(ctx));
  if (h.status !== 'submit') throw conflict('Submissions are only open in the submit window.');
  await assertCohortScope(ctx, h);
  const repo = safePublicUrl(input.repoUrl);
  if (!repo) throw badRequest('Repo must be a public https URL (SSRF-blocked).');
  const demo = input.deployedUrl ? safePublicUrl(input.deployedUrl) : null;
  if (input.deployedUrl && !demo) throw badRequest('Demo link must be a public https URL.');
  if (!input.title.trim()) throw badRequest('Title is required.');
  const refl = checkAnswer(input.reflectionMd, { topic: 'what you built, what went wrong and what you learned', depth: 'detail' });
  if (!refl.ok) throw badRequest(refl.reason!);
  const data = { title: input.title.trim(), repoUrl: repo, deployedUrl: demo, reflectionMd: input.reflectionMd.trim(), state: 'submitted', submittedAt: new Date() };
  const updated = await prisma.hackathonEntry.upsert({ where: { hackathonId_userId: { hackathonId, userId: ctx.userId } }, update: data, create: { hackathonId, userId: ctx.userId, ...data } });
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'hackathon.submitted', resourceType: 'HackathonEntry', resourceId: updated.id, after: { hackathonId } });
  return { id: updated.id, state: updated.state };
}

/** Deterministic round-robin: every submitted entry gets 2 reviewers who did not make it. Idempotent. */
export async function assignPeerReviews(tenantId: string, hackathonId: string) {
  const h = await hackathonOrThrow(tenantId, hackathonId);
  const submitted = h.entries.filter(e => e.state === 'submitted');
  const rosters = new Map<string, string[]>();
  for (const e of submitted) rosters.set(e.id, entryOwners(e, h.entries).sort());
  const allReviewers = [...new Set([...rosters.values()].flat())];
  let n = 0;
  for (const [i, e] of submitted.entries()) {
    const makers = new Set([...rosters.get(e.id)!, ...(e.team?.members ?? []).map(m => m.userId)]);
    const others = allReviewers.filter(u => !makers.has(u));
    for (let k = 0; k < 2 && others.length > 0; k++) {
      const reviewerId = others[(i + k) % others.length];
      try { await prisma.peerReview.create({ data: { entryId: e.id, reviewerId, scores: '{}', comment: null } }); n++; }
      catch (err) { if ((err as { code?: string }).code !== 'P2002') throw err; }
    }
  }
  return { assigned: n };
}

export async function peerTasks(ctx: Ctx, hackathonId: string) {
  const h = await hackathonOrThrow(ctx.tenantId, hackathonId, guestScope(ctx));
  const tasks = await prisma.peerReview.findMany({ where: { reviewerId: ctx.userId, entry: { hackathonId, state: { not: 'draft' } } }, include: { entry: true } });
  return tasks.map(t => ({ entryId: t.entryId, title: t.entry.title, repoUrl: t.entry.repoUrl, deployedUrl: t.entry.deployedUrl, reflection: t.entry.reflectionMd, done: t.comment !== null, hackathonStatus: h.status }));
}

export async function submitPeerReview(ctx: Ctx, entryId: string, scores: Record<string, number>, comment: string) {
  if (!hasPerm(ctx, 'learn:self')) throw forbidden();
  const task = await prisma.peerReview.findFirst({ where: { entryId, reviewerId: ctx.userId, entry: { state: { not: 'draft' } } }, include: { entry: { include: { hackathon: true, team: { include: { members: true } } } } } });
  if (!task) throw forbidden('This peer review is not assigned to you.');
  if (task.entry.hackathon.tenantId !== ctx.tenantId) throw notFound('Entry not found.');
  if (task.entry.hackathon.status !== 'review') throw conflict('Peer review is only open in the review window.');
  if (task.entry.userId === ctx.userId || task.entry.team?.members.some(m => m.userId === ctx.userId)) throw forbidden('You cannot peer-review your own project.');
  if (task.comment !== null) throw conflict('You already submitted this peer review.');
  for (const d of PEER_DIMS) { const v = scores[d]; if (!Number.isInteger(v) || v < 1 || v > 5) throw badRequest(`Score "${d}" from 1 to 5.`); }
  if (comment.trim().length < 20) throw badRequest('Explain your feedback (at least 20 characters).');
  await prisma.peerReview.update({ where: { id: task.id }, data: { scores: JSON.stringify(scores), comment: comment.trim() } });
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'hackathon.peer_reviewed', resourceType: 'HackathonEntry', resourceId: entryId });
  return { ok: true as const };
}

export async function hackathonBoard(ctx: Ctx, hackathonId: string) {
  const h = await hackathonOrThrow(ctx.tenantId, hackathonId, guestScope(ctx));
  const judge = hasPerm(ctx, 'review:decide');
  const reveal = h.status === 'closed' || judge;
  const staff = judge || hasPerm(ctx, 'cohort:manage');
  const result = h.status === 'closed' && h.resultJson ? JSON.parse(h.resultJson) as { placements: { entryId: string; place: number }[]; note: string | null } : null;
  const shown = h.entries.filter(e => e.state !== 'draft'); // an old team that never submitted is not a project
  // Names follow the Ranks privacy rule: private and under-18 people, and everyone else for a guest, are "Anonymous learner".
  const settings = await prisma.userSetting.findMany({ where: { tenantId: ctx.tenantId, userId: { in: shown.flatMap(e => e.userId ?? []) } }, select: { userId: true, leaderboardVisibility: true, ageBand: true } });
  const hidden = new Set(settings.filter(s => s.leaderboardVisibility === 'private' || s.ageBand === 'minor').map(s => s.userId));
  return {
    id: h.id, slug: h.slug, title: h.title, briefMd: h.briefMd, status: h.status,
    windows: { buildStartAt: h.buildStartAt, submitDueAt: h.submitDueAt, reviewDueAt: h.reviewDueAt },
    result,
    entries: shown.map(e => {
      const mine = entryOwners(e, h.entries).includes(ctx.userId);
      return {
        id: e.id, mine, title: e.title, state: e.state,
        name: entryLabel(e, { mine, staff, guest: isGuest(ctx), hidden: !!e.userId && hidden.has(e.userId) }),
        repoUrl: reveal || mine ? e.repoUrl : null, deployedUrl: reveal || mine ? e.deployedUrl : null,
        place: result?.placements.find(p => p.entryId === e.id)?.place ?? null,
        peerCount: e.peer.filter(p => p.comment !== null).length,
      };
    }),
  };
}

export async function hackathonDetail(ctx: Ctx, slug: string) {
  const h = await prisma.hackathon.findFirst({ where: { slug, tenantId: ctx.tenantId, ...guestScope(ctx) } });
  if (!h) throw notFound('Hackathon not found.');
  const [board, own, tasks] = await Promise.all([
    hackathonBoard(ctx, h.id),
    prisma.hackathonEntry.findUnique({ where: { hackathonId_userId: { hackathonId: h.id, userId: ctx.userId } }, select: { title: true, repoUrl: true, deployedUrl: true, reflectionMd: true, state: true, peer: { select: { scores: true, comment: true }, orderBy: { createdAt: 'asc' } } } }),
    peerTasks(ctx, h.id),
  ]);
  const { peer, ...project } = own ?? { peer: [] };
  return { board, myProject: own ? project as Omit<typeof own, 'peer'> : null, feedback: projectFeedback(h.status, peer), peerTasks: tasks, canSubmit: hasPerm(ctx, 'learn:self'), canManage: hasPerm(ctx, 'cohort:manage'), canJudge: hasPerm(ctx, 'review:decide') };
}

export async function decideHackathon(ctx: Ctx, hackathonId: string, placements: { entryId: string; place: number }[], note?: string) {
  if (!hasPerm(ctx, 'review:decide')) throw forbidden();
  const h = await hackathonOrThrow(ctx.tenantId, hackathonId, guestScope(ctx));
  if (h.status !== 'review') throw conflict('Decisions happen in the review window.');
  const submitted = h.entries.filter(e => e.state === 'submitted');
  if (submitted.length === 0) throw badRequest('Nothing submitted to judge.');
  const ids = new Set(submitted.map(e => e.id));
  const places = placements.map(p => p.place).sort((a, b) => a - b);
  if (placements.length === 0 || placements.some(p => !ids.has(p.entryId)) || new Set(placements.map(p => p.entryId)).size !== placements.length)
    throw badRequest('Pick at least a first place, and give each project one place only.');
  if (places.some((p, i) => p !== i + 1)) throw badRequest('Places must run 1..N with no ties.');
  return prisma.$transaction(async tx => {
    for (const e of submitted) {
      for (const userId of entryOwners(e, h.entries)) {
        await awardXp(tx, { tenantId: ctx.tenantId, userId, amount: 10, source: 'hackathon_submitted', idempotencyKey: `hackathon:${e.id}:${userId}` });
      }
      await tx.hackathonEntry.update({ where: { id: e.id }, data: { state: 'reviewed' } });
    }
    const winners = submitted.filter(e => placements.find(p => p.entryId === e.id && p.place === 1));
    for (const e of winners) for (const userId of entryOwners(e, h.entries)) {
      await awardXp(tx, { tenantId: ctx.tenantId, userId, amount: 25, source: 'hackathon_win', idempotencyKey: `hackathon-win:${hackathonId}:${userId}` });
    }
    await tx.hackathon.update({ where: { id: hackathonId }, data: { status: 'closed', resultJson: JSON.stringify({ placements, note: note?.trim() || null, decidedAt: new Date() }) } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'hackathon.decided', resourceType: 'Hackathon', resourceId: hackathonId, after: { placements } });
    for (const e of submitted) for (const userId of entryOwners(e, h.entries)) {
      await notify(tx, ctx.tenantId, userId, 'hackathon_decided', { title: `${h.title} — results are in`, body: note?.trim().slice(0, 140) || 'Judging is complete. See the board.', href: `/hackathons/${h.slug}`, tone: 'ok' });
    }
    return { ok: true as const, placements };
  }, { maxWait: 10_000, timeout: 120_000 }); // one person per project: a big hackathon awards hundreds of people here
}

/** Give a hackathon one cohort so it can run a season (HACKATHON_SEASON_TEMPLATE_SPEC §3.6). Refused once a season exists, because a season belongs to its cohort. */
export async function setHackathonCohort(ctx: Ctx, id: string, cohortId: string) {
  if (!hasPerm(ctx, 'cohort:manage')) throw forbidden();
  const h = await prisma.hackathon.findFirst({ where: { id, tenantId: ctx.tenantId, ...guestScope(ctx) }, include: { season: { select: { id: true } } } });
  if (!h) throw notFound('Hackathon not found.');
  if (h.season) throw conflict('This hackathon already has a season, so its cohort cannot change. Create a new hackathon for another cohort.');
  const c = await prisma.cohort.findFirst({ where: { id: cohortId, tenantId: ctx.tenantId }, select: { id: true, name: true } });
  if (!c) throw notFound('Cohort not found.');
  await prisma.hackathon.update({ where: { id }, data: { cohortId: c.id } });
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'hackathon.cohort_set', resourceType: 'Hackathon', resourceId: id, before: { cohortId: h.cohortId }, after: { cohortId: c.id } });
  return { ok: true as const, cohort: c.name };
}

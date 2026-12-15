/**
 * Idea Lab: learners share ideas, vote, and see what became of them (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md).
 * Every query is scoped by the tenant in `ctx`. Responses go through the allow-list builders in feedbackDto.ts.
 * Votes keep `voteCount` equal to the vote rows: the counter moves only when a row was really created or deleted.
 */
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hasPerm, type Ctx } from '@/lib/server/context';
import { badRequest, conflict, forbidden, notFound } from '@/lib/server/errors';
import { audit, notify } from '@/lib/server/audit';
import {
  ERASED, IDEA_AREAS, IDEA_LABEL, IDEA_STATUSES, LIMITS, canMerge, canMoveIdea, monthStartIst, resolveMergeTarget, similarIdeas,
} from './feedbackCore';
import { cleanFields, cleanSubmission } from './feedbackText';
import { toAdminIdea, toLearnerIdea } from './feedbackDto';
import { attachFiles, filesFor } from './feedbackFiles';
import { authorsOf } from './feedbackPeople';
import { checkBadges, rewardIdeaPlanned, rewardIdeaSubmitted, settle } from './feedbackRewards';

const PAGE = 20;
const isStaff = (ctx: Ctx) => hasPerm(ctx, 'institute:manage');

export const createIdeaSchema = z.object({
  title: z.string().max(LIMITS.ideaTitle[1]),
  body: z.string().max(LIMITS.ideaBody[1]),
  area: z.enum(IDEA_AREAS).default('other'),
  fileIds: z.array(z.string().max(60)).max(LIMITS.files).optional(),
});
export const listIdeasSchema = z.object({
  sort: z.enum(['top', 'new', 'shipped']).default('top'),
  status: z.enum(IDEA_STATUSES).optional(),
  area: z.enum(IDEA_AREAS).optional(),
  q: z.string().max(100).optional(),
  mine: z.enum(['1', '0', 'true', 'false']).optional().transform(v => v === '1' || v === 'true'), // a query string "false" must not count as true
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export const adminListIdeasSchema = listIdeasSchema.extend({ cohortId: z.string().max(60).optional(), sort: z.enum(['top', 'new', 'shipped']).default('new') });
export const setIdeaStatusSchema = z.object({
  status: z.enum(IDEA_STATUSES),
  reason: z.string().max(LIMITS.reason).optional(),
  publicNote: z.string().max(LIMITS.publicNote).optional(),
  shippedNote: z.string().max(LIMITS.publicNote).optional(),
});
export const setIdeaHiddenSchema = z.object({ hidden: z.boolean() });
export const mergeIdeaSchema = z.object({ intoId: z.string().min(1).max(60) });

type Viewer = { viewerId: string; viewerIsAdmin: boolean };

async function present(ctx: Ctx, rows: Parameters<typeof toLearnerIdea>[0][], opts: { withFiles?: boolean } = {}) {
  const ids = rows.map(r => r.id);
  const [authors, votes, files] = await Promise.all([
    authorsOf(ctx.tenantId, rows.map(r => r.authorId)),
    ids.length ? prisma.ideaVote.findMany({ where: { ideaId: { in: ids }, userId: ctx.userId }, select: { ideaId: true } }) : Promise.resolve([]),
    opts.withFiles ? filesFor(prisma, 'idea', ids) : Promise.resolve(new Map<string, string[]>()),
  ]);
  const voted = new Set(votes.map(v => v.ideaId));
  const v: Viewer = { viewerId: ctx.userId, viewerIsAdmin: isStaff(ctx) };
  return rows.map(r => {
    const dto = toLearnerIdea(r, { ...v, author: authors.get(r.authorId) ?? null, voted: voted.has(r.id) });
    // Screenshots are for the author and admins only (open question 4, default).
    return opts.withFiles && (dto.mine || v.viewerIsAdmin) ? { ...dto, files: files.get(r.id) ?? [] } : dto;
  });
}

/**
 * What a learner may see in lists: merged ideas are left out, Declined ones show only to their author and staff, and an idea an
 * admin has hidden (hiddenAt set) shows to nobody here, the author included. Admin screens have their own queries.
 */
const visibleTo = (ctx: Ctx): Prisma.IdeaWhereInput => ({
  tenantId: ctx.tenantId, mergedIntoId: null, hiddenAt: null,
  ...(isStaff(ctx) ? {} : { OR: [{ status: { not: 'declined' } }, { authorId: ctx.userId }] }),
});

const orderFor = (sort: 'top' | 'new' | 'shipped'): Prisma.IdeaOrderByWithRelationInput[] =>
  sort === 'top' ? [{ voteCount: 'desc' }, { createdAt: 'desc' }] : sort === 'shipped' ? [{ shippedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }] : [{ createdAt: 'desc' }];

export async function listIdeas(ctx: Ctx, f: z.infer<typeof listIdeasSchema>) {
  const where: Prisma.IdeaWhereInput = {
    AND: [visibleTo(ctx), {
      ...(f.status ? { status: f.status } : f.sort === 'shipped' ? { status: 'shipped' } : {}), ...(f.area ? { area: f.area } : {}), ...(f.mine ? { authorId: ctx.userId } : {}),
      ...(f.q?.trim() ? { OR: [{ title: { contains: f.q.trim(), mode: 'insensitive' as const } }, { body: { contains: f.q.trim(), mode: 'insensitive' as const } }] } : {}),
    }],
  };
  const rows = await prisma.idea.findMany({ where, orderBy: orderFor(f.sort), skip: (f.page - 1) * PAGE, take: PAGE + 1 });
  return { ideas: await present(ctx, rows.slice(0, PAGE)), page: f.page, hasMore: rows.length > PAGE };
}

/** One idea. A merged idea answers with where it went, so an old link still lands somewhere useful. */
export async function getIdea(ctx: Ctx, id: string) {
  const idea = await prisma.idea.findFirst({ where: { id, tenantId: ctx.tenantId } });
  if (!idea || (idea.hiddenAt && !isStaff(ctx))) throw notFound('Idea not found.');
  if (idea.mergedIntoId) {
    const chain = await prisma.idea.findMany({ where: { tenantId: ctx.tenantId, mergedIntoId: { not: null } }, select: { id: true, mergedIntoId: true } });
    const parent = new Map(chain.map(c => [c.id, c.mergedIntoId]));
    return { redirectTo: resolveMergeTarget(idea.id, x => parent.get(x)) ?? idea.mergedIntoId };
  }
  if (idea.status === 'declined' && idea.authorId !== ctx.userId && !isStaff(ctx)) throw notFound('Idea not found.');
  const [[dto], events] = await Promise.all([
    present(ctx, [idea], { withFiles: true }),
    prisma.ideaStatusEvent.findMany({ where: { ideaId: idea.id }, orderBy: { createdAt: 'asc' }, select: { fromStatus: true, toStatus: true, note: true, createdAt: true } }),
  ]);
  // A decline reason is for the author and staff. After a Declined idea is looked at again, the rest of the institution sees the move but not the reason.
  const seesReason = isStaff(ctx) || idea.authorId === ctx.userId;
  return { idea: dto, history: events.map(e => ({ from: e.fromStatus, to: e.toStatus, note: e.toStatus === 'declined' && !seesReason ? null : e.note, at: e.createdAt })) };
}

/** The title check before saving (item 1): the 5 most similar of the newest 200 ideas the person may see. */
export async function similarIdeasFor(ctx: Ctx, title: string) {
  const t = cleanSubmission(title, LIMITS.ideaTitle[1]).text;
  if (t.length < 3) return { similar: [] };
  // Declined ideas are left out for everyone: nobody should be pointed at an idea the team already turned down.
  const pool = await prisma.idea.findMany({ where: { AND: [visibleTo(ctx), { status: { not: 'declined' } }] }, orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, title: true, voteCount: true, status: true } });
  return { similar: similarIdeas(t, pool).map(s => ({ id: s.id, title: s.title, voteCount: s.voteCount, status: s.status, score: s.score })) };
}

export async function createIdea(ctx: Ctx, input: z.infer<typeof createIdeaSchema>) {
  const { values, removed } = cleanFields({ title: { value: input.title, max: LIMITS.ideaTitle[1] }, body: { value: input.body, max: LIMITS.ideaBody[1] } });
  if (values.title.length < LIMITS.ideaTitle[0]) throw badRequest(`Give the idea a title of at least ${LIMITS.ideaTitle[0]} characters.`, { title: 'Too short.' });
  if (values.body.length < LIMITS.ideaBody[0]) throw badRequest(`Describe the idea in at least ${LIMITS.ideaBody[0]} characters.`, { body: 'Too short.' });
  const dup = await prisma.idea.findFirst({ where: { tenantId: ctx.tenantId, authorId: ctx.userId, title: { equals: values.title, mode: 'insensitive' }, createdAt: { gt: new Date(Date.now() - 24 * 3600_000) } }, select: { id: true } });
  if (dup) throw conflict('You shared this idea already. Check My ideas.');
  const idea = await prisma.$transaction(async tx => {
    const created = await tx.idea.create({ data: { tenantId: ctx.tenantId, authorId: ctx.userId, title: values.title, body: values.body, area: input.area, cohortId: ctx.cohortId } });
    await tx.ideaStatusEvent.create({ data: { ideaId: created.id, actorId: ctx.userId, fromStatus: null, toStatus: 'new' } });
    await attachFiles(tx, ctx, 'idea', created.id, input.fileIds);
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'idea.create', resourceType: 'Idea', resourceId: created.id });
    return created;
  });
  // XP is paid in its own transaction after the idea is saved: it can never lose what the learner wrote.
  const reward = await settle(tx => rewardIdeaSubmitted(tx, { tenantId: ctx.tenantId, userId: ctx.userId, ideaId: idea.id }));
  const [dto] = await present(ctx, [idea]);
  return { idea: dto, reward, redacted: removed > 0 };
}

export async function voteIdea(ctx: Ctx, id: string) {
  // The idea is loaded with the caller's institution first: IdeaVote has no tenantId, so this is the check that keeps votes inside one institution.
  const idea = await prisma.idea.findFirst({ where: { id, tenantId: ctx.tenantId }, select: { id: true, authorId: true, status: true, mergedIntoId: true, hiddenAt: true } });
  if (!idea || idea.hiddenAt || (idea.status === 'declined' && idea.authorId !== ctx.userId && !isStaff(ctx))) throw notFound('Idea not found.');
  if (idea.authorId === ctx.userId) throw badRequest('You cannot vote for your own idea.');
  if (idea.mergedIntoId) throw badRequest('This idea was merged into another one. Vote there.');
  if (idea.status === 'shipped') throw badRequest('This idea has already shipped.');
  if (idea.status === 'declined') throw badRequest('This idea was declined.');
  return prisma.$transaction(async tx => {
    // createMany + skipDuplicates: a second tap finds the row and does nothing. A unique-key error would abort the transaction.
    const made = await tx.ideaVote.createMany({ data: [{ ideaId: id, userId: ctx.userId }], skipDuplicates: true });
    if (made.count > 0) await tx.idea.update({ where: { id, tenantId: ctx.tenantId }, data: { voteCount: { increment: 1 } } });
    const now = await tx.idea.findFirstOrThrow({ where: { id, tenantId: ctx.tenantId }, select: { voteCount: true } });
    return { voted: true, voteCount: now.voteCount };
  });
}

export async function unvoteIdea(ctx: Ctx, id: string) {
  const idea = await prisma.idea.findFirst({ where: { id, tenantId: ctx.tenantId }, select: { id: true, hiddenAt: true } });
  if (!idea || idea.hiddenAt) throw notFound('Idea not found.');
  return prisma.$transaction(async tx => {
    const gone = await tx.ideaVote.deleteMany({ where: { ideaId: id, userId: ctx.userId } });
    if (gone.count > 0) await tx.idea.update({ where: { id, tenantId: ctx.tenantId }, data: { voteCount: { decrement: gone.count } } });
    const now = await tx.idea.findFirstOrThrow({ where: { id, tenantId: ctx.tenantId }, select: { voteCount: true } });
    return { voted: false, voteCount: now.voteCount };
  });
}

/** "You asked, we built": the ideas that shipped this month (India calendar), newest first. Titles and the team's note only. */
export async function shippedThisMonth(ctx: Ctx) {
  const rows = await prisma.idea.findMany({
    where: { tenantId: ctx.tenantId, status: 'shipped', mergedIntoId: null, hiddenAt: null, shippedAt: { gte: monthStartIst(new Date()) } },
    orderBy: { shippedAt: 'desc' }, take: 3, select: { id: true, title: true, shippedNote: true, shippedAt: true },
  });
  return rows;
}

/* ---------- Admin ---------- */
function needStaff(ctx: Ctx) { if (!isStaff(ctx)) throw forbidden(); }

export async function adminListIdeas(ctx: Ctx, f: z.infer<typeof adminListIdeasSchema>) {
  needStaff(ctx);
  const q = f.q?.trim();
  const where: Prisma.IdeaWhereInput = {
    tenantId: ctx.tenantId, mergedIntoId: null,
    ...(f.status ? { status: f.status } : {}), ...(f.area ? { area: f.area } : {}), ...(f.cohortId ? { cohortId: f.cohortId } : {}),
    ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' as const } }, { body: { contains: q, mode: 'insensitive' as const } }] } : {}),
  };
  const [rows, counts] = await Promise.all([
    prisma.idea.findMany({ where, orderBy: orderFor(f.sort), skip: (f.page - 1) * PAGE, take: PAGE + 1 }),
    prisma.idea.groupBy({ by: ['status'], where: { tenantId: ctx.tenantId, mergedIntoId: null }, _count: { _all: true } }),
  ]);
  const page = rows.slice(0, PAGE);
  const authors = await authorsOf(ctx.tenantId, page.map(r => r.authorId));
  return { ideas: page.map(r => toAdminIdea(r, authors.get(r.authorId) ?? null)), counts: Object.fromEntries(counts.map(c => [c.status, c._count._all])), page: f.page, hasMore: rows.length > PAGE };
}

export async function adminGetIdea(ctx: Ctx, id: string) {
  needStaff(ctx);
  const idea = await prisma.idea.findFirst({ where: { id, tenantId: ctx.tenantId } });
  if (!idea) throw notFound('Idea not found.');
  const [authors, events, files, merged] = await Promise.all([
    authorsOf(ctx.tenantId, [idea.authorId]),
    prisma.ideaStatusEvent.findMany({ where: { ideaId: id }, orderBy: { createdAt: 'asc' }, select: { fromStatus: true, toStatus: true, note: true, createdAt: true } }),
    filesFor(prisma, 'idea', [id]),
    prisma.idea.findMany({ where: { tenantId: ctx.tenantId, mergedIntoId: id }, select: { id: true, title: true, voteCount: true } }),
  ]);
  return { idea: { ...toAdminIdea(idea, authors.get(idea.authorId) ?? null), files: files.get(id) ?? [] }, history: events.map(e => ({ from: e.fromStatus, to: e.toStatus, note: e.note, at: e.createdAt })), mergedIdeas: merged };
}

export async function adminSetIdeaStatus(ctx: Ctx, id: string, input: z.infer<typeof setIdeaStatusSchema>) {
  needStaff(ctx);
  const idea = await prisma.idea.findFirst({ where: { id, tenantId: ctx.tenantId } });
  if (!idea) throw notFound('Idea not found.');
  if (idea.mergedIntoId) throw badRequest('This idea was merged into another one. Change that one.');
  const reason = cleanSubmission(input.reason, LIMITS.reason).text;
  const publicNote = cleanSubmission(input.publicNote, LIMITS.publicNote).text;
  const shippedNote = cleanSubmission(input.shippedNote, LIMITS.publicNote).text;
  const move = canMoveIdea(idea.status, input.status, { reason });
  if (!move.ok) throw badRequest(move.error);
  const to = input.status;
  await prisma.$transaction(async tx => {
    // The move only lands if nobody else moved the idea since we read it.
    const done = await tx.idea.updateMany({
      where: { id, tenantId: ctx.tenantId, status: idea.status },
      data: {
        status: to, declineReason: to === 'declined' ? reason : null, ...(publicNote ? { publicNote } : {}),
        ...(to === 'shipped' ? { shippedAt: new Date(), shippedNote: shippedNote || null } : {}),
      },
    });
    if (done.count !== 1) throw conflict('Someone else just changed this idea. Refresh and try again.');
    await tx.ideaStatusEvent.create({ data: { ideaId: id, actorId: ctx.userId, fromStatus: idea.status, toStatus: to, note: to === 'declined' ? reason : (publicNote || shippedNote || null) } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'idea.status', resourceType: 'Idea', resourceId: id, before: { status: idea.status }, after: { status: to } });
    if (idea.authorId !== ctx.userId && idea.authorId !== ERASED) {
      await notify(tx, ctx.tenantId, idea.authorId, 'idea_status', {
        title: to === 'shipped' ? 'Your idea shipped' : to === 'planned' ? 'Your idea is planned' : `Your idea is now ${IDEA_LABEL[to].toLowerCase()}`,
        body: idea.title.slice(0, 120), href: `/ideas/${id}`, tone: to === 'declined' ? 'info' : 'gold',
      });
    }
  });
  let reward = null;
  if ((to === 'planned' || to === 'shipped') && idea.authorId !== ERASED) {
    reward = await settle(tx => rewardIdeaPlanned(tx, { tenantId: ctx.tenantId, ideaId: id, authorId: idea.authorId, actorId: ctx.userId }));
    if (to === 'shipped' && idea.authorId !== ctx.userId && idea.authorId !== ERASED) await settle(async tx => ({ awarded: false, amount: 0, cappedToday: false, badges: await checkBadges(tx, ctx.tenantId, idea.authorId) }));
  }
  return { ok: true, status: to, reward };
}

/**
 * Hide an idea from every learner query, or show it again. The idea, its votes and its history are kept; only staff can still open it.
 * Written to the audit log. A hidden idea cannot be voted on, and nothing can be merged into it.
 */
export async function adminSetIdeaHidden(ctx: Ctx, id: string, hidden: boolean) {
  needStaff(ctx);
  const idea = await prisma.idea.findFirst({ where: { id, tenantId: ctx.tenantId }, select: { id: true, hiddenAt: true } });
  if (!idea) throw notFound('Idea not found.');
  if (!!idea.hiddenAt === hidden) return { ok: true, hidden };
  await prisma.$transaction(async tx => {
    await tx.idea.updateMany({ where: { id, tenantId: ctx.tenantId }, data: { hiddenAt: hidden ? new Date() : null } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: hidden ? 'idea.hide' : 'idea.unhide', resourceType: 'Idea', resourceId: id, before: { hidden: !hidden }, after: { hidden } });
  });
  return { ok: true, hidden };
}

/** Moves the votes of `fromId` onto the idea that survives. Chains are followed; loops are refused. */
export async function mergeIdeas(ctx: Ctx, fromId: string, intoId: string) {
  needStaff(ctx);
  const [from, into] = await Promise.all([
    prisma.idea.findFirst({ where: { id: fromId, tenantId: ctx.tenantId } }),
    prisma.idea.findFirst({ where: { id: intoId, tenantId: ctx.tenantId } }),
  ]);
  if (!from || !into) throw notFound('Idea not found.'); // both ideas are loaded with the caller's institution: an id from another institution is "not found", whichever side it is on
  if (into.hiddenAt) throw badRequest('That idea is hidden. Show it again before merging into it.');
  const merged = await prisma.idea.findMany({ where: { tenantId: ctx.tenantId, mergedIntoId: { not: null } }, select: { id: true, mergedIntoId: true } });
  const parent = new Map(merged.map(m => [m.id, m.mergedIntoId]));
  const m = canMerge(from.id, into.id, x => parent.get(x));
  if (!m.ok) throw badRequest(m.error);
  const targetId = m.targetId;
  await prisma.$transaction(async tx => {
    const target = await tx.idea.findFirst({ where: { id: targetId, tenantId: ctx.tenantId } });
    if (!target || target.hiddenAt) throw notFound('Idea not found.');
    const claimed = await tx.idea.updateMany({ where: { id: from.id, tenantId: ctx.tenantId, mergedIntoId: null }, data: { mergedIntoId: targetId } });
    if (claimed.count !== 1) throw conflict('Someone else just merged this idea. Refresh and try again.');
    const votes = await tx.ideaVote.findMany({ where: { ideaId: from.id, userId: { not: target.authorId } }, select: { userId: true } });
    const made = votes.length ? await tx.ideaVote.createMany({ data: votes.map(v => ({ ideaId: targetId, userId: v.userId })), skipDuplicates: true }) : { count: 0 };
    if (made.count > 0) await tx.idea.update({ where: { id: targetId, tenantId: ctx.tenantId }, data: { voteCount: { increment: made.count } } });
    await tx.idea.updateMany({ where: { tenantId: ctx.tenantId, mergedIntoId: from.id }, data: { mergedIntoId: targetId } }); // keep chains short
    await tx.ideaStatusEvent.create({ data: { ideaId: from.id, actorId: ctx.userId, fromStatus: from.status, toStatus: from.status, note: `Merged into "${target.title.slice(0, 80)}"` } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'idea.merge', resourceType: 'Idea', resourceId: from.id, after: { intoId: targetId, votesCopied: made.count } });
    if (from.authorId !== ctx.userId && from.authorId !== ERASED) await notify(tx, ctx.tenantId, from.authorId, 'idea_status', { title: 'Your idea was merged with a similar one', body: `${from.title.slice(0, 80)} → ${target.title.slice(0, 80)}`, href: `/ideas/${targetId}`, tone: 'info' });
  });
  return { ok: true, mergedInto: targetId };
}

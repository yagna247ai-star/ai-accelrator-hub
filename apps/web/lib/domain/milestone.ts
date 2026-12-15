/**
 * Milestone feed (docs/MILESTONE_FEED_SPEC.md): the automatic win post and notification when a level is approved,
 * and the facts for the learner's share card. The tone is read here and used only to pick wording.
 */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { notFound } from '@/lib/server/errors';
import { audit, notify } from '@/lib/server/audit';
import { learnerTitle } from './levelTitles';
import { pickTone, encourage, winBody, shareText, type MilestoneCtx, type Signals } from './milestoneCore';

type Loaded = { ctx: MilestoneCtx; signals: Signals; levelCode: string; journeyId: string; tenantId: string; approvedAt: Date | null };

/** Everything the card needs, for one learner and one approved level. Null when the level is not approved for them. */
async function load(userId: string, levelId: string, avgScore: number | null = null): Promise<Loaded | null> {
  const progress = await prisma.progress.findFirst({
    where: { userId, levelId, state: 'approved' },
    include: { level: true, enrollment: { include: { journey: { select: { id: true, title: true } } } }, submissions: { select: { state: true } } },
  });
  if (!progress) return null;
  const [user, setting, streak, levels, approved, posted, replied] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    prisma.userSetting.findFirst({ where: { userId }, select: { ageBand: true } }),
    prisma.streak.findFirst({ where: { userId }, select: { currentStreak: true } }),
    prisma.level.findMany({ where: { journeyId: progress.level.journeyId }, select: { idx: true, code: true, title: true } }),
    prisma.progress.findMany({ where: { enrollmentId: progress.enrollmentId, state: 'approved' }, select: { level: { select: { idx: true } } } }),
    prisma.post.count({ where: { authorId: userId, kind: 'question', state: 'visible' } }),
    prisma.comment.count({ where: { authorId: userId, state: 'visible' } }),
  ]);
  const t = learnerTitle(levels, approved.map(p => p.level.idx));
  const next = levels.filter(l => l.idx > progress.level.idx).sort((a, b) => a.idx - b.idx)[0] ?? null;
  const signals: Signals = {
    minor: setting?.ageBand === 'minor',
    streak: streak?.currentStreak ?? 0,
    changesRequested: progress.submissions.some(s => s.state === 'needs_changes'),
    minutesSpent: null, estMinutes: 0, // time on a level is not stored per level yet: pace is not read
    avgScore, feedPosts: posted + replied,
  };
  return {
    ctx: { firstName: (user?.name ?? '').trim().split(/\s+/)[0] || 'Learner', levelIdx: progress.level.idx, levelTitle: progress.level.title, journey: progress.enrollment.journey.title, nextTitle: next?.title ?? null, title: t.levelIdx === progress.level.idx ? t.current : null },
    signals, levelCode: progress.level.code, journeyId: progress.enrollment.journey.id, tenantId: progress.tenantId, approvedAt: progress.completedAt,
  };
}

/** Called after a level approval is saved. One win post per learner per level; none for a minor. Never throws into the approval. */
export async function postWin(a: { tenantId: string; userId: string; levelId: string; avg: number }): Promise<void> {
  const m = await load(a.userId, a.levelId, a.avg); if (!m) return;
  const tone = pickTone(m.signals); const e = encourage(tone, m.ctx);
  await notify(prisma, a.tenantId, a.userId, 'milestone', { title: e.headline, body: `${e.message} ${e.nudge}`, href: `/resources/${a.levelId}`, tone: 'gold' });
  if (m.signals.minor) return; // a minor gets the private card only
  const exists = await prisma.post.findFirst({ where: { authorId: a.userId, kind: 'win', levelCode: m.levelCode, journeyId: m.journeyId }, select: { id: true } });
  if (exists) return;
  const post = await prisma.post.create({ data: { tenantId: a.tenantId, authorId: a.userId, kind: 'win', body: winBody(m.ctx), levelCode: m.levelCode, journeyId: m.journeyId } });
  await audit(prisma, { tenantId: a.tenantId, actorUserId: a.userId, action: 'feed.win_auto_posted', resourceType: 'Post', resourceId: post.id, after: { levelCode: m.levelCode } });
}

/** The share card for the signed-in learner's own approved level. */
export async function shareCard(ctx: Ctx, levelId: string) {
  const m = await load(ctx.userId, levelId); if (!m) throw notFound('Finish and pass this level to get your share card.');
  const e = encourage(pickTone(m.signals), m.ctx);
  return { card: { firstName: m.ctx.firstName, levelIdx: m.ctx.levelIdx, levelTitle: m.ctx.levelTitle, journey: m.ctx.journey, title: m.ctx.title }, text: shareText(m.ctx), encouragement: e };
}

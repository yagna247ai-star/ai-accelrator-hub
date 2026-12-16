/**
 * A learner's repos on their showcase (docs/SHOWCASE_GITHUB_SPEC.md; rules in lib/github/learnerRepos.ts).
 * Owner and collaborator repos are listed with the learner's own GitHub connection (private repos included),
 * or the public repos of their GitHub username when they have not connected. The learner can hide any repo.
 * Minors' repos are shown to the learner only (child-safety, docs/CHILD_SAFETY_POLICY.md).
 */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { badRequest, notFound } from '@/lib/server/errors';
import { decryptToken } from '@/lib/github/tokens';
import * as gh from '@/lib/github/client';
import { learnerRepoList, forViewer, validRepoFullName, type LearnerRepo } from '@/lib/github/learnerRepos';

async function isMinor(tenantId: string, userId: string) {
  const s = await prisma.userSetting.findUnique({ where: { tenantId_userId: { tenantId, userId } }, select: { ageBand: true } });
  return s?.ageBand === 'minor';
}

async function learnerOrThrow(ctx: Ctx, learnerId: string) {
  const m = await prisma.membership.findFirst({ where: { tenantId: ctx.tenantId, userId: learnerId, status: 'active' }, select: { userId: true } });
  if (!m) throw notFound('Learner not found.');
  return prisma.user.findUniqueOrThrow({ where: { id: learnerId }, select: { id: true, name: true, githubUsername: true } });
}

export type LearnerRepoView = {
  learner: { id: string; name: string | null };
  username: string | null;
  connected: boolean;
  viewerIsLearner: boolean;
  /** Set when repos are withheld or cannot be loaded; shown to the viewer instead of the list. */
  note: string | null;
  repos: LearnerRepo[];
};

/** All repos for a learner's showcase, as this viewer may see them. */
export async function learnerRepoView(ctx: Ctx, learnerId: string): Promise<LearnerRepoView> {
  const learner = await learnerOrThrow(ctx, learnerId);
  const viewerIsLearner = ctx.userId === learnerId;
  const account = await prisma.githubAccount.findUnique({ where: { userId: learnerId }, select: { username: true, tokenEnc: true } });
  const username = account?.username ?? learner.githubUsername ?? null;
  const base = { learner: { id: learner.id, name: learner.name }, username, connected: !!account, viewerIsLearner };

  if (!viewerIsLearner && (await isMinor(ctx.tenantId, learnerId))) {
    return { ...base, note: 'This learner\'s repositories are private to them.', repos: [] };
  }
  if (!username) return { ...base, note: 'This learner has not connected GitHub yet.', repos: [] };

  let token: string | null = null;
  if (account) { try { token = decryptToken(account.tokenEnc); } catch { token = null; } }

  let raw;
  try {
    raw = token ? await gh.listMyRepos(token) : await gh.listPublicRepos(username);
  } catch {
    return { ...base, note: 'GitHub could not be reached just now. Try again in a few minutes.', repos: [] };
  }
  const hides = await prisma.githubRepoHide.findMany({ where: { userId: learnerId, tenantId: ctx.tenantId }, select: { fullName: true } });
  const hidden = new Set(hides.map(h => h.fullName));
  const list = learnerRepoList(raw, username, hidden);
  const note = !account && list.length === 0 ? 'No public repositories yet. Connect GitHub to show private and shared ones.' : null;
  return { ...base, note, repos: forViewer(list, viewerIsLearner) };
}

/** The learner hides or shows one of their own repos on their showcase. */
export async function setRepoHidden(ctx: Ctx, fullName: string, hidden: boolean) {
  if (!validRepoFullName(fullName)) throw badRequest('Enter a repository as owner/name.');
  if (hidden) {
    await prisma.githubRepoHide.upsert({
      where: { userId_fullName: { userId: ctx.userId, fullName } },
      update: {},
      create: { tenantId: ctx.tenantId, userId: ctx.userId, fullName },
    });
  } else {
    await prisma.githubRepoHide.deleteMany({ where: { userId: ctx.userId, fullName } });
  }
  return { fullName, hidden };
}

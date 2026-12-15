/**
 * What happens to a person's ideas, votes and issue reports when their account is erased (spec section 5, "Export and erase").
 * The tables have no foreign key to the user, so nothing cascades: this function is the rule.
 *  - Votes cast by the person are removed, and each idea's voteCount goes down by one to match.
 *  - Ideas and reports are kept (other learners' votes and the bug record are not theirs to take back) but made anonymous:
 *    the author or reporter id becomes ERASED, so the author shows as "A learner" and nothing is ever sent to it.
 *  - A report also loses the page address, device and last-error text, and its screenshots are unlinked.
 *  - Status-history rows the person made as the actor are made anonymous too.
 * Call it inside the transaction that erases the account. No code runs account deletion yet (requestDeletion only records the request),
 * so this is written and tested but not wired in.
 */
import type { Prisma, PrismaClient } from '@prisma/client';
import { ERASED } from './feedbackCore';

type Tx = PrismaClient | Prisma.TransactionClient;
export type EraseCounts = { votes: number; ideas: number; reports: number; screenshots: number };

export async function anonymiseFeedback(tx: Tx, tenantId: string, userId: string): Promise<EraseCounts> {
  if (!userId || userId === ERASED) return { votes: 0, ideas: 0, reports: 0, screenshots: 0 };

  const votes = await tx.ideaVote.findMany({ where: { userId, idea: { tenantId } }, select: { id: true, ideaId: true } });
  const perIdea = new Map<string, number>();
  for (const v of votes) perIdea.set(v.ideaId, (perIdea.get(v.ideaId) ?? 0) + 1);
  for (const [ideaId, n] of perIdea) await tx.idea.updateMany({ where: { id: ideaId, tenantId }, data: { voteCount: { decrement: n } } });
  if (votes.length) await tx.ideaVote.deleteMany({ where: { id: { in: votes.map(v => v.id) } } });

  const ideas = await tx.idea.updateMany({ where: { tenantId, authorId: userId }, data: { authorId: ERASED } });
  await tx.ideaStatusEvent.updateMany({ where: { actorId: userId, idea: { tenantId } }, data: { actorId: ERASED } });

  const mine = await tx.issueReport.findMany({ where: { tenantId, reporterId: userId }, select: { id: true } });
  const ids = mine.map(r => r.id);
  const reports = await tx.issueReport.updateMany({ where: { tenantId, reporterId: userId }, data: { reporterId: ERASED, pageUrl: null, device: null, lastError: null } });
  await tx.issueStatusEvent.updateMany({ where: { actorId: userId, issue: { tenantId } }, data: { actorId: ERASED } });
  const shots = ids.length ? await tx.feedbackFile.deleteMany({ where: { kind: 'issue', parentId: { in: ids } } }) : { count: 0 };

  return { votes: votes.length, ideas: ideas.count, reports: reports.count, screenshots: shots.count };
}

import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { setRepoHidden } from '@/lib/domain/learnerRepos';

/** The signed-in learner hides or shows one of their own repos on their showcase. */
export const POST = route(async (req) => {
  const { fullName, hidden } = await body(req, z.object({ fullName: z.string().max(200), hidden: z.boolean() }));
  return setRepoHidden(await requireCtx(), fullName, hidden);
}, { limit: { name: 'repo-hide', max: 60, windowMs: 60_000 } });

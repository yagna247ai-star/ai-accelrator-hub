import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { learnerRepoView } from '@/lib/domain/learnerRepos';

/** A learner's repos for their showcase (owner and collaborator; hidden ones only for the learner). */
export const GET = route(async (_r, p) => learnerRepoView(await requireCtx(), p.id), { limit: { name: 'learner-repos', max: 30, windowMs: 60_000 } });

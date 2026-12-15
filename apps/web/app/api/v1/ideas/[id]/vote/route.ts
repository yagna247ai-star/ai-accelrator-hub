import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { requireModuleOn } from '@/lib/domain/customize';
import { unvoteIdea, voteIdea } from '@/lib/domain/ideas';
const limit = { name: 'idea-vote', max: 60, windowMs: 60_000 };
export const POST = route(async (_req, p) => { const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.ideas'); return voteIdea(ctx, p.id); }, { limit });
export const DELETE = route(async (_req, p) => { const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.ideas'); return unvoteIdea(ctx, p.id); }, { limit });

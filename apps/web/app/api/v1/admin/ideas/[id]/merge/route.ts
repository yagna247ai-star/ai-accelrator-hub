import { route, body } from '@/lib/server/http';
import { requireCtx, hasPerm } from '@/lib/server/context';
import { forbidden } from '@/lib/server/errors';
import { requireModuleOn } from '@/lib/domain/customize';
import { mergeIdeas, mergeIdeaSchema } from '@/lib/domain/ideas';
export const POST = route(async (req, p) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.ideas');
  if (!hasPerm(ctx, 'institute:manage')) throw forbidden();
  return mergeIdeas(ctx, p.id, (await body(req, mergeIdeaSchema)).intoId);
}, { limit: { name: 'admin-idea', max: 120, windowMs: 60_000 } });

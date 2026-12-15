import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { requireModuleOn } from '@/lib/domain/customize';
import { getIdea } from '@/lib/domain/ideas';
export const GET = route(async (_req, p) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.ideas');
  return getIdea(ctx, p.id);
});

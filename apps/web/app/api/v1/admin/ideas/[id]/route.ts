import { route, body } from '@/lib/server/http';
import { requireCtx, hasPerm } from '@/lib/server/context';
import { forbidden } from '@/lib/server/errors';
import { requireModuleOn } from '@/lib/domain/customize';
import { z } from 'zod';
import { adminGetIdea, adminSetIdeaHidden, adminSetIdeaStatus, setIdeaHiddenSchema, setIdeaStatusSchema } from '@/lib/domain/ideas';
const gate = async () => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.ideas');
  if (!hasPerm(ctx, 'institute:manage')) throw forbidden();
  return ctx;
};
export const GET = route(async (_req, p) => adminGetIdea(await gate(), p.id));
/** Either a status move (status, notes, reason) or hide / show again ({ hidden }). One kind of change per call. */
export const PATCH = route(async (req, p) => {
  const ctx = await gate();
  const input = await body(req, z.union([setIdeaStatusSchema, setIdeaHiddenSchema]));
  return 'status' in input ? adminSetIdeaStatus(ctx, p.id, input) : adminSetIdeaHidden(ctx, p.id, input.hidden);
}, { limit: { name: 'admin-idea', max: 120, windowMs: 60_000 } });

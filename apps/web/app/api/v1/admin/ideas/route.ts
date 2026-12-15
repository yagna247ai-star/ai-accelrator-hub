import { NextRequest } from 'next/server';
import { route } from '@/lib/server/http';
import { requireCtx, hasPerm } from '@/lib/server/context';
import { forbidden } from '@/lib/server/errors';
import { requireModuleOn } from '@/lib/domain/customize';
import { adminListIdeas, adminListIdeasSchema } from '@/lib/domain/ideas';
export const GET = route(async (req: NextRequest) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.ideas');
  if (!hasPerm(ctx, 'institute:manage')) throw forbidden();
  return adminListIdeas(ctx, adminListIdeasSchema.parse(Object.fromEntries(req.nextUrl.searchParams)));
});

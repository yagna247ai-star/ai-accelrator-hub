import { NextRequest } from 'next/server';
import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { requireModuleOn } from '@/lib/domain/customize';
import { similarIdeasFor } from '@/lib/domain/ideas';
/** Up to 5 ideas that look like the title being typed (spec section 8). */
export const GET = route(async (req: NextRequest) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.ideas');
  return similarIdeasFor(ctx, (req.nextUrl.searchParams.get('q') || '').slice(0, 300));
}, { limit: { name: 'idea-similar', max: 30, windowMs: 60_000 } });

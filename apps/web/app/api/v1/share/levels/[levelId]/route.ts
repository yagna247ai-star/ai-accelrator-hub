// docs/MILESTONE_FEED_SPEC.md: the share text and encouragement for the learner's own approved level. Never cached.
import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { shareCard } from '@/lib/domain/milestone';

export const GET = route(async (_req, p) => {
  const r = await shareCard(await requireCtx(), p.levelId);
  return Response.json(r, { headers: { 'Cache-Control': 'private, no-store' } });
}, { limit: { name: 'share-card', max: 60, windowMs: 60_000 } });

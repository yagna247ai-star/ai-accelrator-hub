// docs/MILESTONE_FEED_SPEC.md: the 1080x1080 share picture of the learner's own approved level. First name, level, title, journey only.
import { ImageResponse } from 'next/og';
import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { shareCard } from '@/lib/domain/milestone';
import { cardElement } from '@/components/share/cardElement';

export const runtime = 'nodejs';

export const GET = route(async (_req, p) => {
  const { card } = await shareCard(await requireCtx(), p.levelId);
  const img = new ImageResponse(cardElement(card), { width: 1080, height: 1080 });
  return new Response(img.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline; filename="my-level-win.png"', 'X-Content-Type-Options': 'nosniff' } });
}, { limit: { name: 'share-image', max: 30, windowMs: 60_000 } });

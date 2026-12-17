import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { readCard } from '@/lib/domain/seasonPath';

/**
 * docs/HACKATHON_SEASON_TEMPLATE_SPEC.md AC-3, AC-4 and docs/HACKATHON_SEASON_PROJECT_SPEC.md AC-3: mark one card read,
 * or a read, do, prompt or check step done (`checked` = items ticked). The last one completes the activity and gives its points once.
 */
const input = z.object({ level: z.number().int().min(0).max(6), key: z.string().regex(/^[a-z0-9-]{2,40}$/), card: z.number().int().min(0).max(200), checked: z.number().int().min(0).max(20).optional() });
export const POST = route(async (req, p) => readCard(await requireCtx(), p.id, await body(req, input)), { limit: { name: 'season-cards', max: 120, windowMs: 60_000 } });

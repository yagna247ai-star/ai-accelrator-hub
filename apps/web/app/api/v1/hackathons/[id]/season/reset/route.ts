import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { resetActivity } from '@/lib/domain/seasonPath';

/** docs/HACKATHON_SEASON_TEMPLATE_SPEC.md AC-5: start an activity again; points already given stay given. */
const input = z.object({ level: z.number().int().min(1).max(6), key: z.string().regex(/^[a-z0-9-]{2,40}$/) });
export const POST = route(async (req, p) => resetActivity(await requireCtx(), p.id, await body(req, input)), { limit: { name: 'season-reset', max: 30, windowMs: 60_000 } });

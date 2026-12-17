import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { saveSelfRatings } from '@/lib/domain/capabilityPlacement';

/** docs/CAPABILITY_PLACEMENT_SPEC.md AC-1: rate each skill None (0), Basic (1), Working (2) or Strong (3). */
const input = z.object({ ratings: z.record(z.string().max(40), z.number().int().min(0).max(3).nullable()) });
export const POST = route(async (req) => saveSelfRatings(await requireCtx(), (await body(req, input)).ratings), { limit: { name: 'capability-self', max: 30, windowMs: 60_000 } });

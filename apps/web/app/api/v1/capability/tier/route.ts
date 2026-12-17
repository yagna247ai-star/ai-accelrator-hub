import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { chooseTier } from '@/lib/domain/capabilityPlacement';

/** docs/CAPABILITY_PLACEMENT_SPEC.md AC-10: a learner steps down to the standard version of a level. */
const input = z.object({ levelCode: z.string().min(1).max(60), tier: z.string().max(20) });
export const POST = route(async (req) => { const ctx = await requireCtx(); const b = await body(req, input); return chooseTier(ctx, b.levelCode, b.tier); }, { limit: { name: 'capability-tier', max: 20, windowMs: 60_000 } });

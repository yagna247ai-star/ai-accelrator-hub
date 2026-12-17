import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { overrideTier } from '@/lib/domain/capabilityPlacement';

/** docs/CAPABILITY_PLACEMENT_SPEC.md AC-9: staff set a learner's tier for a level, or clear it (cohort:manage). */
const input = z.object({ userId: z.string().min(1).max(60), levelCode: z.string().min(1).max(60), tier: z.enum(['standard', 'advanced']).nullable() });
export const PUT = route(async (req) => { const ctx = await requireCtx(); const b = await body(req, input); return overrideTier(ctx, b.userId, b.levelCode, b.tier); }, { limit: { name: 'capability-override', max: 60, windowMs: 60_000 } });

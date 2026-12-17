import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { placementCheck, submitPlacement } from '@/lib/domain/capabilityPlacement';

/** docs/CAPABILITY_PLACEMENT_SPEC.md AC-2 to AC-4: a skill's four questions (no answers), and grading one attempt a day. */
export const GET = route(async (req) => placementCheck(await requireCtx(), req.nextUrl.searchParams.get('skill')));

const input = z.object({ skill: z.string().max(40), answers: z.array(z.number().int().min(0).max(9)).max(10) });
export const POST = route(async (req) => { const ctx = await requireCtx(); const b = await body(req, input); return submitPlacement(ctx, b.skill, b.answers); }, { limit: { name: 'capability-placement', max: 20, windowMs: 60_000 } });

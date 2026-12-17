import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { submitProof } from '@/lib/domain/seasonPath';

/** docs/HACKATHON_SEASON_PROJECT_SPEC.md AC-6, AC-7: check a proof (rules, then AI), store the try, finish the step when it passes. */
const input = z.object({ level: z.number().int().min(0).max(6), key: z.string().regex(/^[a-z0-9-]{2,40}$/), step: z.number().int().min(0).max(200), content: z.string().trim().min(1, 'Add your proof.').max(8000) });
export const maxDuration = 60;
export const POST = route(async (req, p) => submitProof(await requireCtx(), p.id, await body(req, input)), { limit: { name: 'season-proof', max: 20, windowMs: 60_000 } });

import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { generateStep } from '@/lib/domain/seasonPath';

/** docs/HACKATHON_SEASON_PROJECT_SPEC.md AC-5: the AI fills a generate step from the participant's answers, or returns manual. */
const input = z.object({ level: z.number().int().min(0).max(6), key: z.string().regex(/^[a-z0-9-]{2,40}$/), step: z.number().int().min(0).max(200) });
export const maxDuration = 60;
export const POST = route(async (req, p) => generateStep(await requireCtx(), p.id, await body(req, input)), { limit: { name: 'season-generate', max: 10, windowMs: 60_000 } });

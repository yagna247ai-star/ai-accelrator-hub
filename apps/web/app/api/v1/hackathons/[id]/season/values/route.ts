import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { saveValues } from '@/lib/domain/seasonPath';

/** docs/HACKATHON_SEASON_PROJECT_SPEC.md AC-4: save an ask step's answers, or a generate step's (edited) values; the step is then done. */
const input = z.object({
  level: z.number().int().min(0).max(6), key: z.string().regex(/^[a-z0-9-]{2,40}$/), step: z.number().int().min(0).max(200),
  values: z.record(z.string().max(30), z.string().max(600)).refine(v => Object.keys(v).length <= 12, 'At most 12 values at a time.'),
});
export const POST = route(async (req, p) => saveValues(await requireCtx(), p.id, await body(req, input)), { limit: { name: 'season-values', max: 60, windowMs: 60_000 } });

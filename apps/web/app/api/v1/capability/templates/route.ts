import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { saveTemplate } from '@/lib/domain/capabilityPlacement';

/** docs/CAPABILITY_PLACEMENT_SPEC.md AC-13: save a level's advanced tier template (cohort:manage). */
const input = z.object({
  levelCode: z.string().min(1).max(60), name: z.string().max(80), skill: z.string().max(40), threshold: z.number().int(),
  rules: z.object({ plans: z.boolean(), code: z.boolean(), fixes: z.boolean(), samples: z.boolean() }), active: z.boolean(),
});
export const PUT = route(async (req) => { const ctx = await requireCtx(); const { levelCode, ...t } = await body(req, input); return saveTemplate(ctx, levelCode, t); }, { limit: { name: 'capability-templates', max: 60, windowMs: 60_000 } });

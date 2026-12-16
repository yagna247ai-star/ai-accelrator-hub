import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { reviewBuilder } from '@/lib/domain/hackathonBuilder';

/** Named SLN mentor signs off the challenges before publish (decision 7). */
export const POST = route(async (req, p) => reviewBuilder(await requirePerm('cohort:manage'), p.id, (await body(req, z.object({ reviewerName: z.string().max(200) }))).reviewerName), { limit: { name: 'builder', max: 30, windowMs: 60_000 } });

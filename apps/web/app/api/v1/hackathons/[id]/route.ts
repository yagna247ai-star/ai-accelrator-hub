import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx, requirePerm } from '@/lib/server/context';
import { hackathonBoard, setHackathonCohort } from '@/lib/domain/hackathon';

export const GET = route(async (_r, p) => hackathonBoard(await requireCtx(), p.id));
/** Staff give a hackathon one cohort, before it has a season. */
export const PATCH = route(async (req, p) => setHackathonCohort(await requirePerm('cohort:manage'), p.id, (await body(req, z.object({ cohortId: z.string().min(1).max(64) }))).cohortId), { limit: { name: 'hackathon-cohort', max: 20, windowMs: 60_000 } });

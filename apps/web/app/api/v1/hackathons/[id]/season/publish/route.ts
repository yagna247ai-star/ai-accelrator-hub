import { route } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { publishSeason } from '@/lib/domain/hackathonSeason';

/** docs/specs/HACKATHON_MODULES_SPEC.md: publish a saved season once every week has a published course activity. */
export const POST = route(async (_r, p) => publishSeason(await requirePerm('cohort:manage'), p.id), { limit: { name: 'season', max: 30, windowMs: 60_000 } });

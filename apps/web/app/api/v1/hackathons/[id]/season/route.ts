import { route, body } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { seasonConfigSchema } from '@/lib/domain/hackathonSeasonCore';
import { seasonEditor, saveSeason } from '@/lib/domain/hackathonSeason';

/** docs/specs/HACKATHON_MODULES_SPEC.md: staff read and save a hackathon's season (draft until published). */
export const GET = route(async (_r, p) => seasonEditor(await requirePerm('cohort:manage'), p.id));
export const PUT = route(async (req, p) => saveSeason(await requirePerm('cohort:manage'), p.id, await body(req, seasonConfigSchema)), { limit: { name: 'season', max: 30, windowMs: 60_000 } });

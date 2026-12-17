import { route } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { listTemplates } from '@/lib/domain/seasonPath';

/** docs/HACKATHON_SEASON_TEMPLATE_SPEC.md AC-18: built-in season templates and this institution's own. */
export const GET = route(async () => listTemplates(await requirePerm('cohort:manage')));

import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { staffMatrix } from '@/lib/domain/capabilityPlacement';

/** docs/CAPABILITY_PLACEMENT_SPEC.md §3.8: tier templates and every visible learner's skill scores and tiers (cohort:read). */
export const GET = route(async () => staffMatrix(await requireCtx()));

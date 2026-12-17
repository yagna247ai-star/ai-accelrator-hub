import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { myMatrix } from '@/lib/domain/capabilityPlacement';

/** docs/CAPABILITY_PLACEMENT_SPEC.md §5: the learner's skill scores, evidence and tiers. */
export const GET = route(async () => myMatrix(await requireCtx()));

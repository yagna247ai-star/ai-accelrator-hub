import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { teamsRetired } from '@/lib/domain/hackathon';

/** Retired: hackathons are individual (docs/HACKATHON_INDIVIDUAL_SPEC.md rule 8). Answers 410. */
export const POST = route(async () => { await requireCtx(); return teamsRetired(); });

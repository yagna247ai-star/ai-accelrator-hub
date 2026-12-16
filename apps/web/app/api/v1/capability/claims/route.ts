import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { badRequest } from '@/lib/server/errors';
import { listClaims, deleteResumeClaims } from '@/lib/domain/capabilityClaims';

/** docs/CAPABILITY_CLAIMS_SPEC.md §4.2: the learner's own claims, and deletion of their resume claims (AC-7). */
export const GET = route(async () => listClaims(await requireCtx()));

export const DELETE = route(async (req) => {
  const source = req.nextUrl.searchParams.get('source');
  if (source !== 'resume') throw badRequest('Only resume claims can be deleted here.');
  return deleteResumeClaims(await requireCtx());
});

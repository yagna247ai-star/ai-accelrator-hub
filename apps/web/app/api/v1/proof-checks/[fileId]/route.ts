import { NextRequest } from 'next/server';
import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { decideProof } from '@/lib/domain/proofConfirm';
// Staff look at a flagged screenshot proof: it is fine, or the learner is asked for a new one (docs/PROOF_CONFIRM_SPEC.md).
const schema = z.object({ ok: z.boolean(), note: z.string().trim().max(500).optional() });
export const POST = route(async (req: NextRequest, p) => decideProof(await requirePerm('review:decide'), p.fileId, await body(req, schema)), { limit: { name: 'proof-check', max: 120, windowMs: 60_000 } });

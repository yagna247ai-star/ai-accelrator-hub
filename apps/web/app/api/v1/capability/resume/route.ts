import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { saveResumeClaims } from '@/lib/domain/capabilityClaims';

/**
 * docs/CAPABILITY_CLAIMS_SPEC.md §4.2: parse a resume in memory and keep only the mapped claims.
 * The text is not echoed back, logged or stored. Limit checks happen in the domain (AC-10).
 */
export const POST = route(async (req) => {
  const { text } = await body(req, z.object({ text: z.string() }));
  return saveResumeClaims(await requireCtx(), text);
}, { limit: { name: 'capability-resume', max: 10, windowMs: 60_000 } });

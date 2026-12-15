import { NextRequest } from 'next/server';
import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { bulkAdd, previewBulkAdd } from '@/lib/domain/invitations';
/** confirm=false: preview only, nothing is written. confirm=true: create invitations for the valid rows. */
const schema = z.object({ text: z.string().max(200_000), cohortId: z.string().max(40).nullable().optional(), confirm: z.boolean().optional() });
export const POST = route(async (req: NextRequest) => {
  const ctx = await requireCtx(); const b = await body(req, schema);
  return b.confirm ? bulkAdd(ctx, b.text, b.cohortId ?? null) : previewBulkAdd(ctx, b.text, b.cohortId ?? null);
});

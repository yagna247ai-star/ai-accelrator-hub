import { NextRequest } from 'next/server';
import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { getCustomize, setCustomize } from '@/lib/domain/customize';
// Which modules and sub-modules are OFF for this institution. Unknown and required keys are dropped, not refused.
const schema = z.object({ hidden: z.array(z.string().max(60)).max(100) });
export const GET = route(async () => getCustomize(await requireCtx()));
export const PUT = route(async (req: NextRequest) => setCustomize(await requireCtx(), (await body(req, schema)).hidden));

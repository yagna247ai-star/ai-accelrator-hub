// docs/RESOURCES_MODULE_SPEC.md P1b: mark one of my actions done, dropped or open again. Only the owner can.
import { NextRequest } from 'next/server';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { actionStatusSchema, setActionStatus } from '@/lib/domain/resources';
export const PATCH = route(async (req: NextRequest, p) => setActionStatus(await requireCtx(), p.id, (await body(req, actionStatusSchema)).status), { limit: { name: 'resources-action-set', max: 60, windowMs: 3_600_000 } });

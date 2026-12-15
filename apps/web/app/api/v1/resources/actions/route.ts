// docs/RESOURCES_MODULE_SPEC.md P1b: add one of my own "next time I will" actions for a level.
import { NextRequest } from 'next/server';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { actionSchema, addAction } from '@/lib/domain/resources';
export const POST = route(async (req: NextRequest) => addAction(await requireCtx(), await body(req, actionSchema)), { limit: { name: 'resources-action-add', max: 30, windowMs: 3_600_000 } });

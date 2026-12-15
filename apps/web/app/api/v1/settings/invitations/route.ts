import { NextRequest } from 'next/server';
import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { inviteByEmail, listInvitations } from '@/lib/domain/invitations';
export const GET = route(async () => ({ invitations: await listInvitations(await requireCtx()) }));
const schema = z.object({ email: z.string().max(254), name: z.string().max(100).optional(), role: z.enum(['tenant_admin', 'learner']).optional(), cohortId: z.string().max(40).nullable().optional() });
export const POST = route(async (req: NextRequest) => inviteByEmail(await requireCtx(), await body(req, schema)));

import { NextRequest } from 'next/server';
import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { resendInvitation, withdrawInvitation } from '@/lib/domain/invitations';
export const POST = route(async (_req: NextRequest, p) => resendInvitation(await requireCtx(), p.id));
export const DELETE = route(async (_req: NextRequest, p) => withdrawInvitation(await requireCtx(), p.id));

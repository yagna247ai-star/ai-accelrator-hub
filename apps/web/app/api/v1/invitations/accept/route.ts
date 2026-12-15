import { NextRequest } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { route, body } from '@/lib/server/http';
import { unauthorized } from '@/lib/server/errors';
import { acceptInvitation } from '@/lib/domain/invitations';
const schema = z.object({ token: z.string().min(10).max(80) });
export const POST = route(async (req: NextRequest) => {
  const userId = ((await auth())?.user as { id?: string } | undefined)?.id;
  if (!userId) throw unauthorized();
  return acceptInvitation({ userId }, (await body(req, schema)).token);
});

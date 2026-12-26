import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { route, body } from '@/lib/server/http';
import { unauthorized } from '@/lib/server/errors';
import { acceptInvitation } from '@/lib/domain/invitations';
import { signTenant } from '@/lib/domain/institutionsCore';
const schema = z.object({ token: z.string().min(10).max(80) });
export const POST = route(async (req: NextRequest) => {
  const userId = ((await auth())?.user as { id?: string } | undefined)?.id;
  if (!userId) throw unauthorized();
  const r = await acceptInvitation({ userId }, (await body(req, schema)).token);
  // Open the institution that invited them (docs/HACKATHON_GUEST_SPEC.md rule 10), not whichever one they used before.
  const res = NextResponse.json(r);
  res.cookies.set('aih_tenant', signTenant(r.tenantId, process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || 'dev-only-insecure-secret-not-for-production-use'), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 30 * 86400 });
  return res;
});

// docs/HACKATHON_GUEST_SPEC.md rule 10: a signed-in person joins a hackathon by its join link, then switches to that institution.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { route, body } from '@/lib/server/http';
import { unauthorized } from '@/lib/server/errors';
import { joinByCode, describeJoinCode } from '@/lib/domain/hackathonGuest';
import { notFound } from '@/lib/server/errors';
import { signTenant } from '@/lib/domain/institutionsCore';
const schema = z.object({ code: z.string().trim().max(40) });
export const POST = route(async (req: NextRequest) => {
  const userId = ((await auth())?.user as { id?: string } | undefined)?.id; // not requireCtx: the person may have no institution yet
  if (!userId) throw unauthorized();
  const r = await joinByCode({ userId }, (await body(req, schema)).code);
  const res = NextResponse.json({ ok: true, href: `/hackathons/${r.slug}`, plan: r.plan });
  res.cookies.set('aih_tenant', signTenant(r.tenantId, process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || 'dev-only-insecure-secret-not-for-production-use'), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 30 * 86400 });
  return res;
}, { limit: { name: 'hackathon-join', max: 10, windowMs: 15 * 60_000 } });

/** Public: the title and institution a join code opens (rule 9), for the sign-up page. Nothing else is shown. */
export const GET = route(async (req: NextRequest) => {
  const d = await describeJoinCode(req.nextUrl.searchParams.get('code') || '');
  if (!d) throw notFound('This join link does not work. Ask the organiser for a new one.');
  return d;
}, { limit: { name: 'hackathon-join-read', max: 60, windowMs: 15 * 60_000 } });

// docs/PROFILE_TOOLS_SPEC.md §4: turn profile text into a self-contained web page. Stateless: nothing is stored or logged.
import { NextRequest } from 'next/server';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { buildSite, siteSchema } from '@/lib/domain/profileTools';
export const POST = route(async (req: NextRequest) => buildSite(await requireCtx(), await body(req, siteSchema)), { limit: { name: 'tools-site', max: 30, windowMs: 3_600_000 } });

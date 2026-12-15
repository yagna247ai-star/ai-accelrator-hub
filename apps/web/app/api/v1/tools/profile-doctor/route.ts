// docs/PROFILE_TOOLS_SPEC.md §4: check a resume and/or LinkedIn profile text. Stateless: nothing is stored or logged.
import { NextRequest } from 'next/server';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { doctorSchema, runDoctor } from '@/lib/domain/profileTools';
export const POST = route(async (req: NextRequest) => runDoctor(await requireCtx(), await body(req, doctorSchema)), { limit: { name: 'tools-doctor', max: 20, windowMs: 3_600_000 } });

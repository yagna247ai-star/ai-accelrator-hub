import { NextRequest } from 'next/server';
import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { offerCourse } from '@/lib/domain/setup';
// An institution admin offers a catalogue course to their learners (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md step 2).
const schema = z.object({ slug: z.string().trim().min(1).max(60).regex(/^[a-z0-9-]+$/) });
export const POST = route(async (req: NextRequest) => offerCourse(await requireCtx(), (await body(req, schema)).slug), { limit: { name: 'course-offer', max: 30, windowMs: 60 * 60_000 } });

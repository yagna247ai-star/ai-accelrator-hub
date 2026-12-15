import { NextRequest } from 'next/server';
import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { openCoursesFor, startOwnCourse } from '@/lib/domain/journeyAccess';
// A learner with no course sees what is open and starts one (docs/REGISTRATION_REDESIGN_SPEC.md). Switching later is an admin action.
const schema = z.object({ slug: z.string().trim().min(1).max(60).regex(/^[a-z0-9-]+$/), trackAck: z.boolean().optional() });
export const GET = route(async () => {
  const r = await openCoursesFor(await requirePerm('learn:self'));
  return { enrolled: r.enrolled, courses: r.courses.map(({ id: _id, fromTenantId: _from, ...c }) => c) };
});
export const POST = route(async (req: NextRequest) => startOwnCourse(await requirePerm('learn:self'), await body(req, schema)), { limit: { name: 'course-start', max: 10, windowMs: 60 * 60_000 } });

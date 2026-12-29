// docs/SCHEDULE_HISTORY_SPEC.md: the signed-in learner's own schedule for a week or a month.
import { NextRequest } from 'next/server';
import { route } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { journeyOverview } from '@/lib/domain/journey';
import { currentLevel, learnerSchedule } from '@/lib/domain/cohortWeek';
import { parseScheduleQuery } from '@/lib/domain/scheduleCore';
import { notFound } from '@/lib/server/errors';

export const GET = route(async (req: NextRequest) => {
  const ctx = await requirePerm('learn:self');
  const q = req.nextUrl.searchParams;
  const level = currentLevel((await journeyOverview(ctx)).levels);
  const s = level ? await learnerSchedule(ctx, { id: level.id, code: level.code }, parseScheduleQuery({ view: q.get('view'), date: q.get('date') })) : null;
  if (!s) throw notFound('You have no class schedule yet.');
  return s;
}, { limit: { name: 'schedule', max: 120, windowMs: 60_000 } });

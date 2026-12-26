/**
 * Hackathon analytics (docs/HACKATHON_ANALYTICS_SPEC.md): loads one hackathon's season records for staff and hands them to the
 * pure rules in hackathonAnalyticsCore.ts. Reads only; changes nothing.
 */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { forbidden, notFound } from '@/lib/server/errors';
import { audienceOf } from './hackathonSeasonCore';
import { readPath } from './seasonPath';
import { GUEST_ROLE } from './hackathonGuestCore';
import { buildAnalytics, type PersonType } from './hackathonAnalyticsCore';

export const mayOpenAnalytics = (ctx: Ctx) => hasPerm(ctx, 'cohort:manage') || hasPerm(ctx, 'analytics:read');

export async function hackathonAnalytics(ctx: Ctx, hackathonId: string, now = new Date()) {
  if (!mayOpenAnalytics(ctx)) throw forbidden('Only staff can see hackathon analytics.');
  const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: ctx.tenantId }, select: { id: true, title: true, slug: true, cohortId: true, season: { select: { id: true, configJson: true, publishedAt: true } } } });
  if (!h) throw notFound('Hackathon not found.');
  const base = { hackathon: { id: h.id, title: h.title, slug: h.slug }, published: !!h.season?.publishedAt };
  if (!h.season) return { ...base, problem: 'This hackathon has no season yet.' as const, data: null };
  const path = readPath(h.season.configJson);
  if (!path) return { ...base, problem: 'The season has no path yet.' as const, data: null };
  const seasonId = h.season.id;
  const everyone = audienceOf(h.season.configJson) === 'everyone';

  // Rule 2: learners and team leads who can see the season, plus this hackathon's guests. Staff are never counted.
  const learnerRoles = { role: { code: { in: ['learner', 'team_lead'] } } };
  const [members, guests] = await Promise.all([
    prisma.membership.findMany({
      where: {
        tenantId: ctx.tenantId, status: 'active', ...learnerRoles,
        ...(everyone ? {} : { OR: [{ cohortId: h.cohortId ?? '__none__' }, { user: { enrollments: { some: { tenantId: ctx.tenantId, cohortId: h.cohortId ?? '__none__', state: { in: ['active', 'completed'] } } } } }] }),
      },
      select: { userId: true, user: { select: { name: true, email: true } } },
    }),
    prisma.hackathonGuest.findMany({ where: { tenantId: ctx.tenantId, hackathonId: h.id }, select: { userId: true } }),
  ]);
  const guestIds = guests.map(g => g.userId);
  const guestMembers = guestIds.length ? await prisma.membership.findMany({
    where: { tenantId: ctx.tenantId, userId: { in: guestIds }, status: 'active', role: { code: GUEST_ROLE } },
    select: { userId: true, user: { select: { name: true, email: true } } },
  }) : [];
  const people = new Map<string, { userId: string; name: string; type: PersonType }>();
  for (const m of members) people.set(m.userId, { userId: m.userId, name: m.user.name || m.user.email, type: 'member' });
  for (const m of guestMembers) if (!people.has(m.userId)) people.set(m.userId, { userId: m.userId, name: m.user.name || m.user.email, type: 'guest' });

  const [progress, proofs, entriesSubmitted, peerReviews] = await Promise.all([
    prisma.seasonActivityProgress.findMany({ where: { tenantId: ctx.tenantId, seasonId }, select: { userId: true, activityKey: true, completedAt: true, xp: true, updatedAt: true } }),
    prisma.seasonStepProof.findMany({ where: { tenantId: ctx.tenantId, seasonId }, select: { userId: true, activityKey: true, step: true, passed: true, createdAt: true }, orderBy: { createdAt: 'asc' } }),
    prisma.hackathonEntry.count({ where: { hackathonId: h.id, state: { not: 'draft' } } }),
    prisma.peerReview.count({ where: { entry: { hackathonId: h.id } } }),
  ]);

  const data = buildAnalytics({
    levels: path.levels.map(l => ({ week: l.week, title: l.title, activities: l.activities.map(a => ({ key: a.key, title: a.title })) })),
    people: [...people.values()], progress, proofs, entriesSubmitted, peerReviews, now,
  });
  return { ...base, problem: null, data };
}

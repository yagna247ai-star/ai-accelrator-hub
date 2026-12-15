/** Reads an institution's setup from the database for the checklist (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md). */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { forbidden, badRequest } from '@/lib/server/errors';
import { audit } from '@/lib/server/audit';
import { courseIn, parseSettings, signupCourses } from './journeyAccess';
import { setupStatus, type SetupSnapshot } from './setupCore';
import { isMandatory, MANDATORY_SLUGS, MANDATORY_TITLE } from './courseCatalogCore';
import { explainCourse } from './courseWhyCore';
import { courseReadiness, type Readiness } from './contentReadinessCore';

const need = (ctx: Ctx) => { if (!hasPerm(ctx, 'institute:manage')) throw forbidden('Only an institution admin can open setup.'); };
const STAFF = ['mentor', 'reviewer', 'instructor'];

export async function setupSnapshot(ctx: Ctx): Promise<SetupSnapshot> {
  need(ctx);
  return snapshotFor(ctx.tenantId);
}

/** Every institution's setup progress, for the Super Admin's Institutions list. */
export async function institutionProgress(ctx: Ctx): Promise<Record<string, { done: number; total: number; next: string | null }>> {
  if (!ctx.superAdmin) throw forbidden('Only a Super Admin can see every institution.');
  const ids = (await prisma.tenant.findMany({ select: { id: true } })).map(t => t.id);
  const out: Record<string, { done: number; total: number; next: string | null }> = {};
  for (const id of ids) {
    const st = setupStatus(await snapshotFor(id));
    out[id] = { done: st.doneCount, total: st.total, next: st.next ? st.steps.find(x => x.id === st.next)?.title ?? null : null };
  }
  return out;
}

async function snapshotFor(t: string): Promise<SetupSnapshot> {
  const [tenant, admins, staff, learners, journeys, cohorts, levelsTotal, levelsPublished] = await Promise.all([
    prisma.tenant.findUniqueOrThrow({ where: { id: t }, select: { code: true, type: true, settings: true } }),
    prisma.membership.count({ where: { tenantId: t, status: 'active', role: { code: 'tenant_admin' } } }),
    prisma.membership.count({ where: { tenantId: t, status: 'active', role: { code: { in: STAFF } } } }),
    prisma.membership.count({ where: { tenantId: t, status: 'active', role: { code: 'learner' } } }),
    prisma.journey.findMany({ where: { tenantId: t, isPublished: true }, select: { slug: true, levels: { where: { idx: 1 }, select: { id: true } } } }),
    prisma.cohort.findMany({ where: { tenantId: t }, select: { journeyId: true, startDate: true } }),
    prisma.level.count({ where: { tenantId: t, journey: { isPublished: true } } }),
    prisma.level.count({ where: { tenantId: t, isPublished: true, journey: { isPublished: true } } }),
  ]);
  const chosen = parseSettings(tenant.settings).defaultJourneySlug;
  return {
    selfServe: tenant.type === 'platform',
    institution: { hasCode: !!tenant.code, hasAdmin: admins > 0 },
    courses: { offered: journeys.length, withLevel1: journeys.filter(j => j.levels.length).length, hasDefault: journeys.length === 1 || (typeof chosen === 'string' && journeys.some(j => j.slug === chosen)) },
    cohorts: { total: cohorts.length, withCourse: cohorts.filter(c => c.journeyId).length, withoutCourse: cohorts.filter(c => !c.journeyId).length, withDate: cohorts.filter(c => c.startDate).length },
    content: { levelsTotal, levelsPublished },
    people: { staff, learners },
  };
}

/** Catalogue courses this institution does not run yet, as the tiles learners would see. */
export async function offerableCourses(ctx: Ctx) {
  need(ctx);
  return (await signupCourses(prisma, ctx.tenantId)).filter(c => c.fromTenantId !== ctx.tenantId).map(({ id: _id, fromTenantId: _from, ...c }) => c);
}

/** "Offer this course": the institution gets its own published copy (made once, reused), as it does on a learner's first pick. */
export async function offerCourse(ctx: Ctx, slug: string) {
  need(ctx);
  const course = (await signupCourses(prisma, ctx.tenantId)).find(c => c.slug === slug);
  if (!course) throw badRequest('That course is not in the catalogue, or this institution already hides it.');
  if (course.fromTenantId === ctx.tenantId) return { ok: true as const, already: true as const };
  await courseIn(ctx.tenantId, course, ctx.userId);
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'journey.offered', resourceType: 'Journey', resourceId: course.id, after: { slug } });
  return { ok: true as const, already: false as const };
}

/** Super Admin: every journey that matches a mandatory course (by slug or title) in any institution, and why it is or is not offered. */
export async function mandatoryCourseCheck(ctx: Ctx) {
  if (!ctx.superAdmin) throw forbidden('Only a Super Admin can run this check.');
  const rows = await prisma.journey.findMany({
    where: { OR: [{ slug: { in: MANDATORY_SLUGS } }, { title: { contains: MANDATORY_TITLE, mode: 'insensitive' } }] },
    select: { slug: true, title: true, isPublished: true, tenant: { select: { name: true, slug: true, status: true } }, levels: { select: { idx: true }, orderBy: { idx: 'asc' } } },
    orderBy: { createdAt: 'asc' },
  });
  const catSlug = process.env.DEFAULT_TENANT_SLUG ?? null;
  const cat = catSlug ? await prisma.tenant.findFirst({ where: { slug: catSlug }, select: { name: true, status: true } }) : null;
  const listed = (await signupCourses(prisma, ctx.tenantId)).filter(isMandatory).map(c => c.slug);
  return {
    catalogue: { setting: catSlug, found: cat ? `${cat.name} (${cat.status})` : null },
    listedHere: listed,
    journeys: rows.map(r => ({ ...explainCourse({ slug: r.slug, title: r.title, tenantName: r.tenant.name, tenantSlug: r.tenant.slug, tenantStatus: r.tenant.status, published: r.isPublished, levelIdxs: r.levels.map(l => l.idx) }), slug: r.slug, title: r.title, institution: `${r.tenant.name} (${r.tenant.slug})`, levels: r.levels.length })),
  };
}

/** Per published course: are its levels published and built, and how many days have materials (step 4 of the checklist). */
export async function contentReadiness(ctx: Ctx): Promise<({ id: string; title: string } & Readiness)[]> {
  need(ctx);
  const journeys = await prisma.journey.findMany({ where: { tenantId: ctx.tenantId, isPublished: true }, orderBy: { title: 'asc' }, select: { id: true, title: true,
    levels: { orderBy: { idx: 'asc' }, select: { idx: true, title: true, isPublished: true, _count: { select: { activities: true } }, contents: { select: { id: true } } } } } });
  const ids = journeys.flatMap(j => j.levels.flatMap(l => l.contents.map(c => c.id)));
  const withMaterial = new Set((ids.length ? await prisma.dayMaterial.groupBy({ by: ['contentId'], where: { contentId: { in: ids } } }) : []).map(m => m.contentId));
  return journeys.map(j => ({ id: j.id, title: j.title, ...courseReadiness(j.levels.map(l => ({
    idx: l.idx, title: `Level ${l.idx}`, published: l.isPublished, activities: l._count.activities, days: l.contents.length, daysWithMaterial: l.contents.filter(c => withMaterial.has(c.id)).length,
  }))) }));
}

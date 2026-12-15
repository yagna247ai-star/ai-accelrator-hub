import { requirePerm } from '@/lib/server/context';
import { guarded } from '@/lib/server/page';
import { prisma } from '@/lib/prisma';
import { listCohortsAdmin } from '@/lib/domain/settingsAdmin';
import { CohortSettings } from '@/components/settings/CohortSettings';

export const metadata = { title: 'Cohort settings' };
async function Cohorts() {
  const ctx = await requirePerm('cohort:manage');
  const [cohorts, courses, staff] = await Promise.all([listCohortsAdmin(ctx), prisma.journey.findMany({ where: { tenantId: ctx.tenantId, isPublished: true }, orderBy: { title: 'asc' }, select: { id: true, title: true } }),
    prisma.membership.findMany({ where: { tenantId: ctx.tenantId, status: 'active', role: { code: { in: ['mentor', 'reviewer', 'instructor'] } } }, select: { userId: true, user: { select: { name: true, email: true } } }, orderBy: { createdAt: 'asc' } })]);
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle">Cohorts</h1><p className="desc">Groups of learners who start together. A cohort follows one course. Learners join it with its invite code or its batch link. Schedule workshops and hackathons in <a className="link" href="/admin/cohorts">Cohorts &amp; sessions</a>.</p></section>
    <div style={{ marginTop: 18 }}><CohortSettings rows={JSON.parse(JSON.stringify(cohorts))} courses={courses} staff={staff.map(m => ({ id: m.userId, name: m.user.name ?? m.user.email }))} /></div>
  </>);
}
export default guarded(Cohorts);

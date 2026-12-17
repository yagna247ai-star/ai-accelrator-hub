import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requirePerm } from '@/lib/server/context';
import { guarded } from '@/lib/server/page';
import { seasonEditor } from '@/lib/domain/hackathonSeason';
import { SeasonBuilder } from '@/components/admin/SeasonBuilder';
import { pathEditor } from '@/lib/domain/seasonPath';
import { SeasonPathEditor } from '@/components/admin/SeasonPathEditor';
import { HackathonCohortPicker } from '@/components/admin/HackathonCohortPicker';
import { prisma } from '@/lib/prisma';

export const metadata = { title: 'Season builder' };
export const dynamic = 'force-dynamic';

/** docs/specs/HACKATHON_MODULES_SPEC.md §5: choose dates, weekly tasks, sessions and Demo Day; preview; save; publish. */
async function SeasonPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePerm('cohort:manage');
  const { id } = await params;
  let d;
  try { d = await seasonEditor(ctx, id); } catch { notFound(); }
  const pe = d.cohort ? await pathEditor(ctx, id) : null;
  const cohorts = d.cohort ? [] : await prisma.cohort.findMany({ where: { tenantId: ctx.tenantId }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  return (<>
    <section className="ph ph-plain">
      <h1 id="pageTitle">Season · {d.hackathon.title}</h1>
      <p className="desc">Invite participants, apply the season path template, then set the schedule and publish. Six weekly build tasks plus an unranked Week 0. Learners submit each task on its level activity page, so reviews, points and ranks work as usual. <Link className="link" href="/admin/seasons">← All seasons</Link></p>
    </section>
    <div style={{ marginTop: 18, maxWidth: 960 }}>
      {!d.cohort
        ? <section className="card card-pad"><HackathonCohortPicker hackathonId={d.hackathon.id} cohorts={cohorts} /></section>
        : <>{pe && <SeasonPathEditor hackathonId={d.hackathon.id} slug={d.hackathon.slug} e={pe} />}
          <h2 className="h3" style={{ margin: '22px 0 10px' }}>Schedule, weekly tasks and publishing</h2>
          <SeasonBuilder hackathonId={d.hackathon.id} slug={d.hackathon.slug} cohort={d.cohort} levels={d.levels} initial={d.config} publishedAt={d.publishedAt ? d.publishedAt.toISOString() : null} problems={d.problems} /></>}
    </div>
  </>);
}
export default guarded(SeasonPage);

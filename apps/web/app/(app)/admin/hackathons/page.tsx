import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requirePerm } from '@/lib/server/context';
import { listHackathons } from '@/lib/domain/hackathon';
import { guarded } from '@/lib/server/page';
import { HackathonBuilder } from '@/components/admin/HackathonBuilder';
import { readPath } from '@/lib/domain/seasonPath';

export const metadata = { title: 'Hackathon builder' };
export const dynamic = 'force-dynamic';
async function Hackathons() {
  const ctx = await requirePerm('cohort:manage');
  const [hs, cohorts] = await Promise.all([
    listHackathons(ctx),
    prisma.cohort.findMany({ where: { tenantId: ctx.tenantId }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);
  // Cohort and season of each hackathon, for the list (HACKATHON_SEASON_TEMPLATE_SPEC §3.6: staff preview every hackathon as a learner sees it).
  const extra = new Map((await prisma.hackathon.findMany({
    where: { tenantId: ctx.tenantId },
    select: { id: true, cohort: { select: { name: true } }, season: { select: { publishedAt: true, configJson: true } } },
  })).map(h => [h.id, h]));
  const seasonLabel = (id: string) => {
    const s = extra.get(id)?.season;
    if (!s) return 'No season';
    const p = readPath(s.configJson);
    return `${s.publishedAt ? 'Published' : 'Draft'}${p ? ` · ${p.levels.length} Levels (${p.template})` : ' · no path yet'}`;
  };
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle">Hackathon builder</h1><p className="desc">Create a hackathon for {ctx.tenantName}. New hackathons start as drafts.</p></section>
    <div className="stack gap-16" style={{ marginTop: 18, maxWidth: 860 }}>
      <section className="card card-pad stack gap-8" aria-labelledby="hl">
        <h2 className="h3" id="hl">Hackathons ({hs.length})</h2>
        {hs.length === 0 && <p className="muted small">None yet.</p>}
        {hs.length > 0 && <div style={{ overflowX: 'auto' }}><table className="table small">
          <thead><tr><th>Hackathon</th><th>Cohort</th><th>Status</th><th>Season</th><th>Entries</th><th>Open</th></tr></thead>
          <tbody>{hs.map(h => <tr key={h.id}>
            <td><span className="bold">{h.title}</span><br /><span className="muted xs">/{h.slug}</span></td>
            <td>{extra.get(h.id)?.cohort?.name ?? 'All cohorts'}</td>
            <td>{h.status}</td>
            <td>{seasonLabel(h.id)}</td>
            <td>{h.entries}</td>
            <td style={{ whiteSpace: 'nowrap' }}><Link className="link" href={`/hackathons/${h.slug}`} target="_blank">Preview as learner →</Link><br /><Link className="link" href={`/admin/hackathons/${h.id}/season`}>Season →</Link><br /><Link className="link" href={`/admin/hackathons/${h.id}/guests`}>Guests →</Link><br /><Link className="link" href={`/admin/hackathons/${h.id}/analytics`}>Analytics →</Link></td>
          </tr>)}</tbody>
        </table></div>}
      </section>
      <HackathonBuilder cohorts={cohorts} />
    </div>
  </>);
}
export default guarded(Hackathons);

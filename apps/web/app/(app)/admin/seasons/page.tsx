import Link from 'next/link';
import { requirePerm } from '@/lib/server/context';
import { guarded } from '@/lib/server/page';
import { listSeasons } from '@/lib/domain/hackathonSeason';

export const metadata = { title: 'Seasons' };
export const dynamic = 'force-dynamic';

/** Seasons module: every six-week season, its status and the editor. Built on the same season rules as the hackathon page. */
async function Seasons() {
  const ctx = await requirePerm('cohort:manage');
  const seasons = await listSeasons(ctx);
  return (<>
    <section className="ph ph-plain">
      <h1 id="pageTitle">Seasons</h1>
      <p className="desc">Six weekly build tasks and an unranked Week 0 for one cohort. Create a season from a hackathon in the <Link className="link" href="/admin/hackathons">Hackathon builder</Link>.</p>
    </section>
    <div className="stack gap-16" style={{ marginTop: 18, maxWidth: 860 }}>
      <section className="card card-pad stack gap-8" aria-labelledby="sl">
        <h2 className="h3" id="sl">Seasons ({seasons.length})</h2>
        {seasons.length === 0 && <p className="muted small">No seasons yet.</p>}
        <ul className="checklist">{seasons.map(s => (
          <li key={s.id}>
            <span className="bold">{s.title}</span>{' '}
            <span className="muted xs">· {s.cohort ?? 'No cohort'} · {s.publishedAt ? 'Published' : 'Draft'} · hackathon {s.status}</span>{' '}
            <Link className="link small" href={`/admin/seasons/${s.id}`}>Open season →</Link>
          </li>
        ))}</ul>
      </section>
    </div>
  </>);
}
export default guarded(Seasons);

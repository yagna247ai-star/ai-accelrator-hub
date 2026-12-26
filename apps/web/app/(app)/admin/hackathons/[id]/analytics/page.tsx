import Link from 'next/link';
import { requireCtx } from '@/lib/server/context';
import { guarded } from '@/lib/server/page';
import { hackathonAnalytics } from '@/lib/domain/hackathonAnalytics';
import { statusLabel, istDay } from '@/lib/domain/hackathonAnalyticsCore';

export const metadata = { title: 'Hackathon analytics' };
export const dynamic = 'force-dynamic';

const fmt = (n: number | null, unit = '') => (n === null ? '—' : `${n.toLocaleString('en-IN')}${unit}`);
const w = (n: number, of: number) => `${of ? Math.max(2, (n / of) * 100) : 2}%`;

/** docs/HACKATHON_ANALYTICS_SPEC.md §5: one hackathon, for staff. Same styles as the institution Analytics page. */
async function Analytics({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await hackathonAnalytics(await requireCtx(), id);
  const head = (
    <section className="ph ph-plain">
      <p className="small"><Link className="link" href="/admin/hackathons">← Hackathon builder</Link></p>
      <h1 id="pageTitle">Analytics · {r.hackathon.title}</h1>
      <p className="desc">How the season is going. Counts learners and team leads who can see the season, plus this hackathon&apos;s guests. Staff previews are not counted. Days are India time.{!r.published && r.data ? ' The season is still a draft.' : ''}</p>
    </section>
  );
  if (!r.data) return <>{head}<div className="card empty" style={{ marginTop: 18 }}><p>{r.problem}</p></div></>;
  const a = r.data; const h = a.headline;
  const maxDay = Math.max(1, ...a.daily.map(d => d.proofs + d.done));
  return (<>
    {head}
    <div className="kpis" style={{ margin: '20px 0' }}>
      <div className="card kpi"><div className="k">Taking part</div><div className="v">{fmt(h.takingPart)}</div><div className="d">{fmt(h.started)} started ({fmt(h.startedPct, '%')}) · {fmt(h.finished)} finished</div></div>
      <div className="card kpi"><div className="k">Active this week</div><div className="v">{fmt(h.active7d)}</div><div className="d">did something in the last 7 days</div></div>
      <div className="card kpi"><div className="k">Stuck</div><div className="v" style={{ color: h.stuck ? 'var(--danger, #b42318)' : undefined }}>{fmt(h.stuck)}</div><div className="d">started, then nothing for 7+ days</div></div>
      <div className="card kpi"><div className="k">Activities done</div><div className="v">{fmt(h.activitiesDone)}</div><div className="d">{fmt(h.points)} points given</div></div>
      <div className="card kpi"><div className="k">Proofs</div><div className="v">{fmt(h.proofs)}</div><div className="d">{fmt(h.passRate, '%')} passed · {fmt(h.firstTryPassPct, '%')} passed first time</div></div>
      <div className="card kpi"><div className="k">Teams</div><div className="v">{fmt(h.teams)}</div><div className="d">{fmt(h.entriesSubmitted)} of {fmt(h.entriesTotal)} entries submitted · {fmt(h.peerReviews)} peer reviews</div></div>
    </div>

    <div className="stack gap-16" style={{ maxWidth: 1000 }}>
      <section className="card card-pad stack gap-8" aria-labelledby="an-split">
        <h2 className="h3" id="an-split">Members and guests</h2>
        <table className="table small"><thead><tr><th>Group</th><th style={{ textAlign: 'right' }}>Taking part</th><th style={{ textAlign: 'right' }}>Started</th><th style={{ textAlign: 'right' }}>Finished</th></tr></thead>
          <tbody>{(['member', 'guest'] as const).map(g => <tr key={g}><td>{g === 'member' ? 'Institution members' : 'Hackathon guests'}</td><td className="num" style={{ textAlign: 'right' }}>{a.split[g].takingPart}</td><td className="num" style={{ textAlign: 'right' }}>{a.split[g].started}</td><td className="num" style={{ textAlign: 'right' }}>{a.split[g].finished}</td></tr>)}</tbody></table>
      </section>

      <section className="card card-pad stack gap-8" aria-labelledby="an-funnel">
        <h2 className="h3" id="an-funnel">Level funnel</h2>
        <table className="table small"><thead><tr><th>Level</th><th style={{ textAlign: 'right' }}>Started</th><th style={{ textAlign: 'right' }}>Finished</th><th>Finished of all taking part</th></tr></thead>
          <tbody>{a.levels.map(l => <tr key={l.week}><td><b>L{l.week}</b> · {l.title}</td><td className="num" style={{ textAlign: 'right' }}>{l.started}</td><td className="num" style={{ textAlign: 'right' }}>{l.finished}</td><td style={{ minWidth: 140 }}><div className="bar blue" title={`${l.finished} of ${h.takingPart}`}><i style={{ width: w(l.finished, h.takingPart) }} /></div></td></tr>)}</tbody></table>
      </section>

      <section className="card card-pad stack gap-8" aria-labelledby="an-acts">
        <h2 className="h3" id="an-acts">Activities</h2>
        {a.hardest.length > 0 && <p className="small">Hardest (lowest pass rate, 5+ proofs): {a.hardest.map(x => `L${x.week} ${x.title} (${x.passRate}%)`).join(' · ')}</p>}
        <div style={{ overflowX: 'auto' }}><table className="table small"><thead><tr><th>Activity</th><th style={{ textAlign: 'right' }}>Started</th><th style={{ textAlign: 'right' }}>Done</th><th style={{ textAlign: 'right' }}>Done %</th><th style={{ textAlign: 'right' }}>Proofs</th><th style={{ textAlign: 'right' }}>Pass rate</th><th style={{ textAlign: 'right' }}>Avg tries</th></tr></thead>
          <tbody>{a.activities.map(x => <tr key={`${x.week}-${x.key}`}><td><b>L{x.week}</b> · {x.title}{a.hardest.some(y => y.week === x.week && y.key === x.key) ? <span className="muted xs"> · hard</span> : null}</td><td className="num" style={{ textAlign: 'right' }}>{x.started}</td><td className="num" style={{ textAlign: 'right' }}>{x.done}</td><td className="num" style={{ textAlign: 'right' }}>{fmt(x.donePct, '%')}</td><td className="num" style={{ textAlign: 'right' }}>{x.proofs}</td><td className="num" style={{ textAlign: 'right' }}>{fmt(x.passRate, '%')}</td><td className="num" style={{ textAlign: 'right' }}>{fmt(x.avgTries)}</td></tr>)}</tbody></table></div>
      </section>

      <section className="card card-pad stack gap-8" aria-labelledby="an-daily">
        <h2 className="h3" id="an-daily">Last 14 days</h2>
        <table className="table small"><thead><tr><th>Day</th><th style={{ textAlign: 'right' }}>People active</th><th style={{ textAlign: 'right' }}>Activities done</th><th style={{ textAlign: 'right' }}>Proofs</th><th>Work</th></tr></thead>
          <tbody>{a.daily.slice().reverse().map(d => <tr key={d.day}><td>{d.day}</td><td className="num" style={{ textAlign: 'right' }}>{d.people}</td><td className="num" style={{ textAlign: 'right' }}>{d.done}</td><td className="num" style={{ textAlign: 'right' }}>{d.proofs}</td><td style={{ minWidth: 140 }}><div className="bar blue" title={`${d.done} done, ${d.proofs} proofs`}><i style={{ width: w(d.proofs + d.done, maxDay) }} /></div></td></tr>)}</tbody></table>
      </section>

      <section className="card card-pad stack gap-8" aria-labelledby="an-people">
        <div className="row gap-8 wrap" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 className="h3" id="an-people">People ({a.people.length})</h2>
          <a className="btn btn-outline btn-sm" href={`/api/v1/hackathons/${r.hackathon.id}/analytics?format=csv`} download>Download CSV</a>
        </div>
        {a.people.length === 0 ? <p className="muted small">Nobody is taking part yet.</p> : <div style={{ overflowX: 'auto' }}><table className="table small"><thead><tr><th>Name</th><th>Type</th><th style={{ textAlign: 'right' }}>Activities done</th><th style={{ textAlign: 'right' }}>Points</th><th>Last active</th><th>Status</th></tr></thead>
          <tbody>{a.people.map(p => <tr key={p.userId}><td>{p.name}</td><td>{p.type === 'guest' ? 'Guest' : 'Member'}</td><td className="num" style={{ textAlign: 'right' }}>{p.done}</td><td className="num" style={{ textAlign: 'right' }}>{p.points}</td><td>{p.lastActive ? istDay(p.lastActive) : '—'}</td><td style={{ color: p.status === 'stuck' ? 'var(--danger, #b42318)' : undefined }}>{statusLabel(p.status)}</td></tr>)}</tbody></table></div>}
      </section>
    </div>
  </>);
}
export default guarded(Analytics);

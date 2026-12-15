import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCtx } from '@/lib/server/context';
import { listResources } from '@/lib/domain/resources';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { PlanBox } from '@/components/resources/PlanBox';
import { ShareCard } from '@/components/share/ShareCard';

export const metadata = { title: 'Resources' };

const CHIP: Record<string, { bg: string; fg: string }> = {
  solid: { bg: '#dcfce7', fg: '#166534' }, done: { bg: '#ecfccb', fg: '#3f6212' }, revisit: { bg: '#fef3c7', fg: '#92400e' }, todo: { bg: '#f3f4f6', fg: '#4b5563' }, skipped: { bg: '#f3f4f6', fg: '#6b7280' },
};
const Chip = ({ s }: { s: string }) => <span className="small" style={{ background: CHIP[s]?.bg, color: CHIP[s]?.fg, borderRadius: 999, padding: '2px 10px', fontWeight: 600 }}>{s === 'todo' ? 'to do' : s}</span>;

async function LevelResources({ params }: { params: Promise<{ levelId: string }> }) {
  const { levelId } = await params;
  const ctx = await requireCtx();
  const journeys = await listResources(ctx);
  const j = journeys.find(x => x.levels.some(l => l.levelId === levelId));
  const l = j?.levels.find(x => x.levelId === levelId);
  if (!j || !l || !l.pack) notFound();
  const p = l.pack;
  return (<>
    <section className="ph ph-plain">
      <p className="small" style={{ margin: 0 }}><Link href="/resources"><Tr>All resources</Tr></Link></p>
      <h1 id="pageTitle">{j.title} · <Tr>Level</Tr> {l.idx}</h1>
      <p className="desc">{l.title}</p>
    </section>
    <div className="stack gap-12" style={{ marginTop: 18 }}>
      <div className="card card-pad stack gap-8">
        <div className="row gap-12 wrap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="small"><b>{p.ring.done}/{p.ring.total}</b> <Tr>done</Tr></span>
          <a className="btn btn-primary btn-sm" href={`/api/v1/resources/levels/${l.levelId}/pdf`} target="_blank" rel="noopener noreferrer"><Tr>Open PDF</Tr></a>
        </div>
        <p className="small" style={{ margin: 0 }}>{p.scenario}</p>
        <div className="grid gap-8" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))' }}>
          <div className="small"><b style={{ color: '#166534' }}><Tr>I learned</Tr></b><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{p.learned.length ? p.learned.map(x => <li key={x}>{x}</li>) : <li className="muted"><Tr>Nothing yet</Tr></li>}</ul></div>
          <div className="small"><b style={{ color: '#92400e' }}><Tr>I missed</Tr></b><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{p.missed.length ? p.missed.map(m => <li key={m.text}>{m.text}<span className="muted"> · {m.why}</span></li>) : <li className="muted">{p.noGaps ? <Tr>No gaps. Nice work.</Tr> : <Tr>Nothing missed so far</Tr>}</li>}</ul></div>
          <div className="small"><b style={{ color: '#1d4ed8' }}><Tr>Improve next time</Tr></b><ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{p.improve.length ? p.improve.map(i => <li key={i.action}>{i.action}<span className="muted"> · {i.how}</span></li>) : <li className="muted"><Tr>Keep going</Tr></li>}</ul></div>
        </div>
      </div>
      {l.state === 'approved' && <div className="card card-pad"><ShareCard levelId={l.levelId} /></div>}
      <div className="card card-pad"><PlanBox levelId={l.levelId} actions={l.actions} suggestions={l.suggestions} /></div>
      <div className="card card-pad stack gap-8">
        <b><Tr>Activities</Tr></b>
        <ul className="stack gap-8" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {l.activities.map(a => (
            <li key={a.idx} className="row gap-8 wrap small" style={{ alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--border, #e5e7eb)', paddingTop: 8 }}>
              <span><b>{a.idx}. {a.title}</b> <Chip s={a.status} /> <span className="muted">· {a.did}</span></span>
            </li>))}
        </ul>
      </div>
    </div>
  </>);
}
export default guarded(LevelResources);

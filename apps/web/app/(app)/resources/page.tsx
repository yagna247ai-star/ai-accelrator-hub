import Link from 'next/link';
import { requireCtx } from '@/lib/server/context';
import { listResources } from '@/lib/domain/resources';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';

export const metadata = { title: 'Resources' };

const SEG: Record<string, string> = { solid: '#16a34a', done: '#65a30d', revisit: '#d97706', todo: '#e5e7eb', skipped: '#d1d5db' };

/** One compact tile per level: where you are at a glance, and one Open button. The detail lives on the level page. */
async function Resources() {
  const ctx = await requireCtx();
  const journeys = await listResources(ctx);
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Resources</Tr></h1><p className="desc"><Tr>One short, visual page for every level: what you learned, what you missed, and what to improve next time. Only you can see these.</Tr></p></section>
    {!journeys.length && <p className="callout" style={{ marginTop: 18 }}><Tr>Start a journey and your Resources appear here as you learn.</Tr></p>}
    {journeys.map(j => (
      <section key={j.title} style={{ marginTop: 24 }} aria-label={j.title}>
        <h2 className="h3" style={{ marginBottom: 12 }}>{j.title}</h2>
        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fill,minmax(230px,1fr))' }}>
          {j.levels.map(l => {
            const open = !!l.pack;
            const missed = l.pack?.missed.length ?? 0;
            return (
              <article key={l.levelId} className="card card-pad stack gap-8" style={{ padding: 16, opacity: open ? 1 : 0.62 }}>
                <div className="row gap-8" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <span aria-hidden style={{ width: 32, height: 32, borderRadius: 10, background: open ? '#1e3a8a' : '#9ca3af', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700 }}>{l.idx}</span>
                  {open ? <span className="small" style={{ fontWeight: 600 }}>{l.pack!.ring.done}/{l.pack!.ring.total} <Tr>done</Tr></span> : <span className="small muted"><Tr>Locked</Tr></span>}
                </div>
                <div style={{ minHeight: 40 }}><b style={{ lineHeight: 1.25 }}>{l.title}</b></div>
                <div aria-hidden style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 3 }}>
                  {(l.pack?.strip ?? Array.from({ length: 6 }, (_, i) => ({ idx: i, status: 'todo' }))).map(s => <span key={s.idx} style={{ height: 6, borderRadius: 3, background: SEG[s.status] }} />)}
                </div>
                <span className="small muted" style={{ minHeight: 18 }}>{open ? (missed ? <>{missed} <Tr>to improve</Tr></> : l.pack!.noGaps ? <Tr>No gaps. Nice work.</Tr> : <Tr>Keep going</Tr>) : <Tr>Opens when you reach it</Tr>}</span>
                {open
                  ? <div className="row gap-8"><Link className="btn btn-primary btn-sm" href={`/resources/${l.levelId}`} style={{ flex: 1, textAlign: 'center' }}><Tr>Open</Tr></Link><a className="btn btn-soft btn-sm" href={`/api/v1/resources/levels/${l.levelId}/pdf`} target="_blank" rel="noopener noreferrer" style={{ flex: 1, textAlign: 'center' }}><Tr>Open PDF</Tr></a></div>
                  : <span className="btn btn-soft btn-sm" aria-disabled="true" style={{ textAlign: 'center', pointerEvents: 'none' }}><Tr>Open</Tr></span>}
              </article>);
          })}
        </div>
      </section>
    ))}
  </>);
}
export default guarded(Resources);

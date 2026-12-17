import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCtx } from '@/lib/server/context';
import { guarded } from '@/lib/server/page';
import { fillShown as fill } from '@/lib/domain/seasonPathCore'; // on screen: a missing value shows the worked example
import { levelNotes, hackathonIdBySlug } from '@/lib/domain/seasonPath';
import { PrintButton } from '@/components/hackathon/path/PrintButton';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';

export const metadata = { title: 'Level notes' };
export const dynamic = 'force-dynamic';

/** docs/HACKATHON_SEASON_TEMPLATE_SPEC.md AC-11: the whole Level on one printable page (print or save as PDF). */
async function NotesPage({ params }: { params: Promise<{ slug: string; n: string }> }) {
  const ctx = await requireCtx();
  const { slug, n } = await params;
  const id = await hackathonIdBySlug(ctx, slug);
  if (!id) notFound();
  let d;
  try { d = await levelNotes(ctx, id, Number(n)); } catch { notFound(); }
  const l = d.level;
  return (
    <div className="sp" style={{ maxWidth: 820 }}>
      <div className="row between sp-noprint"><Link className="link small" href={`/hackathons/${d.hackathon.slug}?level=${l.week}`}>← <Tr>Back to the Level</Tr></Link><PrintButton /></div>
      <header>
        <p className="xs muted" style={{ margin: 0 }}><Tv v={d.seasonName} /> · {l.week === 0 ? 'Week 0' : `Level ${l.week}`}</p>
        <h1 className="h2" style={{ margin: '4px 0' }}><Tv v={l.title} /></h1>
        {l.subtitle && <p className="desc"><Tv v={l.subtitle} /></p>}
      </header>
      {l.words.length > 0 && <section className="sp-words"><h2><Tr>Words you will see</Tr></h2><dl>{l.words.map(w => <div key={w.term}><dt><Tv v={w.term} /></dt> <dd>— <Tv v={w.meaning} /></dd></div>)}</dl></section>}
      {l.activities.map((a, i) => (
        <section key={a.key} className="card card-pad" style={{ display: 'grid', gap: 8 }}>
          <h2 className="h3" style={{ margin: 0 }}>{i + 1}. <Tv v={a.title} /></h2>
          {a.purpose && <p className="desc" style={{ margin: 0 }}><Tv v={a.purpose} /></p>}
          {a.kind === 'task' && <p className="small" style={{ margin: 0 }}><Tr>Build task: submit your proof on the task page.</Tr></p>}
          {a.stages.map(s => (
            <div key={s.name}>
              <h3 className="bold small" style={{ margin: '6px 0' }}><Tv v={s.name} /></h3>
              <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
                {s.cards.map(c => <li key={c.title}><b><Tv v={c.title} />.</b> <Tv v={c.body} />{c.whatItIs && <> <i>(<Tv v={c.whatItIs} />)</i></>}</li>)}
              </ul>
            </div>
          ))}
          {a.kind === 'steps' && a.flow.map((st, si) => (
            <div key={si}>
              <h3 className="bold small" style={{ margin: '6px 0' }}><Tv v={st.name} /></h3>
              <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8 }}>
                {st.steps.map((x, xi) => {
                  const idx = a.flow.slice(0, si).reduce((n, f) => n + f.steps.length, 0) + xi;
                  const proof = d.proofFor[`${a.key}:${idx}`];
                  return (
                    <li key={xi}>
                      <b><Tv v={fill(x.title, d.values)} />.</b> {x.body && <Tv v={fill(x.body, d.values)} />}
                      {x.kind === 'prompt' && <pre className="sp-code" style={{ marginTop: 6 }}><code>{fill(x.prompt, d.values)}</code></pre>}
                      {x.code && <pre className="sp-code" style={{ marginTop: 6 }}><code>{fill(x.code, d.values)}</code></pre>}
                      {x.kind === 'ask' && <ul className="small">{x.fields.map(f => <li key={f.key}><Tv v={f.label} />: <b>{d.values[f.key] || '—'}</b></li>)}</ul>}
                      {x.kind === 'generate' && <ul className="small">{x.outputs.map(o => <li key={o.key}><Tv v={o.label} />: <b>{d.values[o.key] || '—'}</b></li>)}</ul>}
                      {x.kind === 'proof' && <p className="small" style={{ margin: '4px 0 0' }}><Tr>Your proof:</Tr> {proof ? <><span style={{ wordBreak: 'break-all' }}>{proof.content.slice(0, 300)}</span>{proof.score !== null ? ` (${proof.score}/10)` : ''}</> : <Tr>not sent yet</Tr>}</p>}
                      {x.takeaway && <p className="small" style={{ margin: '4px 0 0' }}><i><Tv v={fill(x.takeaway, d.values)} /></i></p>}
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
          {a.youLeaveWith.length > 0 && <p className="small sp-get" style={{ margin: 0 }}><b><Tr>You leave with:</Tr></b> {a.youLeaveWith.join(' · ')}</p>}
        </section>
      ))}
      {(l.agenda.length > 0 || l.getReady.length > 0) && (
        <section className="card card-pad">
          {l.agenda.length > 0 && <><h2 className="h3"><Tr>Class agenda</Tr></h2><ul className="sp-agenda">{l.agenda.map((a, i) => <li key={i}><span><Tv v={a.title} /></span><span className="muted">{a.minutes} <Tr>min</Tr></span></li>)}</ul></>}
          {l.getReady.length > 0 && <><h2 className="h3" style={{ marginTop: 12 }}><Tr>Get ready</Tr></h2><ul>{l.getReady.map((g, i) => <li key={i}><Tv v={g.item} />{g.why ? <> — <Tv v={g.why} /></> : null}</li>)}</ul></>}
        </section>
      )}
    </div>
  );
}
export default guarded(NotesPage);

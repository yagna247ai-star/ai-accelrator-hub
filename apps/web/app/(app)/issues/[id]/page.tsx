import Link from 'next/link';
import { requireCtx } from '@/lib/server/context';
import { myIssue } from '@/lib/domain/issues';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { FixCheck } from '@/components/feedback/FixCheck';
import { fmtDay, issueLabel, issueTone, severityTone, SEVERITY_LABEL } from '@/components/feedback/labels';

export const metadata = { title: 'Report' };

async function IssuePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(); const { id } = await params;
  const { issue: i } = await myIssue(ctx, id);
  return (<>
    <p style={{ margin: '0 0 8px' }}><Link className="link small" href="/issues">← <Tr>Report a Problem</Tr></Link></p>
    <article className="card card-pad stack gap-12">
      <h1 id="pageTitle" className="h2" style={{ margin: 0 }}>{i.title}</h1>
      <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
        <span className={`badge ${issueTone(i.status)}`}><Tv v={issueLabel(i.status)} /></span>
        <span className={`badge ${severityTone(i.severity)} xs`}><Tv v={SEVERITY_LABEL[i.severity] ?? i.severity} /></span>
        <span className="muted small">{fmtDay(i.createdAt)}</span>
      </div>
      {i.canVerify && <FixCheck id={i.id} />}
      <section><h2 className="h3"><Tr>What happened</Tr></h2><p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{i.actual}</p></section>
      {i.expected && <section><h2 className="h3"><Tr>What you expected</Tr></h2><p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{i.expected}</p></section>}
      {i.pageUrl && <p className="muted small" style={{ margin: 0 }}><Tr>Page</Tr>: {i.pageUrl}</p>}
      {i.files.length > 0 && <div className="row gap-8 wrap">{i.files.map(fid => <a key={fid} href={`/api/v1/files/${fid}`} target="_blank" rel="noopener noreferrer"><img src={`/api/v1/files/${fid}`} alt="" width={120} height={80} style={{ objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} /></a>)}</div>}
    </article>
    {i.history.length > 0 && <section style={{ marginTop: 20 }} aria-labelledby="histT">
      <h2 id="histT" className="h3"><Tr>Progress</Tr></h2>
      <ol className="stack gap-8" style={{ paddingLeft: 18 }}>{i.history.map((h, n) => <li key={n}><b><Tv v={issueLabel(h.to)} /></b> <span className="muted small">· {fmtDay(h.at)}</span>{h.note && <span className="small"> · {h.note}</span>}</li>)}</ol>
    </section>}
  </>);
}
export default guarded(IssuePage);

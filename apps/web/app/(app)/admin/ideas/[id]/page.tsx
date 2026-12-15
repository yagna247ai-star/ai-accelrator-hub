import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireCtx } from '@/lib/server/context';
import { adminGetIdea } from '@/lib/domain/ideas';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { IdeaAdmin } from '@/components/feedback/IdeaAdmin';
import { areaLabel, fmtDay, ideaLabel, ideaTone } from '@/components/feedback/labels';

export const metadata = { title: 'Idea' };

async function AdminIdea({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(); const { id } = await params;
  const { idea: i, history, mergedIdeas } = await adminGetIdea(ctx, id);
  if (i.mergedInto) redirect(`/admin/ideas/${i.mergedInto}`);
  return (<>
    <p style={{ margin: '0 0 8px' }}><Link className="link small" href="/admin/ideas">← <Tr>Ideas inbox</Tr></Link></p>
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
      <article className="card card-pad stack gap-12">
        <h1 id="pageTitle" className="h2" style={{ margin: 0 }}>{i.title}</h1>
        <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
          <span className={`badge ${ideaTone(i.status)}`}><Tv v={ideaLabel(i.status)} /></span>
          <span className="badge badge-neutral xs"><Tv v={areaLabel(i.area)} /></span>
          {i.hidden && <span className="badge badge-warn xs"><Tr>Hidden from learners</Tr></span>}
          <span className="muted small">{i.voteCount} <Tr>votes</Tr> · {i.author} · {fmtDay(i.createdAt)}</span>
        </div>
        <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{i.body}</p>
        {i.files.length > 0 && <div className="row gap-8 wrap">{i.files.map(fid => <a key={fid} href={`/api/v1/files/${fid}`} target="_blank" rel="noopener noreferrer"><img src={`/api/v1/files/${fid}`} alt="" width={120} height={80} style={{ objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} /></a>)}</div>}
        {mergedIdeas.length > 0 && <section><h2 className="h3"><Tr>Merged into this idea</Tr></h2><ul style={{ margin: 0, paddingLeft: 18 }}>{mergedIdeas.map(m => <li key={m.id}>{m.title} <span className="muted small">· {m.voteCount}</span></li>)}</ul></section>}
        {history.length > 0 && <section><h2 className="h3"><Tr>History</Tr></h2><ol className="stack gap-8" style={{ paddingLeft: 18, margin: 0 }}>{history.map((h, n) => <li key={n}><b><Tv v={ideaLabel(h.to)} /></b> <span className="muted small">· {fmtDay(h.at)}</span>{h.note && <span className="small"> · {h.note}</span>}</li>)}</ol></section>}
      </article>
      <IdeaAdmin id={i.id} status={i.status} hidden={i.hidden} />
    </div>
  </>);
}
export default guarded(AdminIdea);

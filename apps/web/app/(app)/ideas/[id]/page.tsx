import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireCtx } from '@/lib/server/context';
import { getIdea } from '@/lib/domain/ideas';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { VoteButton } from '@/components/feedback/VoteButton';
import { areaLabel, fmtDay, ideaLabel, ideaTone } from '@/components/feedback/labels';

export const metadata = { title: 'Idea' };

async function IdeaPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(); const { id } = await params;
  const r = await getIdea(ctx, id);
  if ('redirectTo' in r) redirect(`/ideas/${r.redirectTo}`); // merged: an old link still lands on the idea that kept the votes
  const { idea: i, history } = r;
  const files = 'files' in i ? i.files : [];
  return (<>
    <p style={{ margin: '0 0 8px' }}><Link className="link small" href="/ideas">← <Tr>Idea Lab</Tr></Link></p>
    <article className="card card-pad row gap-12" style={{ alignItems: 'flex-start' }}>
      <VoteButton id={i.id} voted={i.voted} voteCount={i.voteCount} canVote={i.canVote} />
      <div className="stack gap-12" style={{ flex: 1, minWidth: 0 }}>
        <h1 id="pageTitle" className="h2" style={{ margin: 0 }}>{i.title}</h1>
        <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
          <span className={`badge ${ideaTone(i.status)}`}><Tv v={ideaLabel(i.status)} /></span>
          <span className="badge badge-neutral xs"><Tv v={areaLabel(i.area)} /></span>
          <span className="muted small">{i.author === 'You' ? <Tr>You</Tr> : i.author === 'A learner' ? <Tr>A learner</Tr> : i.author} · {fmtDay(i.createdAt)}</span>
        </div>
        <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{i.body}</p>
        {i.publicNote && <p className="callout" style={{ margin: 0 }}><b><Tr>From the team:</Tr></b> {i.publicNote}</p>}
        {i.status === 'declined' && i.declineReason && <p className="callout" style={{ margin: 0 }}><b><Tr>Why we said no:</Tr></b> {i.declineReason}</p>}
        {i.status === 'shipped' && <p className="callout" style={{ margin: 0 }}><b><Tr>We built it</Tr></b>{i.shippedAt ? ` · ${fmtDay(i.shippedAt)}` : ''}{i.shippedNote ? `: ${i.shippedNote}` : ''}</p>}
        {files.length > 0 && <div className="row gap-8 wrap">{files.map(fid => <a key={fid} href={`/api/v1/files/${fid}`} target="_blank" rel="noopener noreferrer"><img src={`/api/v1/files/${fid}`} alt="" width={120} height={80} style={{ objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} /></a>)}</div>}
      </div>
    </article>
    {history.length > 0 && <section style={{ marginTop: 20 }} aria-labelledby="histT">
      <h2 id="histT" className="h3"><Tr>What happened</Tr></h2>
      <ol className="stack gap-8" style={{ paddingLeft: 18 }}>{history.map((h, n) => <li key={n}><b><Tv v={ideaLabel(h.to)} /></b> <span className="muted small">· {fmtDay(h.at)}</span>{h.note && <span className="small"> · {h.note}</span>}</li>)}</ol>
    </section>}
  </>);
}
export default guarded(IdeaPage);

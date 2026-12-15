import Link from 'next/link';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { VoteButton } from './VoteButton';
import { areaLabel, fmtDay, ideaLabel, ideaTone } from './labels';

export type IdeaItem = { id: string; title: string; body: string; area: string; status: string; voteCount: number; voted: boolean; canVote: boolean; mine: boolean; author: string; createdAt: Date | string; shippedNote: string | null };

export function IdeaList({ ideas }: { ideas: IdeaItem[] }) {
  return (
    <ul className="stack gap-12" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
      {ideas.map(i => (
        <li key={i.id} className="card card-pad row gap-12" style={{ alignItems: 'flex-start' }}>
          <VoteButton id={i.id} voted={i.voted} voteCount={i.voteCount} canVote={i.canVote} />
          <div className="stack gap-8" style={{ flex: 1, minWidth: 0 }}>
            <Link className="link" href={`/ideas/${i.id}`} style={{ fontWeight: 600 }}>{i.title}</Link>
            <p className="muted small" style={{ margin: 0, overflowWrap: 'anywhere' }}>{i.body.length > 180 ? `${i.body.slice(0, 180)}…` : i.body}</p>
            <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
              <span className={`badge ${ideaTone(i.status)}`}><Tv v={ideaLabel(i.status)} /></span>
              <span className="badge badge-neutral xs"><Tv v={areaLabel(i.area)} /></span>
              <span className="muted small">{i.author === 'You' ? <Tr>You</Tr> : i.author === 'A learner' ? <Tr>A learner</Tr> : i.author} · {fmtDay(i.createdAt)}</span>
            </div>
            {i.status === 'shipped' && i.shippedNote && <p className="small" style={{ margin: 0 }}><b><Tr>We built it:</Tr></b> {i.shippedNote}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

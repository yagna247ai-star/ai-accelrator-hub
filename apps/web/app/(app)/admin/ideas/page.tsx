import Link from 'next/link';
import { requireCtx } from '@/lib/server/context';
import { adminListIdeas, adminListIdeasSchema } from '@/lib/domain/ideas';
import { IDEA_STATUSES } from '@/lib/domain/feedbackCore';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { getT } from '@/lib/i18n/server';
import { areaLabel, fmtDay, ideaLabel, ideaTone } from '@/components/feedback/labels';

export const metadata = { title: 'Ideas inbox' };
type SP = { status?: string; sort?: string; q?: string; page?: string };

/** Ideas inbox for the institution team: filter by status, sort by votes, open one to move it along or merge a duplicate. */
async function AdminIdeas({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx(); const t = await getT();
  const sp = await searchParams;
  const parsed = adminListIdeasSchema.safeParse({ status: sp.status, sort: sp.sort, q: sp.q, page: sp.page });
  const f = parsed.success ? parsed.data : adminListIdeasSchema.parse({});
  const { ideas, counts, hasMore, page } = await adminListIdeas(ctx, f);
  const href = (o: { status?: string | null; sort?: string; page?: number }) => {
    const p = new URLSearchParams(); const status = o.status === undefined ? f.status : o.status; const sort = o.sort ?? f.sort;
    if (status) p.set('status', status); if (sort !== 'new') p.set('sort', sort); if (f.q) p.set('q', f.q); if (o.page && o.page > 1) p.set('page', String(o.page));
    const s = p.toString(); return s ? `/admin/ideas?${s}` : '/admin/ideas';
  };
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Ideas inbox</Tr></h1><p className="desc"><Tr>What your learners suggest. The most backed ideas are a good place to start.</Tr></p></section>
    <nav className="tabs-line" aria-label={t('Status')} style={{ marginTop: 14, flexWrap: 'wrap' }}>
      <Link href={href({ status: null })} aria-current={!f.status ? 'page' : undefined}><Tr>All</Tr> ({total})</Link>
      {IDEA_STATUSES.map(s => <Link key={s} href={href({ status: s })} aria-current={f.status === s ? 'page' : undefined}><Tv v={ideaLabel(s)} /> ({counts[s] ?? 0})</Link>)}
    </nav>
    <div className="row gap-12 wrap" style={{ marginTop: 14, alignItems: 'center' }}>
      <form method="get" action="/admin/ideas" className="row gap-8" role="search">
        {f.status && <input type="hidden" name="status" value={f.status} />}{f.sort !== 'new' && <input type="hidden" name="sort" value={f.sort} />}
        <input className="input" type="search" name="q" defaultValue={f.q ?? ''} maxLength={100} placeholder={t('Search ideas')} aria-label={t('Search ideas')} style={{ maxWidth: 320 }} />
        <button className="btn btn-outline btn-sm" type="submit"><Tr>Search</Tr></button>
      </form>
      <span className="muted small"><Tr>Sort</Tr>: <Link className="link" href={href({ sort: 'new' })}><Tr>Newest</Tr></Link> · <Link className="link" href={href({ sort: 'top' })}><Tr>Most votes</Tr></Link></span>
    </div>
    {ideas.length ? <div className="table-wrap card" style={{ marginTop: 16 }}><table className="table">
      <thead><tr><th scope="col"><Tr>Idea</Tr></th><th scope="col"><Tr>Votes</Tr></th><th scope="col"><Tr>Area</Tr></th><th scope="col"><Tr>Status</Tr></th><th scope="col"><Tr>From</Tr></th><th scope="col"><Tr>Date</Tr></th></tr></thead>
      <tbody>{ideas.map(i => <tr key={i.id}>
        <td><Link className="link" href={`/admin/ideas/${i.id}`}>{i.title}</Link>{i.hidden && <> <span className="badge badge-warn xs"><Tr>Hidden</Tr></span></>}</td><td>{i.voteCount}</td><td><Tv v={areaLabel(i.area)} /></td>
        <td><span className={`badge ${ideaTone(i.status)}`}><Tv v={ideaLabel(i.status)} /></span></td><td>{i.author}</td><td>{fmtDay(i.createdAt)}</td></tr>)}</tbody>
    </table></div> : <p className="callout" style={{ marginTop: 16 }}><Tr>No ideas match.</Tr></p>}
    {(page > 1 || hasMore) && <nav className="row gap-8" aria-label={t('Pages')} style={{ marginTop: 16 }}>
      {page > 1 && <Link className="btn btn-outline btn-sm" href={href({ page: page - 1 })}><Tr>Newer</Tr></Link>}
      {hasMore && <Link className="btn btn-outline btn-sm" href={href({ page: page + 1 })}><Tr>More ideas</Tr></Link>}
    </nav>}
  </>);
}
export default guarded(AdminIdeas);

import Link from 'next/link';
import { Lightbulb } from 'lucide-react';
import { requireCtx } from '@/lib/server/context';
import { listIdeas, listIdeasSchema } from '@/lib/domain/ideas';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { getT } from '@/lib/i18n/server';
import { IdeaList } from '@/components/feedback/IdeaList';

export const metadata = { title: 'Idea Lab' };

type SP = { sort?: string; mine?: string; q?: string; page?: string };

/** Idea Lab: everyone's ideas, most backed first. Back an idea with one tap or share your own. */
async function Ideas({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx(); const t = await getT();
  const sp = await searchParams;
  const parsed = listIdeasSchema.safeParse({ sort: sp.sort, mine: sp.mine, q: sp.q, page: sp.page });
  const f = parsed.success ? parsed.data : listIdeasSchema.parse({});
  const { ideas, hasMore, page } = await listIdeas(ctx, f);
  const href = (o: { sort?: string; mine?: boolean; page?: number }) => {
    const p = new URLSearchParams(); const sort = o.sort ?? f.sort;
    if (sort !== 'top') p.set('sort', sort);
    if (o.mine ?? f.mine) p.set('mine', '1');
    if (f.q) p.set('q', f.q);
    if (o.page && o.page > 1) p.set('page', String(o.page));
    const s = p.toString(); return s ? `/ideas?${s}` : '/ideas';
  };
  const cur = (on: boolean) => (on ? 'page' as const : undefined);
  return (<>
    <section className="ph ph-plain row between wrap" style={{ alignItems: 'flex-start', gap: 12 }}>
      <div><h1 id="pageTitle"><Tr>Idea Lab</Tr></h1><p className="desc"><Tr>Tell us what would make this platform better for you. Back the ideas you like. The most backed ideas get looked at first.</Tr></p></div>
      <Link className="btn btn-primary btn-sm" href="/ideas/new"><Lightbulb size={14} aria-hidden="true" /><Tr>Share an idea</Tr></Link>
    </section>
    <nav className="tabs-line" aria-label={t('Ideas')} style={{ marginTop: 14, flexWrap: 'wrap' }}>
      <Link href={href({ sort: 'top', mine: false })} aria-current={cur(f.sort === 'top' && !f.mine)}><Tr>Top</Tr></Link>
      <Link href={href({ sort: 'new', mine: false })} aria-current={cur(f.sort === 'new' && !f.mine)}><Tr>New</Tr></Link>
      <Link href={href({ sort: 'shipped', mine: false })} aria-current={cur(f.sort === 'shipped' && !f.mine)}><Tr>Shipped</Tr></Link>
      <Link href={href({ sort: 'new', mine: true })} aria-current={cur(f.mine)}><Tr>My ideas</Tr></Link>
    </nav>
    <form method="get" action="/ideas" className="row gap-8" style={{ marginTop: 14 }} role="search">
      {f.sort !== 'top' && <input type="hidden" name="sort" value={f.sort} />}{f.mine && <input type="hidden" name="mine" value="1" />}
      <input className="input" type="search" name="q" defaultValue={f.q ?? ''} maxLength={100} placeholder={t('Search ideas')} aria-label={t('Search ideas')} style={{ maxWidth: 360 }} />
      <button className="btn btn-outline btn-sm" type="submit"><Tr>Search</Tr></button>
    </form>
    <div style={{ marginTop: 16 }}>
      {ideas.length ? <IdeaList ideas={ideas} /> : <p className="callout"><Tr>No ideas here yet. Be the first to share one.</Tr></p>}
    </div>
    {(page > 1 || hasMore) && <nav className="row gap-8" aria-label={t('Pages')} style={{ marginTop: 16 }}>
      {page > 1 && <Link className="btn btn-outline btn-sm" href={href({ page: page - 1 })}><Tr>Newer</Tr></Link>}
      {hasMore && <Link className="btn btn-outline btn-sm" href={href({ page: page + 1 })}><Tr>More ideas</Tr></Link>}
    </nav>}
  </>);
}
export default guarded(Ideas);

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCtx } from '@/lib/server/context';
import { hackathonDetail } from '@/lib/domain/hackathon';
import { HackathonPanels } from '@/components/hackathon/HackathonPanels';
import { SeasonPanel } from '@/components/hackathon/SeasonPanel';
import { learnerSeason } from '@/lib/domain/hackathonSeason';
import { learnerPath } from '@/lib/domain/seasonPath';
import { pickLevel } from '@/lib/domain/seasonPathCore';
import { SeasonPath } from '@/components/hackathon/path/SeasonPath';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';

export const metadata = { title: 'Hackathon brief' };
export const dynamic = 'force-dynamic';
async function HackathonPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ level?: string }> }) {
  const ctx = await requireCtx();
  const { slug } = await params;
  let d;
  try { d = await hackathonDetail(ctx, slug); } catch { notFound(); }
  const b = d.board;
  const season = await learnerSeason(ctx, b.id); // null for weekend hackathons and for anyone outside the season's cohort (an open season is for everyone)
  const path = season ? await learnerPath(ctx, b.id) : null; // the Level view, when the season has a path (HACKATHON_SEASON_TEMPLATE_SPEC)
  const asked = Number((await searchParams).level);
  const week = path ? pickLevel(path.levels, Number.isInteger(asked) && asked >= 0 ? asked : null) : 1;
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tv v={b.title} /></h1><p className="desc"><Tr>Status:</Tr> <Tv v={b.status} />{b.windows.submitDueAt ? ` · submit by ${new Date(b.windows.submitDueAt).toLocaleString('en-IN')}` : ''}</p></section>
    {season?.open && <section className="card card-pad" style={{ marginTop: 18 }} aria-labelledby="hello"><h2 className="h3" id="hello"><Tr>Hello</Tr> <Tv v={ctx.name.trim().split(/\s+/)[0] || ''} />!</h2><p><Tr>Everyone is welcome to take part in this hackathon: no course needed. Start with Week 0 below.</Tr></p></section>}
    <article className="card card-pad" style={{ marginTop: 18 }}><h2 className="h3"><Tr>Brief</Tr></h2><p style={{ whiteSpace: 'pre-wrap' }}>{b.briefMd || <Tr>The full brief will be posted when the hackathon opens.</Tr>}</p></article>
    {path ? <SeasonPath p={path} week={week} /> : season && <SeasonPanel id={b.id} s={season} />}
    {(season || b.status === 'closed') && <p className="small" style={{ marginTop: 12 }}><Link className="link bold" href={`/ranks?hackathon=${b.slug}`}><Tr>See this hackathon’s ranks →</Tr></Link></p>}
    <HackathonPanels key={b.status} id={b.id} status={b.status} myProject={d.myProject} feedback={d.feedback} peerTasks={d.peerTasks} entries={b.entries.map(e => ({ id: e.id, name: e.name, title: e.title, state: e.state }))} result={b.result} canSubmit={d.canSubmit} canManage={d.canManage} canJudge={d.canJudge} />
    <section className="card card-pad" style={{ marginTop: 18 }} aria-labelledby="board"><h2 className="h3" id="board"><Tr>Board</Tr></h2>
      {b.entries.length === 0 && <p className="desc"><Tr>No projects submitted yet.</Tr></p>}
      <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0', display: 'grid', gap: 8 }}>
        {b.entries.map(e => <li key={e.id} className="set-row"><div><b>{e.title || <Tr>Untitled entry</Tr>}</b><p>{e.place && <><span className="bold">#{e.place}</span> · </>}<Tv v={e.name} />{e.mine && <> (<Tr>You</Tr>)</>} · <Tv v={e.state} /> · <Tv v={e.peerCount} /> <Tr>peer</Tr> {e.peerCount === 1 ? <Tr>review</Tr> : <Tr>reviews</Tr>}</p></div><span className="row gap-8 wrap">{e.repoUrl && <a className="btn btn-outline btn-sm" href={e.repoUrl} target="_blank" rel="noopener noreferrer nofollow"><Tr>Repo ↗</Tr></a>}{e.deployedUrl && <a className="btn btn-outline btn-sm" href={e.deployedUrl} target="_blank" rel="noopener noreferrer nofollow"><Tr>Demo ↗</Tr></a>}</span></li>)}
      </ul>
    </section>
  </>);
}

export default guarded(HackathonPage);

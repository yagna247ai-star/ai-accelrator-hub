// docs/SKILL_ELEVATION_SPEC.md §3.9: the public Proof Page. No sign-in. Unknown, unpublished, under-18 or deleted handles are all 404.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPublicPage } from '@/lib/domain/proofPage';

export const dynamic = 'force-dynamic'; // unpublishing must take effect on the next request

type Props = { params: Promise<{ handle: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getPublicPage((await params).handle);
  if (!p) return { title: 'Not found', robots: { index: false, follow: false } };
  const desc = `${p.headline}. ${p.levels.length} reviewed level${p.levels.length === 1 ? '' : 's'}, ${p.projects.length} project${p.projects.length === 1 ? '' : 's'}.`;
  return { title: `${p.name}: Proof of work`, description: desc, robots: p.searchable ? { index: true, follow: true } : { index: false, follow: false }, openGraph: { title: `${p.name}: Proof of work`, description: desc, type: 'profile' } };
}

export default async function ProofPage({ params }: Props) {
  const p = await getPublicPage((await params).handle);
  if (!p) notFound();
  const links = Object.entries({ LinkedIn: p.links.linkedin, GitHub: p.links.github, 'DEV / Hashnode': p.links.dev, Kaggle: p.links.kaggle, Blog: p.links.blog }).filter(([, u]) => u) as [string, string][];
  const ld = p.searchable ? { '@context': 'https://schema.org', '@type': 'Person', name: p.name, jobTitle: p.headline, knowsAbout: p.skills, sameAs: links.map(([, u]) => u) } : null;
  return (
    <main style={{ maxWidth: 820, margin: '0 auto', padding: '32px 18px', fontFamily: 'system-ui, sans-serif', lineHeight: 1.5 }}>
      {ld && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />}
      <header>
        <h1 style={{ margin: 0 }}>{p.name}</h1>
        <p style={{ margin: '4px 0 12px', fontSize: 18 }}>{p.headline}</p>
        {links.length > 0 && <p style={{ margin: 0 }}>{links.map(([n, u], i) => <span key={n}>{i > 0 && ' · '}<a href={u} target="_blank" rel="noopener noreferrer nofollow">{n}</a></span>)}</p>}
      </header>
      {p.skills.length > 0 && <section aria-labelledby="sk"><h2 id="sk">Skills</h2><p>{p.skills.join(' · ')}</p></section>}
      {p.levels.length > 0 && <section aria-labelledby="lv"><h2 id="lv">Reviewed levels</h2><ul>{p.levels.map(l => <li key={l.idx}><b>Level {l.idx}: {l.title}</b> · {l.review === 'mentor' ? 'Mentor-reviewed' : 'Rubric-reviewed'}{l.score != null ? ` · score ${l.score}/100` : ''} · {l.approvedAt}</li>)}</ul></section>}
      {p.projects.length > 0 && <section aria-labelledby="pr"><h2 id="pr">Projects</h2>{p.projects.map(pr => (
        <article key={pr.title} style={{ marginBottom: 18 }}>
          <h3 style={{ marginBottom: 4 }}>{pr.title}</h3>
          {pr.problem && <p style={{ margin: '2px 0' }}><b>Problem.</b> {pr.problem}</p>}
          {pr.solution && <p style={{ margin: '2px 0' }}><b>Solution.</b> {pr.solution}</p>}
          {pr.tech.length > 0 && <p style={{ margin: '2px 0' }}><b>Built with.</b> {pr.tech.join(', ')}</p>}
          <p style={{ margin: '2px 0' }}>{pr.repoUrl && <a href={pr.repoUrl} target="_blank" rel="noopener noreferrer nofollow">Code</a>}{pr.repoUrl && pr.liveUrl && ' · '}{pr.liveUrl && <a href={pr.liveUrl} target="_blank" rel="noopener noreferrer nofollow">Live demo</a>}</p>
        </article>))}</section>}
      {p.badges.length > 0 && <section aria-labelledby="bd"><h2 id="bd">Badges</h2><p>{p.badges.join(' · ')}</p></section>}
      <footer style={{ marginTop: 32, fontSize: 13, color: '#666' }}>Reviews are recorded by AI Accelerator Hub. “Mentor-reviewed” means a person reviewed the work; “Rubric-reviewed” means it was checked against the programme&rsquo;s rubric by the platform.</footer>
    </main>
  );
}

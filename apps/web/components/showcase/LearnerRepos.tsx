'use client';
/** Every GitHub repo a learner owns or collaborates on, shown on their showcase (docs/SHOWCASE_GITHUB_SPEC.md). The learner can hide or show any of them. */
import { useEffect, useState } from 'react';
import { ExternalLink, Eye, EyeOff, Github } from 'lucide-react';
import { api } from '@/lib/client/api';
import { useRun } from '@/components/settings/ui';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';

type Repo = { fullName: string; name: string; url: string; private: boolean; description: string | null; role: 'owner' | 'collaborator'; hidden: boolean };
type View = { username: string | null; connected: boolean; viewerIsLearner: boolean; note: string | null; repos: Repo[] };

export function LearnerRepos({ learnerId }: { learnerId: string }) {
  const r = useRun();
  const [view, setView] = useState<View | null>(null);
  const [loadErr, setLoadErr] = useState(false);

  const load = async () => {
    try { setView(await api<View>(`/api/v1/learners/${learnerId}/repos`)); setLoadErr(false); }
    catch { setLoadErr(true); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [learnerId]);

  const toggle = (repo: Repo) => r.run(async () => {
    await api('/api/v1/github/repos/hide', { method: 'POST', body: { fullName: repo.fullName, hidden: !repo.hidden } });
    await load();
  }, repo.hidden ? 'Shown on your showcase.' : 'Hidden from your showcase.');

  if (loadErr) return <p className="muted small"><Tr>Repositories could not be loaded.</Tr></p>;
  if (!view) return null;

  return (
    <section className="card card-pad stack gap-8" aria-labelledby="repos-title">
      <h2 id="repos-title" className="h4"><Github size={16} aria-hidden="true" /> <Tr>Repositories</Tr></h2>
      {view.note && <p className="muted small"><Tv v={view.note} /></p>}
      {view.repos.length === 0 && !view.note && <p className="muted small"><Tr>No repositories yet.</Tr></p>}
      <ul className="stack gap-8" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {view.repos.map(repo => (
          <li key={repo.fullName} className="row gap-8 wrap" style={{ alignItems: 'center', opacity: repo.hidden ? 0.6 : 1 }}>
            <a className="link" href={repo.url} target="_blank" rel="noopener noreferrer">{repo.fullName} <ExternalLink size={12} aria-hidden="true" /></a>
            <span className={`badge ${repo.role === 'owner' ? 'badge-neutral' : 'badge-info'}`}><Tr>{repo.role === 'owner' ? 'Owner' : 'Collaborator'}</Tr></span>
            {repo.private && <span className="badge badge-neutral"><Tr>Private</Tr></span>}
            {repo.hidden && <span className="badge badge-neutral"><Tr>Hidden</Tr></span>}
            {repo.description && <span className="muted small"><Tv v={repo.description} /></span>}
            {view.viewerIsLearner && (
              <button className="btn btn-soft btn-sm" onClick={() => toggle(repo)} disabled={r.busy}>
                {repo.hidden ? <><Eye size={14} aria-hidden="true" /> <Tr>Show</Tr></> : <><EyeOff size={14} aria-hidden="true" /> <Tr>Hide</Tr></>}
              </button>
            )}
          </li>
        ))}
      </ul>
      {view.viewerIsLearner && !view.connected && (
        <p className="muted small"><Tr>Connect GitHub to show your private and shared repositories.</Tr></p>
      )}
      <r.Status />
    </section>
  );
}

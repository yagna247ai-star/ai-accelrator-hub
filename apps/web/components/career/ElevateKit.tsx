'use client';
/** Skill Elevation Kit (docs/SKILL_ELEVATION_SPEC.md §5): score, LinkedIn, GitHub, where to be seen, and Proof Page settings. */
import { useState } from 'react';
import Link from 'next/link';
import { Copy, ExternalLink, CheckCircle2, Circle } from 'lucide-react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

type Item = { id: string; label: string; weight: number; done: boolean; verified: boolean; fix: string };
type Kit = {
  evidence: { levels: { idx: number; title: string; review: string }[]; projects: { title: string }[] };
  saved: { handle: string; published: boolean; searchable: boolean; headline: string; linkedinUrl: string; devUrl: string; kaggleUrl: string; blogUrl: string; url: string | null } | null;
  suggestedHandle: string; githubUsername: string | null; canPublish: { ok: boolean; reason?: string };
  score: { score: number; items: Item[] };
  linkedin: { headline: string; about: string; skills: { all: string[]; pinned: string[] }; projectBullets: { title: string; bullets: string[] }[]; certificates: { label: string; url: string }[]; featured: string[] };
  github: { repoName: string | null; readme: string; pin: string[] };
  plan: { platform: string; why: string; firstAction: string; url: string }[];
  posts: { title: string; linkedin: string; dev: string }[]; certificatesNote: string;
};

function Copyable({ label, text }: { label: string; text: string }) {
  const t = useT(); const [done, setDone] = useState(false);
  return (
    <div className="stack gap-4">
      <div className="row gap-8" style={{ alignItems: 'center', justifyContent: 'space-between' }}><b className="small">{label}</b>
        <button className="btn btn-text btn-sm" type="button" onClick={() => { void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}><Copy size={14} aria-hidden="true" /> {t(done ? 'Copied' : 'Copy')}</button></div>
      <pre className="small" style={{ whiteSpace: 'pre-wrap', margin: 0, padding: 10, background: 'var(--surface-2, #f6f7f9)', borderRadius: 8, maxHeight: 260, overflow: 'auto' }}>{text}</pre>
    </div>
  );
}

export function ElevateKit({ kit }: { kit: Kit }) {
  const t = useT();
  const [s, setS] = useState(kit.saved);
  const [f, setF] = useState({ handle: kit.saved?.handle ?? kit.suggestedHandle, headline: kit.saved?.headline ?? '', linkedinUrl: kit.saved?.linkedinUrl ?? '', devUrl: kit.saved?.devUrl ?? '', kaggleUrl: kit.saved?.kaggleUrl ?? '', blogUrl: kit.saved?.blogUrl ?? '', searchable: kit.saved?.searchable ?? false, understand: false });
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [fe, setFe] = useState<Record<string, string>>({});
  const save = async (published?: boolean) => {
    if (busy) return; setBusy(true); setErr(''); setMsg(''); setFe({});
    try {
      const r = await api<{ handle: string; published: boolean; url: string | null }>('/api/v1/proof-page', { method: 'PUT', body: { handle: f.handle, headline: f.headline, linkedinUrl: f.linkedinUrl, devUrl: f.devUrl, kaggleUrl: f.kaggleUrl, blogUrl: f.blogUrl, searchable: f.searchable, understandPublic: f.understand, ...(published === undefined ? {} : { published }) } });
      setS(p => ({ ...(p ?? { searchable: f.searchable, headline: f.headline, linkedinUrl: f.linkedinUrl, devUrl: f.devUrl, kaggleUrl: f.kaggleUrl, blogUrl: f.blogUrl }), handle: r.handle, published: r.published, url: r.url }));
      setMsg(published === true ? 'Your Proof Page is public.' : published === false ? 'Your Proof Page is private again.' : 'Saved.');
    } catch (x) { const a = x as ApiError; setErr(a.message); if (a.details && typeof a.details === 'object') setFe(a.details as Record<string, string>); } finally { setBusy(false); }
  };
  const input = (k: 'linkedinUrl' | 'devUrl' | 'kaggleUrl' | 'blogUrl', label: string, ph: string) => (
    <label className="stack gap-4 small">{t(label)}<input className="input" value={f[k]} placeholder={ph} maxLength={300} onChange={e => setF(p => ({ ...p, [k]: e.target.value }))} aria-invalid={!!fe[k]} />{fe[k] && <span className="field-err" role="alert"><Tv v={fe[k]} /></span>}</label>
  );
  const missing = kit.score.items.filter(i => !i.done);
  return (
    <div className="stack gap-16">
      <section className="card card-pad stack gap-8" aria-labelledby="scoreT">
        <h2 className="h3" id="scoreT">{t('Visibility score')}: {kit.score.score}/100</h2>
        <p className="muted xs">{t('This measures how complete your profile is and how much of it is backed by reviewed work. It does not predict whether you will be hired.')}</p>
        <ul className="stack gap-4" style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>
          {kit.score.items.map(i => <li key={i.id} className="row gap-8 small" style={{ alignItems: 'baseline' }}>{i.done ? <CheckCircle2 size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}<span><Tv v={i.label} /> <span className="muted">({i.weight}) · {t(i.verified ? 'Verified by the platform' : 'You confirm')}</span>{!i.done && <> · <i><Tv v={i.fix} /></i></>}</span></li>)}
        </ul>
        {!missing.length && <p className="small">{t('Everything on the list is done. Keep adding real work.')}</p>}
      </section>

      <section className="card card-pad stack gap-12" aria-labelledby="liT">
        <h2 className="h3" id="liT">LinkedIn</h2>
        <p className="muted xs">{t('No LinkedIn account yet? Create one at linkedin.com, add a clear photo, your city, and a custom profile link. Then paste the text below. Replace every [add your number] with a real result before you save.')}</p>
        <Copyable label={t('Headline')} text={kit.linkedin.headline} />
        <Copyable label={t('About')} text={kit.linkedin.about} />
        <Copyable label={t('Skills (pin the first five)')} text={kit.linkedin.skills.all.join('\n')} />
        {kit.linkedin.projectBullets.map(p => <Copyable key={p.title} label={`${t('Project')}: ${p.title}`} text={p.bullets.map(b => `• ${b}`).join('\n')} />)}
        {kit.linkedin.featured.length > 0 && <Copyable label={t('Add these to Featured')} text={kit.linkedin.featured.join('\n')} />}
        {kit.linkedin.certificates.length > 0 && <div className="stack gap-4"><b className="small">{t('Add your reviewed levels as certificates')}</b>
          <ul className="stack gap-4" style={{ margin: 0, paddingLeft: 18 }}>{kit.linkedin.certificates.map(c => <li key={c.url} className="small"><a href={c.url} target="_blank" rel="noopener noreferrer">{c.label} <ExternalLink size={12} aria-hidden="true" /></a></li>)}</ul>
          <p className="muted xs">{t(kit.certificatesNote)}</p></div>}
      </section>

      <section className="card card-pad stack gap-12" aria-labelledby="ghT">
        <h2 className="h3" id="ghT">GitHub</h2>
        {kit.githubUsername ? <>
          <p className="muted xs">{t('Create a public repository named exactly')} <b>{kit.github.repoName}</b> {t('and paste this as its README. Pin your best original projects; do not pin forks or tutorial copies. Commit real work, not daily trivial edits.')}</p>
          <Copyable label={t('Profile README')} text={kit.github.readme} />
          {kit.github.pin.length > 0 && <p className="small">{t('Pin these projects')}: <b>{kit.github.pin.join(', ')}</b></p>}
        </> : <p className="small">{t('You have not saved a GitHub username yet. Follow the GitHub guide in the showcase to create an account, then come back for your profile README.')} <Link href="/showcase/github-guide">{t('Open the GitHub guide')}</Link></p>}
      </section>

      <section className="card card-pad stack gap-12" aria-labelledby="planT">
        <h2 className="h3" id="planT">{t('Where to be seen')}</h2>
        <ul className="stack gap-8" style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>{kit.plan.map(p => <li key={p.platform} className="small"><b><a href={p.url} target="_blank" rel="noopener noreferrer">{p.platform}</a></b> · <Tv v={p.why} /><br /><i>{t('First step')}: <Tv v={p.firstAction} /></i></li>)}</ul>
        {kit.posts.slice(0, 1).map(p => <div key={p.title} className="stack gap-8"><Copyable label={`${t('LinkedIn post')}: ${p.title}`} text={p.linkedin} /><Copyable label={`${t('DEV Community post')}: ${p.title}`} text={p.dev} /></div>)}
      </section>

      <section className="card card-pad stack gap-12" aria-labelledby="ppT">
        <h2 className="h3" id="ppT">{t('Your Proof Page')}</h2>
        <p className="muted xs">{t('A public page for managers and recruiters showing your reviewed work. It shows no email, and it is private until you publish. Under-18 learners cannot publish.')}</p>
        {s?.published && s.url && <p className="callout ok small">{t('Live at')} <a href={s.url} target="_blank" rel="noopener noreferrer">{s.url}</a></p>}
        <label className="stack gap-4 small">{t('Page address')} (/p/…)<input className="input" value={f.handle} maxLength={30} onChange={e => setF(p => ({ ...p, handle: e.target.value.toLowerCase() }))} aria-invalid={!!fe.handle} />{fe.handle && <span className="field-err" role="alert"><Tv v={fe.handle} /></span>}</label>
        <label className="stack gap-4 small">{t('Headline on your page')}<input className="input" value={f.headline} maxLength={220} placeholder={kit.linkedin.headline} onChange={e => setF(p => ({ ...p, headline: e.target.value }))} /></label>
        {input('linkedinUrl', 'LinkedIn profile link', 'https://www.linkedin.com/in/your-name')}
        {input('devUrl', 'DEV Community or Hashnode link', 'https://dev.to/your-name')}
        {input('kaggleUrl', 'Kaggle link', 'https://www.kaggle.com/your-name')}
        {input('blogUrl', 'Blog or portfolio link', 'https://')}
        <label className="row gap-8 small" style={{ alignItems: 'center' }}><input type="checkbox" checked={f.searchable} onChange={e => setF(p => ({ ...p, searchable: e.target.checked }))} /> {t('Let search engines find my page (off by default)')}</label>
        {!s?.published && <label className="row gap-8 small" style={{ alignItems: 'center' }}><input type="checkbox" checked={f.understand} onChange={e => setF(p => ({ ...p, understand: e.target.checked }))} aria-invalid={!!fe.understandPublic} /> {t('I understand anyone with the link can see this page, and I can make it private again at any time.')}</label>}
        {fe.understandPublic && <span className="field-err" role="alert"><Tv v={fe.understandPublic} /></span>}
        {!kit.canPublish.ok && <p className="callout warn small"><Tv v={kit.canPublish.reason ?? ''} /></p>}
        <div className="row gap-8 wrap">
          <button className="btn btn-soft btn-sm" type="button" disabled={busy} onClick={() => save()}>{t('Save')}</button>
          {s?.published ? <button className="btn btn-text btn-sm" type="button" disabled={busy} onClick={() => save(false)}>{t('Make private')}</button>
            : <button className="btn btn-primary btn-sm" type="button" disabled={busy || !kit.canPublish.ok} onClick={() => save(true)}>{t('Publish my Proof Page')}</button>}
        </div>
        {msg && <p className="callout ok small" role="status"><Tv v={msg} /></p>}
        {err && <p className="field-err" role="alert"><Tv v={err} /></p>}
      </section>
    </div>
  );
}

'use client';
/** Share an idea. While you type the title we show ideas that look the same, so people back one idea instead of writing it again. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { IDEA_AREAS, LIMITS } from '@/lib/domain/feedbackCore';
import { areaLabel, ideaLabel } from './labels';
import { ShotPicker, type Uploaded } from './ShotPicker';

type Similar = { id: string; title: string; voteCount: number; status: string };

export function IdeaForm({ children }: { children?: React.ReactNode }) {
  const t = useT(); const router = useRouter();
  const [f, setF] = useState({ title: '', body: '', area: 'other' });
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [similar, setSimilar] = useState<Similar[]>([]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [fe, setFe] = useState<Record<string, string>>({});
  const [done, setDone] = useState<{ id: string; amount: number; redacted: boolean } | null>(null);

  useEffect(() => {
    const q = f.title.trim();
    if (q.length < 3) { setSimilar([]); return; }
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      api<{ similar: Similar[] }>(`/api/v1/ideas/similar?q=${encodeURIComponent(q)}`, { signal: ctrl.signal }).then(r => setSimilar(r.similar)).catch(() => { /* the check is a help, never a blocker */ });
    }, 400);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [f.title]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(''); setFe({});
    try {
      const r = await api<{ idea: { id: string }; reward: { awarded: boolean; amount: number }; redacted: boolean }>('/api/v1/ideas', { body: { title: f.title, body: f.body, area: f.area, fileIds: files.map(x => x.id) } });
      setDone({ id: r.idea.id, amount: r.reward.awarded ? r.reward.amount : 0, redacted: r.redacted });
    } catch (x) { const a = x as ApiError; setErr(a.message); setFe(a.details ?? {}); }
    finally { setBusy(false); }
  }

  if (done) return (
    <div className="card card-pad stack gap-8" role="status">
      <h2 className="h3" style={{ margin: 0 }}>{t('Thank you. Your idea is in.')}</h2>
      {done.amount > 0 && <p style={{ margin: 0 }}>{t('You earned {n} XP.', { n: done.amount })}</p>}
      {done.redacted && <p className="callout" style={{ margin: 0 }}>{t('We hid some private details (like an email or phone number) from your text.')}</p>}
      <div className="row gap-8"><Link className="btn btn-primary btn-sm" href={`/ideas/${done.id}`}>{t('See your idea')}</Link><Link className="btn btn-outline btn-sm" href="/ideas">{t('Back to Idea Lab')}</Link></div>
    </div>
  );

  return (
    <form className="card card-pad stack gap-12" onSubmit={submit} noValidate>
      <label style={{ display: 'block' }}>
        <span className="field-label">{t('Your idea in one line')}</span>
        <input className="input" value={f.title} maxLength={LIMITS.ideaTitle[1]} required onChange={e => setF({ ...f, title: e.target.value })} aria-invalid={!!fe.title} />
        {fe.title && <span className="field-err" style={{ display: 'block' }}>{fe.title}</span>}
      </label>
      {similar.length > 0 && <div className="callout" role="status">
        <b>{t('Is it one of these? Vote there instead of writing it again.')}</b>
        <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{similar.map(s => <li key={s.id}><Link className="link" href={`/ideas/${s.id}`} target="_blank" rel="noopener noreferrer">{s.title}</Link> <span className="muted small">· {s.voteCount} · {t(ideaLabel(s.status))}</span></li>)}</ul>
      </div>}
      <label style={{ display: 'block' }}>
        <span className="field-label">{t('Tell us more')}</span>
        <textarea className="textarea" rows={6} value={f.body} maxLength={LIMITS.ideaBody[1]} required onChange={e => setF({ ...f, body: e.target.value })} aria-invalid={!!fe.body} />
        <span className="field-hint" style={{ display: 'block' }}>{t('What would it do for you? {n} characters at least.', { n: LIMITS.ideaBody[0] })}</span>
        {fe.body && <span className="field-err" style={{ display: 'block' }}>{fe.body}</span>}
      </label>
      <label style={{ display: 'block' }}>
        <span className="field-label">{t('Where does it fit?')}</span>
        <select className="select" value={f.area} onChange={e => setF({ ...f, area: e.target.value })}>{IDEA_AREAS.map(a => <option key={a} value={a}>{t(areaLabel(a))}</option>)}</select>
      </label>
      <ShotPicker kind="idea" value={files} onChange={setFiles} disabled={busy} />
      {children}
      {err && <p className="field-err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <div className="row gap-8"><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? t('Sending…') : t('Share my idea')}</button><button type="button" className="btn btn-text" onClick={() => router.push('/ideas')}>{t('Cancel')}</button></div>
    </form>
  );
}

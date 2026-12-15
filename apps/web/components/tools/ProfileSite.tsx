'use client';
/** Profile to Web Page (docs/PROFILE_TOOLS_SPEC.md §5): preview in a sandboxed frame, download a self-contained HTML file. */
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';
import { ProfileInput } from './ProfileInput';

const THEMES = [['spotlight', 'Spotlight: highlighted'], ['clean', 'Clean: plain and printable'], ['compact', 'Compact: one screen']] as const;

export function ProfileSite() {
  const t = useT();
  const [text, setText] = useState(''); const [theme, setTheme] = useState<(typeof THEMES)[number][0]>('spotlight');
  const [html, setHtml] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  useEffect(() => { try { const s = sessionStorage.getItem('elevate.profileText'); if (s) { setText(s); sessionStorage.removeItem('elevate.profileText'); } } catch { /* storage may be blocked */ } }, []);
  const build = async () => {
    if (busy) return; setBusy(true); setErr('');
    try { const r = await api<{ html: string }>('/api/v1/tools/profile-site', { method: 'POST', body: { text, theme } }); setHtml(r.html); }
    catch (x) { setErr((x as ApiError).message || 'Something went wrong.'); setHtml(''); } finally { setBusy(false); }
  };
  const download = () => { const url = URL.createObjectURL(new Blob([html], { type: 'text/html' })); const a = document.createElement('a'); a.href = url; a.download = 'index.html'; a.click(); URL.revokeObjectURL(url); };
  return (
    <div className="stack gap-16">
      <div className="card card-pad stack gap-12">
        <ProfileInput label={t('Your resume or LinkedIn profile')} value={text} onChange={setText} linkedin placeholder={t('Paste your resume text, or the text of your LinkedIn profile')} />
        <fieldset className="row gap-12 wrap" style={{ border: 0, padding: 0, margin: 0 }}><legend className="small"><b>{t('Style')}</b></legend>
          {THEMES.map(([v, l]) => <label key={v} className="row gap-4 small" style={{ alignItems: 'center' }}><input type="radio" name="theme" checked={theme === v} onChange={() => setTheme(v)} /> {t(l)}</label>)}</fieldset>
        <div className="row gap-8 wrap"><button className="btn btn-primary btn-sm" type="button" disabled={busy || text.trim().length < 80} onClick={build}>{t(busy ? 'Building…' : 'Build my web page')}</button>{html && <button className="btn btn-soft btn-sm" type="button" onClick={download}>{t('Download index.html')}</button>}</div>
        {err && <p className="field-err" role="alert"><Tv v={err} /></p>}
        <p className="muted xs">{t('Check the page before you share it: it is built from what you pasted. To host it free, create a GitHub repository named your-username.github.io, upload index.html, and it appears at that address.')}</p>
      </div>
      {html && <iframe title={t('Preview of your web page')} sandbox="" srcDoc={html} style={{ width: '100%', height: 640, border: '1px solid var(--line, #e5e7eb)', borderRadius: 8, background: '#fff' }} />}
    </div>
  );
}

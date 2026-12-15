'use client';
/**
 * One way in for a resume or a LinkedIn profile (docs/PROFILE_TOOLS_SPEC.md §3a): paste, PDF, LinkedIn data export, or a 60-second form.
 * Everything is read in the browser; the learner always sees and can edit the text before it is checked.
 */
import { useRef, useState } from 'react';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';
import { glimpseToText } from '@/lib/tools/intake';
import { extractPdfText, readLinkedinExport } from '@/lib/tools/pdfClient';

type Mode = 'paste' | 'pdf' | 'export' | 'form';

export function ProfileInput({ label, value, onChange, linkedin = false, placeholder }: { label: string; value: string; onChange: (s: string) => void; linkedin?: boolean; placeholder: string }) {
  const t = useT();
  const pdf = useRef<HTMLInputElement>(null); const exp = useRef<HTMLInputElement>(null); const txt = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>('paste'); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [f, setF] = useState({ name: '', headline: '', role: '', company: '', skills: '', achievement: '', about: '' });
  const modes: [Mode, string][] = [['paste', 'Paste'], ['pdf', 'PDF'], ...(linkedin ? [['export', 'LinkedIn data export'], ['form', '60-second form']] as [Mode, string][] : [])];
  const load = async (fn: () => Promise<string>) => { setBusy(true); setErr(''); try { onChange((await fn()).slice(0, 60_000)); setMode('paste'); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const field = (k: keyof typeof f, l: string, ph = '') => <label className="stack gap-4 small">{t(l)}<input className="input" value={f[k]} placeholder={ph} maxLength={k === 'about' || k === 'achievement' ? 300 : 120} onChange={e => setF(p => ({ ...p, [k]: e.target.value }))} /></label>;
  return (
    <div className="stack gap-8">
      <div className="row gap-8 wrap" style={{ alignItems: 'center' }}><b className="small">{label}</b>
        <div className="row gap-4 wrap" role="tablist" aria-label={label}>{modes.map(([m, l]) => <button key={m} type="button" role="tab" aria-selected={mode === m} className={`btn btn-sm ${mode === m ? 'btn-soft' : 'btn-text'}`} onClick={() => setMode(m)}>{t(l)}</button>)}</div></div>
      {mode === 'paste' && <>
        <textarea className="input" rows={9} value={value} maxLength={60_000} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={label} />
        <div className="row gap-8 wrap"><input ref={txt} type="file" accept=".txt,text/plain" hidden onChange={e => { const x = e.target.files?.[0]; if (x) void load(() => x.text()); e.target.value = ''; }} /><button className="btn btn-text btn-sm" type="button" onClick={() => txt.current?.click()}>{t('Load a .txt file')}</button></div>
        {linkedin && <p className="muted xs">{t('Open your own LinkedIn profile, select all (Ctrl+A), copy (Ctrl+C) and paste here. We remove the buttons and menus for you. We cannot read a LinkedIn link, because LinkedIn does not allow it.')}</p>}
      </>}
      {mode === 'pdf' && <div className="stack gap-8">
        <p className="muted xs">{linkedin ? t('On your LinkedIn profile choose More, then Save to PDF, and pick that file here.') : t('Pick your resume as a PDF.')} {t('The file is read in your browser. It is not uploaded, and you can check the text before it is used.')}</p>
        <input ref={pdf} type="file" accept="application/pdf,.pdf" hidden onChange={e => { const x = e.target.files?.[0]; if (x) void load(() => extractPdfText(x)); e.target.value = ''; }} />
        <div><button className="btn btn-soft btn-sm" type="button" disabled={busy} onClick={() => pdf.current?.click()}>{t(busy ? 'Reading…' : 'Choose a PDF')}</button></div></div>}
      {mode === 'export' && <div className="stack gap-8">
        <p className="muted xs">{t('In LinkedIn open Settings, Data privacy, Get a copy of your data, and tick Profile, Positions, Education and Skills. It can take 10 minutes to a day to arrive. Then choose the .zip, or those CSV files together.')}</p>
        <input ref={exp} type="file" multiple accept=".zip,.csv,application/zip,text/csv" hidden onChange={e => { const xs = [...(e.target.files ?? [])]; if (xs.length) void load(() => readLinkedinExport(xs)); e.target.value = ''; }} />
        <div><button className="btn btn-soft btn-sm" type="button" disabled={busy} onClick={() => exp.current?.click()}>{t(busy ? 'Reading…' : 'Choose the .zip or CSV files')}</button></div></div>}
      {mode === 'form' && <div className="stack gap-8">
        <p className="muted xs">{t('No LinkedIn profile yet, or in a hurry? Answer these and we turn them into a profile to check.')}</p>
        {field('name', 'Your name')}{field('headline', 'Headline, for example Aspiring data analyst')}{field('role', 'Current or latest role')}{field('company', 'Company or college')}{field('skills', 'Top skills, separated by commas')}{field('achievement', 'One thing you achieved, with a number if you can')}{field('about', 'About you (optional)')}
        <div><button className="btn btn-soft btn-sm" type="button" disabled={!f.name.trim() && !f.role.trim()} onClick={() => { onChange(glimpseToText(f)); setMode('paste'); }}>{t('Use these answers')}</button></div></div>}
      {err && <p className="field-err" role="alert"><Tv v={err} /></p>}
    </div>
  );
}

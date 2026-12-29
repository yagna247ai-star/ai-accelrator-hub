'use client';
/**
 * The learner looks at their own screenshot before it is handed in (docs/PROOF_CONFIRM_SPEC.md): the image next to what
 * the step asks for, a confirmation, and, when the AI check says no, its reason with "My proof is correct".
 */
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

const frame = { width: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 12, border: '1px solid var(--border)' } as const;

/** A preview address for a chosen file, released when the file changes. */
export function usePreview(file: File | null): string {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) { setUrl(''); return; }
    const u = URL.createObjectURL(file); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

/** The screenshot already handed in. Opens full size in a new tab. */
export function SavedProof({ fileId }: { fileId: string }) {
  const t = useT(); const src = `/api/v1/files/${encodeURIComponent(fileId)}?inline=1`;
  return (<figure className="stack gap-6" style={{ margin: 0 }}>
    <figcaption className="small bold">{t('The screenshot you handed in')}</figcaption>
    <a href={src} target="_blank" rel="noopener noreferrer"><img src={src} alt={t('The screenshot you handed in')} loading="lazy" style={{ ...frame, maxHeight: 280 }} /></a>
  </figure>);
}

export function ProofConfirm({ preview, shows, confirmed, onConfirm, problem, onOverrule, busy }: { preview: string; shows: string[]; confirmed: boolean; onConfirm: (v: boolean) => void; problem: string; onOverrule: () => void; busy: boolean }) {
  const t = useT();
  if (!preview) return null;
  return (<div className="stack gap-12">
    <a href={preview} target="_blank" rel="noopener noreferrer"><img src={preview} alt={t('Preview of your screenshot')} style={frame} /></a>
    <div className="small"><b>{t('Check your screenshot. It should show:')}</b>
      <ul className="checklist" style={{ marginTop: 6 }}>{shows.map((x, i) => <li key={i}><CheckCircle2 size={16} aria-hidden="true" /><span><Tv v={x} /></span></li>)}</ul></div>
    <label className="row gap-12 small" style={{ alignItems: 'flex-start', cursor: 'pointer' }}>
      <input type="checkbox" checked={confirmed} disabled={busy} onChange={e => onConfirm(e.target.checked)} style={{ marginTop: 3, flex: 'none' }} />
      <span>{t('I looked at this screenshot. It is my own work, it shows what this step asks for, and no passwords are visible.')}</span></label>
    {problem && <div className="callout warn small" role="alert" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}><AlertTriangle size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
      <div className="stack gap-8"><span><Tv v={problem} /></span>
        <span>{t('Choose a better screenshot, or hand this one in if the check is wrong. Staff will look at it.')}</span>
        <div><button type="button" className="btn btn-outline btn-sm" disabled={busy || !confirmed} onClick={onOverrule}>{t('My proof is correct')}</button></div></div></div>}
  </div>);
}

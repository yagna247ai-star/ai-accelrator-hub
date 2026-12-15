'use client';
/** Up to 3 screenshots for an idea or a report. Each is uploaded on its own; the form sends the file ids when it saves. */
import { useRef, useState } from 'react';
import { ImageUp, X } from 'lucide-react';
import { useT } from '@/components/i18n/I18nProvider';
import { LIMITS } from '@/lib/domain/feedbackCore';

export type Uploaded = { id: string; name: string };
const OK_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;

export function ShotPicker({ kind, value, onChange, disabled }: { kind: 'idea' | 'issue'; value: Uploaded[]; onChange: (v: Uploaded[]) => void; disabled?: boolean }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setErr('');
    const room = LIMITS.files - value.length;
    const picked = Array.from(list).slice(0, Math.max(0, room));
    if (list.length > room) setErr(t('You can add up to {n} pictures.', { n: LIMITS.files }));
    setBusy(true);
    const next = [...value];
    for (const f of picked) {
      if (!OK_TYPES.includes(f.type)) { setErr(t('Only PNG, JPG or WebP pictures.')); continue; }
      if (f.size > MAX_BYTES) { setErr(t('That picture is larger than 10 MB.')); continue; }
      try {
        const fd = new FormData(); fd.set('file', f); fd.set('entityType', kind);
        const res = await fetch('/api/v1/files', { method: 'POST', body: fd, credentials: 'same-origin' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.id) { setErr(t(data?.error?.message || 'That picture could not be uploaded.')); continue; }
        next.push({ id: data.id as string, name: f.name });
      } catch { setErr(t('Could not reach the server. Check your internet connection and try again.')); }
    }
    onChange(next); setBusy(false);
    if (input.current) input.current.value = '';
  }

  return (
    <div className="stack gap-8">
      <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
        <button type="button" className="btn btn-outline btn-sm" disabled={disabled || busy || value.length >= LIMITS.files} onClick={() => input.current?.click()}>
          <ImageUp size={14} aria-hidden="true" />{busy ? t('Uploading…') : t('Add a picture')}
        </button>
        <span className="muted small">{t('Optional. Up to {n}.', { n: LIMITS.files })}</span>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={e => add(e.target.files)} aria-label={t('Add a picture')} />
      </div>
      {value.length > 0 && <ul className="row gap-8 wrap" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {value.map(f => <li key={f.id} className="badge badge-neutral" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          {f.name}
          <button type="button" className="icon-btn" aria-label={t('Remove {name}', { name: f.name })} onClick={() => onChange(value.filter(x => x.id !== f.id))} style={{ width: 20, height: 20 }}><X size={12} /></button>
        </li>)}
      </ul>}
      {err && <p className="field-err" role="alert" style={{ margin: 0 }}>{err}</p>}
    </div>
  );
}

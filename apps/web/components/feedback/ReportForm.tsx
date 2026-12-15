'use client';
/** Report a problem. The page, device and (if the person leaves the box ticked) the last error are filled in for them. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { ISSUE_SEVERITIES, LIMITS } from '@/lib/domain/feedbackCore';
import { SEVERITY_LABEL } from './labels';
import { readDevice } from './device';
import { ShotPicker, type Uploaded } from './ShotPicker';

const SEVERITY_HELP: Record<string, string> = { blocker: 'I cannot continue at all', major: 'Something important is broken', minor: 'A small thing, I can work around it' };

export function ReportForm({ pagePath, lastError, onDone, onCancel }: { pagePath: string; lastError?: string | null; onDone?: (id: string) => void; onCancel?: () => void }) {
  const t = useT(); const router = useRouter();
  const [f, setF] = useState({ title: '', actual: '', expected: '', severity: 'minor' });
  const [withError, setWithError] = useState(true);
  const [files, setFiles] = useState<Uploaded[]>([]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [fe, setFe] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<{ id: string; redacted: boolean } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(''); setFe({});
    try {
      const r = await api<{ issue: { id: string }; redacted: boolean }>('/api/v1/issues', { body: {
        title: f.title, actual: f.actual, expected: f.expected || undefined, severity: f.severity, pageUrl: pagePath, device: readDevice(),
        lastError: lastError && withError ? lastError : undefined, fileIds: files.map(x => x.id),
      } });
      setSent({ id: r.issue.id, redacted: r.redacted }); onDone?.(r.issue.id); router.refresh();
    } catch (x) { const a = x as ApiError; setErr(a.message); setFe(a.details ?? {}); }
    finally { setBusy(false); }
  }

  if (sent) return (
    <div className="stack gap-8" role="status">
      <b>{t('Thank you. We got your report.')}</b>
      {sent.redacted && <p className="callout" style={{ margin: 0 }}>{t('We hid some private details (like an email or phone number) from your text.')}</p>}
      <p className="muted small" style={{ margin: 0 }}>{t('You can follow it under Report a Problem.')}</p>
      {onCancel && <button type="button" className="btn btn-primary btn-sm" onClick={onCancel}>{t('Close')}</button>}
    </div>
  );

  return (
    <form className="stack gap-12" onSubmit={submit} noValidate>
      <label style={{ display: 'block' }}>
        <span className="field-label">{t('What is wrong, in one line?')}</span>
        <input className="input" value={f.title} maxLength={LIMITS.issueTitle[1]} required onChange={e => setF({ ...f, title: e.target.value })} aria-invalid={!!fe.title} />
        {fe.title && <span className="field-err" style={{ display: 'block' }}>{fe.title}</span>}
      </label>
      <label style={{ display: 'block' }}>
        <span className="field-label">{t('What happened?')}</span>
        <textarea className="textarea" rows={4} value={f.actual} maxLength={LIMITS.issueActual[1]} required onChange={e => setF({ ...f, actual: e.target.value })} aria-invalid={!!fe.actual} />
        {fe.actual && <span className="field-err" style={{ display: 'block' }}>{fe.actual}</span>}
      </label>
      <label style={{ display: 'block' }}>
        <span className="field-label">{t('What did you expect? (optional)')}</span>
        <textarea className="textarea" rows={2} value={f.expected} maxLength={LIMITS.issueExpected} onChange={e => setF({ ...f, expected: e.target.value })} />
      </label>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="field-label">{t('How bad is it?')}</legend>
        <div className="stack gap-8">{ISSUE_SEVERITIES.map(s => <label key={s} className="row gap-8" style={{ alignItems: 'center' }}>
          <input type="radio" name="severity" value={s} checked={f.severity === s} onChange={() => setF({ ...f, severity: s })} />
          <span><b>{t(SEVERITY_LABEL[s])}</b> <span className="muted small">· {t(SEVERITY_HELP[s])}</span></span>
        </label>)}</div>
      </fieldset>
      <p className="muted small" style={{ margin: 0 }}>{t('Page: {path}', { path: pagePath })}</p>
      {lastError && <label className="row gap-8" style={{ alignItems: 'flex-start' }}>
        <input type="checkbox" checked={withError} onChange={e => setWithError(e.target.checked)} />
        <span className="small">{t('Include the last error my browser showed')}<br /><code className="muted">{lastError.slice(0, 160)}</code></span>
      </label>}
      <ShotPicker kind="issue" value={files} onChange={setFiles} disabled={busy} />
      <p className="muted small" style={{ margin: 0 }}>{t('Only you and the institution team can see this report. We keep the page you were on and your browser type. Please do not put passwords, phone numbers or emails in it.')}</p>
      {err && <p className="field-err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <div className="row gap-8"><button className="btn btn-primary" type="submit" disabled={busy}>{busy ? t('Sending…') : t('Send report')}</button>{onCancel && <button type="button" className="btn btn-text" onClick={onCancel}>{t('Cancel')}</button>}</div>
    </form>
  );
}

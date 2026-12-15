'use client';
/** "Is it working now?" for a report marked Fixed. Yes closes it; No sends it back to the team. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';

export function FixCheck({ id }: { id: string }) {
  const t = useT(); const router = useRouter();
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function answer(working: boolean) {
    setBusy(true); setErr('');
    try { await api(`/api/v1/issues/${id}/verify`, { body: { working } }); router.refresh(); }
    catch (e) { setErr((e as ApiError).message); }
    finally { setBusy(false); }
  }
  return (
    <div className="callout stack gap-8" role="group" aria-label={t('Is it working now?')}>
      <b>{t('Is it working now?')}</b>
      <div className="row gap-8"><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => answer(true)}>{t('Yes, it works')}</button><button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => answer(false)}>{t('No, still broken')}</button></div>
      {err && <span className="field-err" role="alert">{err}</span>}
    </div>
  );
}

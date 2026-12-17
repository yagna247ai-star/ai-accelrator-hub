'use client';
/** docs/CAPABILITY_PLACEMENT_SPEC.md §3.5, §3.6: the advanced-tier banner on a day, with "Use the standard version" (AC-10). */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

export function TierBanner({ levelCode, name }: { levelCode: string; name: string }) {
  const t = useT(); const router = useRouter();
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const stepDown = async () => {
    if (busy) return; setBusy(true); setErr('');
    try { await api('/api/v1/capability/tier', { body: { levelCode, tier: 'standard' } }); router.refresh(); }
    catch (x) { setErr((x as ApiError).message || 'Something went wrong.'); setBusy(false); }
  };
  return (
    <section className="callout ok" style={{ maxWidth: 820, marginBottom: 12 }} aria-label={t('Advanced tier')}>
      <b>🥇 {t('Advanced tier')}: <Tv v={name} /></b>
      <p className="small" style={{ marginTop: 4 }}>{t('Your skill score placed you here. You get fewer hints: no worked steps and no code to copy. The checks and points are the same, and finishing this module earns the gold badge.')}</p>
      <div className="row gap-8 wrap" style={{ marginTop: 6 }}>
        <button type="button" className="btn btn-text btn-sm" disabled={busy} onClick={stepDown}>{t('Use the standard version')}</button>
        {err && <span className="field-err" role="alert"><Tv v={err} /></span>}
      </div>
    </section>
  );
}

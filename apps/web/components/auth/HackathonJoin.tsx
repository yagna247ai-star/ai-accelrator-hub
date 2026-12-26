'use client';
/** The page a hackathon join link opens (docs/HACKATHON_GUEST_SPEC.md rules 9–11). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AuthCard } from '@/components/auth/AuthCard';
import { useT } from '@/components/i18n/I18nProvider';
import { api, ApiError } from '@/lib/client/api';

export function HackathonJoin({ code, title, institution, signedInAs }: { code: string; title: string | null; institution: string | null; signedInAs: string | null }) {
  const t = useT(); const router = useRouter();
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  if (!title) return <AuthCard title={t('This join link does not work')} subtitle={t('Ask the organiser for a new one.')}><Link className="btn btn-outline btn-block" href="/login">{t('Go to sign in')}</Link></AuthCard>;
  const join = async () => {
    setBusy(true); setError('');
    try { const r = await api<{ href: string }>('/api/v1/hackathons/join', { method: 'POST', body: { code } }); router.replace(r.href); router.refresh(); }
    catch (e) { setError((e as ApiError).message || t('Could not reach the server. Check your internet connection and try again.')); setBusy(false); }
  };
  return (
    <AuthCard title={t('Join {name}', { name: title })} subtitle={t('A hackathon run by {org}.', { org: institution ?? '' })}>
      <div className="stack gap-12">
        {error && <p className="field-err" role="alert">{error}</p>}
        {signedInAs ? (
          <>
            <button className="btn btn-gold btn-block" type="button" disabled={busy} onClick={join}>{busy ? t('Joining…') : t('Join this hackathon')}</button>
            <p className="xs muted">{t('Signed in as {email}.', { email: signedInAs })}</p>
          </>
        ) : (
          <>
            <Link className="btn btn-gold btn-block" href={`/register?hackathon=${encodeURIComponent(code)}`}>{t('Create an account')}</Link>
            <Link className="btn btn-outline btn-block" href={`/login?next=${encodeURIComponent(`/join/hackathon/${code}`)}`}>{t('Sign in')}</Link>
          </>
        )}
        <p className="xs muted">{t('As a hackathon guest you see this hackathon only, not the rest of the institution.')}</p>
      </div>
    </AuthCard>
  );
}

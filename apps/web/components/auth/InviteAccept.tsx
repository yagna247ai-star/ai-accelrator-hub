'use client';
/** The page an invitation email opens: who invited you, as what, and one button to accept (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §4). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AuthCard } from '@/components/auth/AuthCard';
import { useT } from '@/components/i18n/I18nProvider';
import { api, ApiError } from '@/lib/client/api';

export function InviteAccept({ token, institution, code, role, email, problem, signedInAs, missing, hackathon }: { token: string; institution: string; code: string | null; role: string; email: string; problem: string | null; signedInAs: string | null; missing?: boolean; hackathon?: string | null }) {
  const t = useT(); const router = useRouter();
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const as = role === 'tenant_admin' ? t('an Institution Admin') : role === 'hackathon_guest' ? t('a hackathon guest') : t('a learner');
  const accept = async () => {
    setBusy(true); setError('');
    try { const r = await api<{ href?: string }>('/api/v1/invitations/accept', { method: 'POST', body: { token } }); router.replace(r?.href || '/dashboard'); router.refresh(); }
    catch (e) { setError((e as ApiError).message || t('Could not reach the server. Check your internet connection and try again.')); setBusy(false); }
  };
  const guest = role === 'hackathon_guest'; // docs/HACKATHON_GUEST_SPEC.md rule 12: sign-up skips the course step
  const reg = `/register?invite=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}${code ? `&code=${encodeURIComponent(code)}` : ''}${guest ? `&guest=1&ht=${encodeURIComponent(hackathon || '')}&hi=${encodeURIComponent(institution)}` : ''}`;
  if (missing) return <AuthCard title={t('This invitation was not found')} subtitle={t('Check the link in your email, or ask the institution to send a new one.')}><Link className="btn btn-outline btn-block" href="/login">{t('Go to sign in')}</Link></AuthCard>;
  if (problem) return <AuthCard title={t('This invitation cannot be used')} subtitle={problem}><Link className="btn btn-outline btn-block" href="/login">{t('Go to sign in')}</Link></AuthCard>;
  return (
    <AuthCard title={guest && hackathon ? t('Join {name}', { name: hackathon }) : t('Join {name}', { name: institution })} subtitle={t('You are invited as {as}, using {email}.', { as, email })}>
      <div className="stack gap-12">
        {error && <p className="field-err" role="alert">{error}</p>}
        {signedInAs ? (
          <button className="btn btn-gold btn-block" type="button" disabled={busy} onClick={accept}>{busy ? t('Joining…') : t('Accept the invitation')}</button>
        ) : (
          <>
            <Link className="btn btn-gold btn-block" href={reg}>{t('Create my account')}</Link>
            <Link className="btn btn-outline btn-block" href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}>{t('I already have an account')}</Link>
          </>
        )}
        <p className="xs muted">{t('The invitation works once and only for this email address.')}</p>
      </div>
    </AuthCard>
  );
}

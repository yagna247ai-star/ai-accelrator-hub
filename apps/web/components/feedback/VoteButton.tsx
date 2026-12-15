'use client';
/** One tap to back an idea, one tap to take it back. The count comes from the server's answer, never guessed. */
import { useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';

export function VoteButton({ id, voted, voteCount, canVote }: { id: string; voted: boolean; voteCount: number; canVote: boolean }) {
  const t = useT();
  const [s, setS] = useState({ voted, voteCount }); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function tap() {
    setBusy(true); setErr('');
    try { setS(await api<{ voted: boolean; voteCount: number }>(`/api/v1/ideas/${id}/vote`, { method: s.voted ? 'DELETE' : 'POST', body: s.voted ? undefined : {} })); }
    catch (e) { setErr((e as ApiError).message); }
    finally { setBusy(false); }
  }
  return (
    <div className="stack" style={{ alignItems: 'center', minWidth: 64 }}>
      <button type="button" className={s.voted ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'} disabled={busy || (!canVote && !s.voted)} aria-pressed={s.voted}
        aria-label={s.voted ? t('Take back your vote') : t('Vote for this idea')} onClick={tap}>
        <ThumbsUp size={14} aria-hidden="true" />{s.voteCount}
      </button>
      {err && <span className="field-err small" role="alert">{err}</span>}
    </div>
  );
}

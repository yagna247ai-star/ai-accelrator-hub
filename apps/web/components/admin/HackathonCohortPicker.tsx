'use client';
/** Season page, for a hackathon open to all cohorts: pick the one cohort that runs the season, then the template appears. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';

export function HackathonCohortPicker({ hackathonId, cohorts }: { hackathonId: string; cohorts: { id: string; name: string }[] }) {
  const router = useRouter();
  const [cohortId, setCohortId] = useState(cohorts[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function save() {
    setBusy(true); setErr('');
    try { await api(`/api/v1/hackathons/${hackathonId}`, { method: 'PATCH', body: { cohortId } }); router.refresh(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not save. Try again.'); }
    finally { setBusy(false); }
  }
  if (!cohorts.length) return <p className="small" role="alert">This institution has no cohorts yet. Create one in Settings → Cohorts first.</p>;
  return (
    <div className="stack gap-8">
      <p className="small">A season runs for one cohort (batch). This hackathon is open to all cohorts, so choose the batch that takes part. The season template appears after this.</p>
      <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
        <select className="input" value={cohortId} onChange={e => setCohortId(e.target.value)} aria-label="Cohort">{cohorts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy || !cohortId} onClick={save}>{busy ? 'Saving…' : 'Use this cohort'}</button>
      </div>
      {err && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{err}</p>}
    </div>
  );
}

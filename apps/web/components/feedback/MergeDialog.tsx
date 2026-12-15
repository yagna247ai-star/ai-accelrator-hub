'use client';
/** Merge a duplicate idea into another one: search by words, pick the idea that stays, confirm. Votes move to it. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';

type Hit = { id: string; title: string; voteCount: number };

export function MergeDialog({ fromId }: { fromId: string }) {
  const t = useT(); const router = useRouter();
  const [open, setOpen] = useState(false); const [q, setQ] = useState(''); const [hits, setHits] = useState<Hit[] | null>(null);
  const [pick, setPick] = useState<Hit | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function search(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try { const r = await api<{ ideas: Hit[] }>(`/api/v1/admin/ideas?q=${encodeURIComponent(q.trim())}`); setHits(r.ideas.filter(i => i.id !== fromId)); }
    catch (x) { setErr((x as ApiError).message); }
  }
  async function merge() {
    if (!pick) return; setBusy(true); setErr('');
    try { await api(`/api/v1/admin/ideas/${fromId}/merge`, { body: { intoId: pick.id } }); router.push(`/admin/ideas/${pick.id}`); router.refresh(); }
    catch (x) { setErr((x as ApiError).message); setBusy(false); }
  }
  if (!open) return <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>{t('Merge into another idea')}</button>;
  return (
    <section className="card card-pad stack gap-8" aria-label={t('Merge into another idea')}>
      <b>{t('Merge into another idea')}</b>
      <p className="muted small" style={{ margin: 0 }}>{t('The votes move to the idea you pick. This idea disappears from the lists, and old links go to the idea that stays.')}</p>
      <form className="row gap-8" onSubmit={search} role="search"><input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder={t('Search ideas')} aria-label={t('Search ideas')} maxLength={100} /><button className="btn btn-outline btn-sm" type="submit">{t('Search')}</button></form>
      {hits && !hits.length && <p className="muted small" style={{ margin: 0 }}>{t('No ideas found.')}</p>}
      {hits && hits.length > 0 && <ul style={{ listStyle: 'none', padding: 0, margin: 0 }} className="stack gap-8">{hits.map(h => <li key={h.id}><label className="row gap-8" style={{ alignItems: 'center' }}><input type="radio" name="mergeTarget" checked={pick?.id === h.id} onChange={() => setPick(h)} />{h.title} <span className="muted small">· {h.voteCount}</span></label></li>)}</ul>}
      {err && <p className="field-err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <div className="row gap-8"><button type="button" className="btn btn-danger btn-sm" disabled={!pick || busy} onClick={merge}>{busy ? t('Merging…') : t('Merge')}</button><button type="button" className="btn btn-text btn-sm" onClick={() => setOpen(false)}>{t('Cancel')}</button></div>
    </section>
  );
}

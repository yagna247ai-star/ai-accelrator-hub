'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';
import { FLAG_LABEL, type FlagSource } from '@/lib/domain/proofConfirmCore';

type Item = { fileId: string; learner: string; level: string; title: string; source: FlagSource; reason: string };

/** Screenshot proofs that were accepted but need a person to look (docs/PROOF_CONFIRM_SPEC.md). */
export function ProofChecker({ items, canDecide }: { items: Item[]; canDecide: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState<Record<string, string>>({}); const [err, setErr] = useState<Record<string, string>>({}); const [busy, setBusy] = useState('');
  const decide = async (id: string, ok: boolean) => {
    setBusy(id); setErr(e => ({ ...e, [id]: '' }));
    try { await api(`/api/v1/proof-checks/${id}`, { body: { ok, note: note[id] || undefined } }); router.refresh(); }
    catch (e) { setErr(x => ({ ...x, [id]: e instanceof ApiError ? e.message : 'Could not save. Try again.' })); } finally { setBusy(''); }
  };
  if (!items.length) return <div className="card empty"><h2 className="h3">Nothing to check</h2><p className="text-2" style={{ marginTop: 6 }}>Screenshots appear here when a learner overrules the AI check, or the AI could not check them.</p></div>;
  return (<div className="stack gap-20">{items.map(it => { const src = `/api/v1/files/${it.fileId}?inline=1`; return (
    <article key={it.fileId} className="card card-pad stack gap-12" aria-labelledby={`p-${it.fileId}`}>
      <div className="row between wrap gap-8"><h2 className="h3" id={`p-${it.fileId}`}>{it.learner} · {it.title}</h2><span className={`badge ${it.source === 'learner' ? 'badge-gold' : 'badge-neutral'}`}>{FLAG_LABEL[it.source]}</span></div>
      <p className="muted xs" style={{ margin: 0 }}>{it.level}</p>
      {it.reason && <p className="small" style={{ margin: 0 }}><b>What the AI said:</b> {it.reason}</p>}
      <a href={src} target="_blank" rel="noopener noreferrer"><img src={src} alt={`Screenshot from ${it.learner}`} style={{ maxWidth: '100%', minHeight: 120, maxHeight: 480, borderRadius: 8, border: '1px solid var(--border)' }} /></a>
      {canDecide && <><label className="stack gap-8"><span className="bold small">What the new screenshot should show (only if you ask for one)</span><textarea className="input" rows={2} maxLength={500} value={note[it.fileId] || ''} onChange={e => setNote({ ...note, [it.fileId]: e.target.value })} /></label>
        {err[it.fileId] && <p className="field-err" role="alert">{err[it.fileId]}</p>}
        <div className="row gap-12 wrap"><button className="btn btn-gold" type="button" disabled={busy === it.fileId} onClick={() => decide(it.fileId, true)}>Proof is fine</button>
          <button className="btn btn-outline" type="button" disabled={busy === it.fileId || (note[it.fileId] || '').trim().length < 10} onClick={() => decide(it.fileId, false)}>Ask for a new screenshot</button></div></>}
    </article>); })}</div>);
}

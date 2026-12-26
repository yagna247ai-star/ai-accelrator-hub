'use client';
/** Guests of one hackathon (docs/HACKATHON_GUEST_SPEC.md rules 8, 12, 15): the public join link, email invitations and the count. */
import { useState } from 'react';
import { api, ApiError } from '@/lib/client/api';

type View = { link: string | null; guests: number; pending: { id: string; email: string; createdAt: string }[] };

export function HackathonGuests({ hackathonId, initial }: { hackathonId: string; initial: View }) {
  const [v, setV] = useState<View>(initial);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [note, setNote] = useState('');
  const [email, setEmail] = useState(''); const [name, setName] = useState('');
  const url = `/api/v1/hackathons/${hackathonId}/guests`;
  const run = async (body: Record<string, string>, done?: (r: unknown) => void) => {
    setBusy(true); setErr(''); setNote('');
    try { const r = await api<unknown>(url, { method: 'POST', body }); done?.(r); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not save. Try again.'); }
    finally { setBusy(false); }
  };
  const link = (action: 'link_on' | 'link_new' | 'link_off') => run({ action }, r => setV(r as View));
  const invite = (e: React.FormEvent) => {
    e.preventDefault();
    run({ action: 'invite', email, ...(name.trim() ? { name } : {}) }, async r => {
      const x = r as { link: string; emailed: boolean };
      setNote(x.emailed ? `Invitation emailed to ${email}.` : `Email could not be sent. Share this link with ${email}: ${x.link}`);
      setEmail(''); setName('');
      setV(await api<View>(url, { method: 'GET' }));
    });
  };
  return (
    <div className="stack gap-16">
      <section className="card card-pad stack gap-8" aria-labelledby="g-link">
        <h2 className="h3" id="g-link">Join link</h2>
        <p className="small muted">Anyone with this link can create an account and join this hackathon as a guest. Guests see only this hackathon, Ranks, Help and their own settings.</p>
        {v.link ? (
          <>
            <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
              <input className="input" readOnly value={v.link} aria-label="Join link" style={{ flex: 1, minWidth: 260 }} onFocus={e => e.currentTarget.select()} />
              <button type="button" className="btn btn-sm" onClick={() => { navigator.clipboard?.writeText(v.link!).then(() => setNote('Link copied.')).catch(() => undefined); }}>Copy</button>
            </div>
            <div className="row gap-8 wrap">
              <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => link('link_new')}>New link (the old one stops working)</button>
              <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => link('link_off')}>Turn off</button>
            </div>
          </>
        ) : <div><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => link('link_on')}>Turn on the join link</button></div>}
        <p className="small"><b>{v.guests}</b> guest{v.guests === 1 ? '' : 's'} joined so far. Turning the link off does not remove them.</p>
      </section>
      <section className="card card-pad stack gap-8" aria-labelledby="g-inv">
        <h2 className="h3" id="g-inv">Invite a guest by email</h2>
        <form className="row gap-8 wrap" onSubmit={invite} style={{ alignItems: 'flex-end' }}>
          <label className="stack gap-4 small">Email<input className="input" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="off" /></label>
          <label className="stack gap-4 small">Name (optional)<input className="input" value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !email.trim()}>{busy ? 'Sending…' : 'Invite guest'}</button>
        </form>
        {v.pending.length > 0 && <>
          <p className="small bold" style={{ marginTop: 8 }}>Waiting to accept ({v.pending.length})</p>
          <ul className="small" style={{ margin: 0 }}>{v.pending.map(p => <li key={p.id}>{p.email}</li>)}</ul>
        </>}
      </section>
      {note && <p className="small" role="status">{note}</p>}
      {err && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{err}</p>}
    </div>
  );
}

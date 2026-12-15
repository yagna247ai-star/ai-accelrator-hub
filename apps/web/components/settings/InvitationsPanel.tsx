'use client';
/**
 * Invitations on the People screen (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §4 steps 1 and 5):
 * invite one person by email (an Institution Admin or a learner), add a class from a pasted list or CSV after a preview,
 * and see, resend, copy or withdraw pending invitations. Nobody gets a password by email: they accept with the email invited.
 */
import { useState } from 'react';
import { MailPlus, Upload } from 'lucide-react';
import { api } from '@/lib/client/api';
import { ConfirmDelete, Field, Modal, useRun } from './ui';

type Invite = { id: string; email: string; name: string | null; role: string; cohortId: string | null; expiresAt: string; expired: boolean; link: string };
type Preview = { rows: { line: number; name: string; email: string; cohort: string | null; status: string; note: string }[]; errors: { line: number; message: string }[]; valid: number; max: number };
const BADGE: Record<string, string> = { valid: 'badge-success', duplicate: 'badge-warn', member: 'badge-neutral', invited: 'badge-neutral', bad_cohort: 'badge-warn' };

export function InvitationsPanel({ invites, cohorts }: { invites: Invite[]; cohorts: { id: string; name: string }[] }) {
  const r = useRun();
  const [one, setOne] = useState<{ email: string; name: string; role: string; cohortId: string } | null>(null);
  const [bulk, setBulk] = useState<{ text: string; cohortId: string; preview: Preview | null } | null>(null);
  const cohortName = new Map(cohorts.map(c => [c.id, c.name]));
  const copy = (link: string, who: string) => navigator.clipboard?.writeText(link).then(() => r.setMsg(`Invitation link for ${who} copied`));
  const fmt = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  const sent = (res: { emailed: boolean; link: string }, who: string) => res.emailed ? `Invitation emailed to ${who}.` : `Invitation made for ${who}, but no email was sent (email is not set up). Copy the link and send it yourself.`;

  return (<section className="card card-pad stack gap-12" aria-labelledby="inv-h" style={{ marginTop: 18 }}>
    <div className="row gap-8 wrap" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
      <div><h2 className="h4" id="inv-h" style={{ margin: 0 }}>Invitations</h2><p className="muted small" style={{ margin: 0 }}>Invite someone by email, or add a whole class from a list. Each invitation works once, only for that email, for 14 days.</p></div>
      <div className="row gap-8 wrap">
        <button className="btn btn-outline btn-sm" type="button" onClick={() => setOne({ email: '', name: '', role: 'tenant_admin', cohortId: '' })}><MailPlus size={15} />Invite by email</button>
        <button className="btn btn-outline btn-sm" type="button" onClick={() => setBulk({ text: '', cohortId: '', preview: null })}><Upload size={15} />Add a class from a list</button>
      </div>
    </div>
    <r.Status />
    {invites.length ? <div className="table-wrap"><table className="tbl"><caption className="sr-only">Pending invitations</caption>
      <thead><tr><th>Email</th><th>As</th><th>Cohort</th><th>Expires</th><th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{invites.map(i => (<tr key={i.id}>
        <td><b>{i.name || i.email}</b>{i.name && <div className="muted xs">{i.email}</div>}</td>
        <td className="small">{i.role === 'tenant_admin' ? 'Institution Admin' : 'Learner'}</td>
        <td className="small">{i.cohortId ? cohortName.get(i.cohortId) ?? '—' : '—'}</td>
        <td className="small">{i.expired ? <span className="badge badge-warn">Expired</span> : fmt(i.expiresAt)}</td>
        <td><div className="set-actions">
          <button className="btn btn-text btn-sm" type="button" onClick={() => copy(i.link, i.email)}>Copy link</button>
          <button className="btn btn-outline btn-sm" type="button" disabled={r.busy} onClick={() => r.run(async () => { const x = await api<{ emailed: boolean; link: string }>(`/api/v1/settings/invitations/${i.id}`, { method: 'POST' }); r.setMsg(sent(x, i.email)); }, 'Resent.')}>Resend</button>
          <ConfirmDelete label={`Withdraw the invitation for ${i.email}`} confirmText="Withdraw" disabled={r.busy} onConfirm={() => r.run(() => api(`/api/v1/settings/invitations/${i.id}`, { method: 'DELETE' }), `Invitation for ${i.email} withdrawn.`)} />
        </div></td>
      </tr>))}</tbody></table></div> : <p className="muted small">No pending invitations.</p>}

    {one && <Modal title="Invite by email" onClose={() => setOne(null)}>
      <form className="stack gap-16" onSubmit={async e => { e.preventDefault(); let note = ''; const ok = await r.run(async () => { const x = await api<{ emailed: boolean; link: string }>('/api/v1/settings/invitations', { body: { email: one.email, name: one.name || undefined, role: one.role, cohortId: one.role === 'learner' && one.cohortId ? one.cohortId : null } }); note = sent(x, one.email); }, ''); if (ok) { r.setMsg(note); setOne(null); } }}>
        {r.err && <p className="callout warn small" role="alert">{r.err}</p>}
        <Field label="Email" error={r.fieldErrs.email}><input className="input" type="email" required value={one.email} onChange={e => setOne({ ...one, email: e.target.value })} autoComplete="off" /></Field>
        <Field label="Name (optional)"><input className="input" maxLength={100} value={one.name} onChange={e => setOne({ ...one, name: e.target.value })} /></Field>
        <Field label="Invite as" error={r.fieldErrs.role}><select className="select" value={one.role} onChange={e => setOne({ ...one, role: e.target.value })}><option value="tenant_admin">Institution Admin (owner or co-admin)</option><option value="learner">Learner</option></select>
          <span className="field-hint">They accept with this email address. If they already have an account here, they can accept it after signing in; if not, the link opens sign-up.</span></Field>
        {one.role === 'learner' && <Field label="Cohort (optional)"><select className="select" value={one.cohortId} onChange={e => setOne({ ...one, cohortId: e.target.value })}><option value="">No cohort</option>{cohorts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
        <div className="actions"><button className="btn btn-text" type="button" onClick={() => setOne(null)}>Cancel</button><button className="btn btn-primary" type="submit" disabled={r.busy || !one.email.includes('@')}>Send invitation</button></div>
      </form>
    </Modal>}

    {bulk && <Modal title="Add a class from a list" wide onClose={() => setBulk(null)}>
      <div className="stack gap-16">
        {r.err && <p className="callout warn small" role="alert">{r.err}</p>}
        <Field label="Paste emails, one per line (or name, email, cohort), or load a CSV">
          <textarea className="input" rows={7} value={bulk.text} onChange={e => setBulk({ ...bulk, text: e.target.value, preview: null })} placeholder={'asha@example.com\nCh Rao, rao@example.com, Weekend Cohort 08'} />
        </Field>
        <input type="file" accept=".csv,text/csv,text/plain" aria-label="Load a CSV file" onChange={async e => { const f = e.target.files?.[0]; if (f) setBulk({ ...bulk, text: await f.text(), preview: null }); }} />
        <Field label="Cohort for rows that name none (optional)"><select className="select" value={bulk.cohortId} onChange={e => setBulk({ ...bulk, cohortId: e.target.value, preview: null })}><option value="">No cohort</option>{cohorts.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <span className="field-hint">A learner invited to a cohort starts on that cohort’s course. No account is made and no password is sent: each person registers with their own email.</span></Field>
        <div className="actions"><button className="btn btn-outline" type="button" disabled={r.busy || !bulk.text.trim()} onClick={() => r.run(async () => { const p = await api<Preview>('/api/v1/settings/invitations/bulk', { body: { text: bulk.text, cohortId: bulk.cohortId || null } }); setBulk(b => b && { ...b, preview: p }); }, 'Preview ready. Nothing has been created yet.')}>Preview</button></div>
        {bulk.preview && <div className="stack gap-8">
          <p className="small"><b>{bulk.preview.valid}</b> of {bulk.preview.rows.length} rows will be invited.{bulk.preview.errors.length > 0 && <> {bulk.preview.errors.length} line{bulk.preview.errors.length === 1 ? '' : 's'} could not be read.</>}</p>
          {bulk.preview.errors.length > 0 && <ul className="small">{bulk.preview.errors.slice(0, 10).map(e => <li key={e.line}>Line {e.line}: {e.message}</li>)}</ul>}
          {bulk.preview.rows.length > 0 && <div className="table-wrap" style={{ maxHeight: 260, overflow: 'auto' }}><table className="tbl"><thead><tr><th>Line</th><th>Email</th><th>Cohort</th><th>Result</th></tr></thead>
            <tbody>{bulk.preview.rows.map(x => <tr key={x.line}><td>{x.line}</td><td className="small">{x.email}</td><td className="small">{x.cohort ?? '—'}</td><td><span className={`badge ${BADGE[x.status] ?? 'badge-neutral'}`}>{x.note}</span></td></tr>)}</tbody></table></div>}
          <div className="actions"><button className="btn btn-text" type="button" onClick={() => setBulk(null)}>Cancel</button>
            <button className="btn btn-primary" type="button" disabled={r.busy || bulk.preview.valid === 0} onClick={async () => { let note = ''; const ok = await r.run(async () => { const x = await api<{ created: number; emailed: number; skipped: number }>('/api/v1/settings/invitations/bulk', { body: { text: bulk.text, cohortId: bulk.cohortId || null, confirm: true } }); note = `${x.created} invitation${x.created === 1 ? '' : 's'} created, ${x.emailed} emailed${x.skipped ? `, ${x.skipped} skipped` : ''}.${x.emailed < x.created ? ' Where email is not set up, copy each link from the list below.' : ''}`; }, ''); if (ok) { r.setMsg(note); setBulk(null); } }}>Invite {bulk.preview.valid} {bulk.preview.valid === 1 ? 'person' : 'people'}</button></div>
        </div>}
      </div>
    </Modal>}
  </section>);
}

'use client';
/** Triage one report: status, severity, owner, release, a note the reporter will see, and private team notes. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { ISSUE_MOVES, ISSUE_SEVERITIES, LIMITS, type IssueStatus } from '@/lib/domain/feedbackCore';
import { fmtDay, issueLabel, SEVERITY_LABEL } from './labels';

type Note = { id: string; body: string; authorName: string; createdAt: string | Date };
type Props = { id: string; status: string; severity: string; assigneeId: string | null; releaseRef: string | null; staff: { id: string; name: string }[]; notes: Note[] };

export function IssueDetailAdmin({ id, status, severity, assigneeId, releaseRef, staff, notes }: Props) {
  const t = useT(); const router = useRouter();
  const moves = ISSUE_MOVES[status as IssueStatus] ?? [];
  const [f, setF] = useState({ status, severity, assigneeId: assigneeId ?? '', releaseRef: releaseRef ?? '', publicNote: '' });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [ok, setOk] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(''); setOk('');
    const body: Record<string, unknown> = {};
    if (f.status !== status) body.status = f.status;
    if (f.severity !== severity) body.severity = f.severity;
    if ((f.assigneeId || null) !== assigneeId) body.assigneeId = f.assigneeId || null;
    if ((f.releaseRef || null) !== releaseRef) body.releaseRef = f.releaseRef || null;
    if (f.publicNote.trim() && body.status) body.publicNote = f.publicNote;
    try { await api(`/api/v1/admin/issues/${id}`, { method: 'PATCH', body }); setOk(t('Saved.')); setF(x => ({ ...x, publicNote: '' })); router.refresh(); }
    catch (x) { setErr((x as ApiError).message); } finally { setBusy(false); }
  }
  async function addNote(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api(`/api/v1/admin/issues/${id}/notes`, { body: { body: note } }); setNote(''); router.refresh(); }
    catch (x) { setErr((x as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <div className="stack gap-12">
      <form className="card card-pad stack gap-12" onSubmit={save}>
        <h2 className="h3" style={{ margin: 0 }}>{t('Triage')}</h2>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
          <label style={{ display: 'block' }}><span className="field-label">{t('Status')}</span>
            <select className="select" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>{[status, ...moves].map(s => <option key={s} value={s}>{t(issueLabel(s))}</option>)}</select></label>
          <label style={{ display: 'block' }}><span className="field-label">{t('Severity')}</span>
            <select className="select" value={f.severity} onChange={e => setF({ ...f, severity: e.target.value })}>{ISSUE_SEVERITIES.map(s => <option key={s} value={s}>{t(SEVERITY_LABEL[s])}</option>)}</select></label>
          <label style={{ display: 'block' }}><span className="field-label">{t('Assigned to')}</span>
            <select className="select" value={f.assigneeId} onChange={e => setF({ ...f, assigneeId: e.target.value })}><option value="">{t('Nobody')}</option>{staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label style={{ display: 'block' }}><span className="field-label">{t('Release or commit')}</span>
            <input className="input" value={f.releaseRef} maxLength={LIMITS.releaseRef} onChange={e => setF({ ...f, releaseRef: e.target.value })} /></label>
        </div>
        {f.status !== status && <label style={{ display: 'block' }}><span className="field-label">{t('Note for the reporter (optional)')}</span>
          <textarea className="textarea" rows={2} maxLength={LIMITS.publicNote} value={f.publicNote} onChange={e => setF({ ...f, publicNote: e.target.value })} /></label>}
        {err && <p className="field-err" role="alert" style={{ margin: 0 }}>{err}</p>}{ok && <p role="status" style={{ margin: 0 }}>{ok}</p>}
        <div><button className="btn btn-primary btn-sm" type="submit" disabled={busy}>{busy ? t('Saving…') : t('Save')}</button></div>
      </form>
      <section className="card card-pad stack gap-8" aria-labelledby="notesT">
        <h2 id="notesT" className="h3" style={{ margin: 0 }}>{t('Team notes')}</h2>
        <p className="muted small" style={{ margin: 0 }}>{t('Only the institution team sees these. The reporter does not.')}</p>
        {notes.map(n => <div key={n.id} className="stack"><span className="muted small">{n.authorName} · {fmtDay(n.createdAt)}</span><span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{n.body}</span></div>)}
        <form className="stack gap-8" onSubmit={addNote}>
          <textarea className="textarea" rows={3} maxLength={LIMITS.note} value={note} onChange={e => setNote(e.target.value)} aria-label={t('Add a team note')} placeholder={t('Add a team note')} />
          <div><button className="btn btn-outline btn-sm" type="submit" disabled={busy || !note.trim()}>{t('Add note')}</button></div>
        </form>
      </section>
    </div>
  );
}

'use client';
/** Move an idea along (only the moves the rules allow), say why when declining, add a note the learner will see. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { IDEA_MOVES, LIMITS, type IdeaStatus } from '@/lib/domain/feedbackCore';
import { ideaLabel } from './labels';
import { MergeDialog } from './MergeDialog';

export function IdeaAdmin({ id, status, hidden = false }: { id: string; status: string; hidden?: boolean }) {
  const t = useT(); const router = useRouter();
  const moves = IDEA_MOVES[status as IdeaStatus] ?? [];
  const [to, setTo] = useState<string>(moves[0] ?? '');
  const [f, setF] = useState({ reason: '', publicNote: '', shippedNote: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(''); setOk('');
    try {
      await api(`/api/v1/admin/ideas/${id}`, { method: 'PATCH', body: { status: to, reason: to === 'declined' ? f.reason : undefined, publicNote: f.publicNote || undefined, shippedNote: to === 'shipped' ? f.shippedNote || undefined : undefined } });
      setOk(t('Saved.')); router.refresh();
    } catch (x) { setErr((x as ApiError).message); } finally { setBusy(false); }
  }
  async function setHidden(next: boolean) {
    setBusy(true); setErr(''); setOk('');
    try { await api(`/api/v1/admin/ideas/${id}`, { method: 'PATCH', body: { hidden: next } }); setOk(next ? t('Hidden from learners.') : t('Shown to learners again.')); router.refresh(); }
    catch (x) { setErr((x as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <div className="stack gap-12">
      {moves.length > 0 ? <form className="card card-pad stack gap-12" onSubmit={save}>
        <h2 className="h3" style={{ margin: 0 }}>{t('Change status')}</h2>
        <label style={{ display: 'block' }}><span className="field-label">{t('Move to')}</span>
          <select className="select" value={to} onChange={e => setTo(e.target.value)}>{moves.map(m => <option key={m} value={m}>{t(ideaLabel(m))}</option>)}</select></label>
        {to === 'declined' && <label style={{ display: 'block' }}><span className="field-label">{t('Why? The learner will see this.')}</span>
          <textarea className="textarea" rows={2} maxLength={LIMITS.reason} value={f.reason} onChange={e => setF({ ...f, reason: e.target.value })} required /></label>}
        {to === 'shipped' && <label style={{ display: 'block' }}><span className="field-label">{t('What did we build? (optional)')}</span>
          <textarea className="textarea" rows={2} maxLength={LIMITS.publicNote} value={f.shippedNote} onChange={e => setF({ ...f, shippedNote: e.target.value })} /></label>}
        {to !== 'declined' && <label style={{ display: 'block' }}><span className="field-label">{t('Note for the learner (optional)')}</span>
          <textarea className="textarea" rows={2} maxLength={LIMITS.publicNote} value={f.publicNote} onChange={e => setF({ ...f, publicNote: e.target.value })} /></label>}
        {err && <p className="field-err" role="alert" style={{ margin: 0 }}>{err}</p>}{ok && <p role="status" style={{ margin: 0 }}>{ok}</p>}
        <div><button className="btn btn-primary btn-sm" type="submit" disabled={busy || !to}>{busy ? t('Saving…') : t('Save')}</button></div>
      </form> : <p className="callout" style={{ margin: 0 }}>{t('This idea is shipped. It cannot change any more.')}</p>}
      <section className="card card-pad stack gap-8">
        <h2 className="h3" style={{ margin: 0 }}>{hidden ? t('Hidden from learners') : t('Hide this idea')}</h2>
        <p className="muted small" style={{ margin: 0 }}>{hidden ? t('No learner can see or vote on this idea. Its votes and history are kept.') : t('For spam or unsuitable text. The idea and its votes are kept, but learners stop seeing it.')}</p>
        <div><button className={`btn ${hidden ? 'btn-outline' : 'btn-danger'} btn-sm`} type="button" disabled={busy} onClick={() => setHidden(!hidden)}>{hidden ? t('Show again') : t('Hide')}</button></div>
      </section>
      <MergeDialog fromId={id} />
    </div>
  );
}

'use client';
/** "My plan for next time" on a level card (docs/RESOURCES_MODULE_SPEC.md P1b): the learner's own actions, tracked, plus the card's suggestions to adopt. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

type Action = { id: string; text: string; status: string; source: string };

export function PlanBox({ levelId, actions, suggestions }: { levelId: string; actions: Action[]; suggestions: { action: string; how: string }[] }) {
  const t = useT(); const router = useRouter();
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const run = async (fn: () => Promise<unknown>, after?: () => void) => {
    if (busy) return; setBusy(true); setErr('');
    try { await fn(); after?.(); router.refresh(); } catch (e) { setErr((e as ApiError).message); } finally { setBusy(false); }
  };
  const add = (value: string, source: 'learner' | 'suggested') => run(() => api('/api/v1/resources/actions', { method: 'POST', body: { levelId, text: value, source } }), () => setText(''));
  const set = (id: string, status: 'open' | 'done' | 'dropped') => run(() => api(`/api/v1/resources/actions/${id}`, { method: 'PATCH', body: { status } }));
  return (
    <section className="stack gap-8" aria-label={t('My plan for next time')}>
      <b className="small">{t('My plan for next time')}</b>
      {actions.length > 0 && <ul className="stack gap-4" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {actions.map(a => (
          <li key={a.id} className="row gap-8 wrap small" style={{ alignItems: 'center' }}>
            <input type="checkbox" checked={a.status === 'done'} disabled={busy} onChange={e => set(a.id, e.target.checked ? 'done' : 'open')} aria-label={a.text} />
            <span style={{ textDecoration: a.status === 'done' ? 'line-through' : undefined }}>{a.text}</span>
            <button className="btn btn-text btn-sm" type="button" disabled={busy} onClick={() => set(a.id, 'dropped')}>{t('Drop')}</button>
          </li>))}
      </ul>}
      {suggestions.length > 0 && <div className="stack gap-4"><span className="muted xs">{t('Suggested from your card. Add the ones you will do.')}</span>
        {suggestions.map(s => <div key={s.action} className="row gap-8 wrap small" style={{ alignItems: 'center' }}><span>{s.action}</span><button className="btn btn-text btn-sm" type="button" disabled={busy} onClick={() => add(s.action, 'suggested')}>{t('Add to my plan')}</button></div>)}</div>}
      <form className="row gap-8 wrap" onSubmit={e => { e.preventDefault(); if (text.trim().length >= 6) void add(text.trim(), 'learner'); }}>
        <input className="input" style={{ minWidth: 240, flex: 1 }} value={text} maxLength={140} placeholder={t('Next time I will…')} aria-label={t('Next time I will…')} onChange={e => setText(e.target.value)} />
        <button className="btn btn-soft btn-sm" type="submit" disabled={busy || text.trim().length < 6}>{t('Add')}</button>
      </form>
      {err && <p className="field-err" role="alert"><Tv v={err} /></p>}
    </section>
  );
}

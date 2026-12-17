'use client';
/**
 * The learner's skills (docs/CAPABILITY_PLACEMENT_SPEC.md §3.1 to §3.3, §3.8): a score per skill with the evidence behind it,
 * a self-rating, a four-question placement check per skill (once a day), and the tier on each module opened so far.
 */
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

type Score = { skill: string; score: number; placement: number | null; resume: 'claimed' | 'unconfirmed' | null; self: number | null };
type Matrix = { scores: Score[]; tiers: { levelCode: string; levelTitle: string; tier: 'standard' | 'advanced'; mode: string; name: string | null }[]; placement: Record<string, string | null> };
type Check = { skill: string; questions: { q: string; choices: string[] }[]; lastScore: number | null; nextAt: string | null };

const LABELS = ['None', 'Basic', 'Working', 'Strong'];
const SELF_TO_LEVEL: Record<number, number> = { 0: 0, 33: 1, 67: 2, 100: 3 };

export function CapabilityMatrix() {
  const t = useT();
  const [m, setM] = useState<Matrix | null>(null);
  const [rate, setRate] = useState<Record<string, number | null>>({});
  const [check, setCheck] = useState<Check | null>(null); const [answers, setAnswers] = useState<number[]>([]);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [notice, setNotice] = useState('');

  const load = (x: Matrix) => { setM(x); setRate(Object.fromEntries(x.scores.map(s => [s.skill, s.self === null ? null : SELF_TO_LEVEL[s.self] ?? null]))); };
  useEffect(() => { api<Matrix>('/api/v1/capability/me').then(load).catch(x => setErr((x as ApiError).message || 'Something went wrong.')); }, []);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return; setBusy(true); setErr(''); setNotice('');
    try { await fn(); } catch (x) { setErr((x as ApiError).message || 'Something went wrong.'); } finally { setBusy(false); }
  };
  const saveSelf = () => run(async () => { load(await api<Matrix>('/api/v1/capability/self', { body: { ratings: rate } })); setNotice('Your self-rating was saved.'); });
  const open = (skill: string) => run(async () => { const c = await api<Check>(`/api/v1/capability/placement?skill=${encodeURIComponent(skill)}`); setCheck(c); setAnswers(c.questions.map(() => -1)); });
  const submit = () => run(async () => {
    if (!check) return;
    const r = await api<{ score: number; correct: number; total: number }>('/api/v1/capability/placement', { body: { skill: check.skill, answers } });
    setCheck(null); setNotice(t('{skill} check: {c} of {n} correct.', { skill: check.skill, c: r.correct, n: r.total }));
    load(await api<Matrix>('/api/v1/capability/me'));
  });

  if (!m) return err ? <p className="field-err" role="alert"><Tv v={err} /></p> : <p className="muted small">{t('Loading…')}</p>;
  const when = (iso: string) => new Date(iso).toLocaleString();
  return (
    <div className="stack gap-16">
      {err && <p className="field-err" role="alert"><Tv v={err} /></p>}
      {notice && <p className="muted small" role="status"><Tv v={notice} /></p>}

      {check && (
        <section className="card card-pad stack gap-12" aria-label={t('Placement check')}>
          <h2 className="h3">{t('Placement check')}: <Tv v={check.skill} /></h2>
          {check.nextAt ? <p className="small">{t('You can take this check again after {at}.', { at: when(check.nextAt) })}</p> : <>
            <p className="muted small">{t('Four questions. You can take each check once a day. Your latest score counts.')}</p>
            {check.questions.map((q, i) => (
              <fieldset key={i} className="stack gap-4">
                <legend className="small"><b>{i + 1}. <Tv v={q.q} /></b></legend>
                {q.choices.map((c, j) => (
                  <label key={j} className="row gap-8 small"><input type="radio" name={`q${i}`} checked={answers[i] === j} onChange={() => setAnswers(a => a.map((x, k) => (k === i ? j : x)))} /> <Tv v={c} /></label>
                ))}
              </fieldset>
            ))}
            <div className="row gap-8 wrap">
              <button className="btn btn-primary btn-sm" type="button" disabled={busy || answers.some(a => a < 0)} onClick={submit}>{t('Submit answers')}</button>
            </div>
          </>}
          <div><button className="btn btn-text btn-sm" type="button" onClick={() => setCheck(null)}>{t('Close')}</button></div>
        </section>
      )}

      <section className="card card-pad stack gap-12" aria-label={t('Your skills')}>
        <h2 className="h3">{t('Your skills')}</h2>
        <p className="muted xs">{t('Score = 70% placement check + 20% resume + 10% your own rating. A placement check is needed to reach the advanced tier.')}</p>
        <div className="table-wrap"><table className="tbl small">
          <thead><tr><th>{t('Skill')}</th><th>{t('Score')}</th><th>{t('Placement')}</th><th>{t('Resume')}</th><th>{t('Your rating')}</th><th /></tr></thead>
          <tbody>{m.scores.map(s => (
            <tr key={s.skill}>
              <td><Tv v={s.skill} /></td>
              <td><b>{s.score}</b></td>
              <td>{s.placement === null ? '—' : s.placement}</td>
              <td>{s.resume === 'claimed' ? t('Found') : s.resume === 'unconfirmed' ? t('To confirm') : '—'}</td>
              <td>
                <select aria-label={t('Rate {skill}', { skill: s.skill })} value={rate[s.skill] ?? ''} onChange={e => setRate(r => ({ ...r, [s.skill]: e.target.value === '' ? null : Number(e.target.value) }))}>
                  <option value="">{t('Not rated')}</option>
                  {LABELS.map((l, i) => <option key={l} value={i}>{t(l)}</option>)}
                </select>
              </td>
              <td>{m.placement[s.skill] ? <span className="muted xs">{t('Next check after {at}', { at: when(m.placement[s.skill]!) })}</span>
                : <button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={() => open(s.skill)}>{t('Take the check')}</button>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <div><button className="btn btn-primary btn-sm" type="button" disabled={busy} onClick={saveSelf}>{t('Save my ratings')}</button></div>
      </section>

      {m.tiers.length > 0 && (
        <section className="card card-pad stack gap-8" aria-label={t('Your modules')}>
          <h2 className="h3">{t('Your modules')}</h2>
          <ul className="stack gap-4 small">{m.tiers.map(x => (
            <li key={x.levelCode}><Tv v={x.levelTitle} />: {x.tier === 'advanced' ? <b>🥇 {t('Advanced')}{x.name ? <> · <Tv v={x.name} /></> : null}</b> : t('Standard')}</li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}

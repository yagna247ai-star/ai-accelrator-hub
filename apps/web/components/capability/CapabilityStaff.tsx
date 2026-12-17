'use client';
/**
 * Staff view (docs/CAPABILITY_PLACEMENT_SPEC.md §3.4, §3.8): each module's advanced tier template, and every visible learner's
 * skill scores with their tier per module. Editing a template or a learner's tier needs cohort:manage (AC-9, AC-13).
 */
import { Fragment, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

type Rules = { plans: boolean; code: boolean; fixes: boolean; samples: boolean };
type Template = { name: string; skill: string; threshold: number; rules: Rules; active: boolean };
type View = { levelId: string; levelCode: string; levelTitle: string; saved: boolean; template: Template | null };
type Learner = { userId: string; name: string; scores: { skill: string; score: number }[]; tiers: { levelCode: string; tier: string; mode: string }[] };
type Staff = { skills: string[]; templates: View[]; canEdit: boolean; learners: Learner[] };

const RULES: { key: keyof Rules; label: string }[] = [
  { key: 'plans', label: 'Hide worked steps' }, { key: 'code', label: 'Hide code to copy' },
  { key: 'fixes', label: 'Hide fixes' }, { key: 'samples', label: 'Hide expected output' },
];

export function CapabilityStaff() {
  const t = useT();
  const [d, setD] = useState<Staff | null>(null); const [edit, setEdit] = useState<Record<string, Template>>({});
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [notice, setNotice] = useState('');

  const load = async () => {
    const x = await api<Staff>('/api/v1/capability/staff'); setD(x);
    setEdit(Object.fromEntries(x.templates.filter(v => v.template).map(v => [v.levelCode, { ...v.template!, rules: { ...v.template!.rules } }])));
  };
  useEffect(() => { load().catch(x => setErr((x as ApiError).message || 'Something went wrong.')); }, []);
  const run = async (fn: () => Promise<void>) => {
    if (busy) return; setBusy(true); setErr(''); setNotice('');
    try { await fn(); } catch (x) { setErr((x as ApiError).message || 'Something went wrong.'); } finally { setBusy(false); }
  };
  const patch = (code: string, p: Partial<Template>) => setEdit(e => ({ ...e, [code]: { ...e[code], ...p } }));
  const save = (code: string) => run(async () => { await api('/api/v1/capability/templates', { method: 'PUT', body: { levelCode: code, ...edit[code] } }); await load(); setNotice('Template saved.'); });
  const setTier = (userId: string, code: string, tier: string) => run(async () => {
    await api('/api/v1/capability/override', { method: 'PUT', body: { userId, levelCode: code, tier: tier === '' ? null : tier } }); await load(); setNotice('Tier updated.');
  });

  if (!d) return err ? <p className="field-err" role="alert"><Tv v={err} /></p> : <p className="muted small">{t('Loading…')}</p>;
  const tiered = d.templates.filter(v => v.template);
  return (
    <div className="stack gap-16">
      {err && <p className="field-err" role="alert"><Tv v={err} /></p>}
      {notice && <p className="muted small" role="status"><Tv v={notice} /></p>}

      <section className="card card-pad stack gap-12" aria-label={t('Advanced tiers')}>
        <h2 className="h3">{t('Advanced tiers')}</h2>
        {tiered.length === 0 ? <p className="muted small">{t('No published module of the Data Analytics journey maps to a skill yet.')}</p> :
          <div className="table-wrap"><table className="tbl small">
            <thead><tr><th>{t('Module')}</th><th>{t('Tier name')}</th><th>{t('Main skill')}</th><th>{t('Threshold')}</th><th>{t('Rules')}</th><th>{t('On')}</th>{d.canEdit && <th />}</tr></thead>
            <tbody>{tiered.map(v => { const e = edit[v.levelCode]; if (!e) return null; return (
              <tr key={v.levelCode}>
                <td><Tv v={v.levelTitle} />{!v.saved && <span className="muted xs"> · {t('default')}</span>}</td>
                <td><input className="input" aria-label={t('Tier name')} value={e.name} disabled={!d.canEdit} maxLength={60} onChange={x => patch(v.levelCode, { name: x.target.value })} /></td>
                <td><select className="select" aria-label={t('Main skill')} value={e.skill} disabled={!d.canEdit} onChange={x => patch(v.levelCode, { skill: x.target.value })}>{d.skills.map(s => <option key={s} value={s}>{t(s)}</option>)}</select></td>
                <td><input className="input" type="number" min={1} max={100} style={{ width: 72 }} aria-label={t('Threshold')} value={e.threshold} disabled={!d.canEdit} onChange={x => patch(v.levelCode, { threshold: Number(x.target.value) })} /></td>
                <td className="stack gap-4">{RULES.map(r => (
                  <label key={r.key} className="row gap-4 xs"><input type="checkbox" checked={e.rules[r.key]} disabled={!d.canEdit} onChange={x => patch(v.levelCode, { rules: { ...e.rules, [r.key]: x.target.checked } })} /> {t(r.label)}</label>
                ))}</td>
                <td><input type="checkbox" aria-label={t('Tier on')} checked={e.active} disabled={!d.canEdit} onChange={x => patch(v.levelCode, { active: x.target.checked })} /></td>
                {d.canEdit && <td><button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={() => save(v.levelCode)}>{t('Save')}</button></td>}
              </tr>
            ); })}</tbody>
          </table></div>}
      </section>

      <section className="card card-pad stack gap-12" aria-label={t('Learners')}>
        <h2 className="h3">{t('Learners')}</h2>
        {d.learners.length === 0 ? <p className="muted small">{t('No learners yet.')}</p> :
          <div className="table-wrap"><table className="tbl small">
            <thead><tr><th>{t('Learner')}</th>{d.skills.map(s => <th key={s} title={s}><Tv v={s} /></th>)}</tr></thead>
            <tbody>{d.learners.map(l => (
              <Fragment key={l.userId}>
                <tr><td><b><Tv v={l.name} /></b></td>{d.skills.map(s => <td key={s}>{l.scores.find(x => x.skill === s)?.score ?? 0}</td>)}</tr>
                {tiered.length > 0 && <tr><td colSpan={d.skills.length + 1}>
                  <div className="row gap-12 wrap xs">{tiered.map(v => { const cur = l.tiers.find(x => x.levelCode === v.levelCode); return (
                    <label key={v.levelCode} className="row gap-4">
                      <Tv v={v.levelTitle} />:
                      <select className="select" aria-label={t('Tier for {name} on {module}', { name: l.name, module: v.levelTitle })} value={cur?.tier ?? ''} disabled={!d.canEdit || busy} onChange={x => setTier(l.userId, v.levelCode, x.target.value)}>
                        <option value="">{t('Decide at first visit')}</option>
                        <option value="standard">{t('Standard')}</option>
                        <option value="advanced">{t('Advanced')}</option>
                      </select>
                      {cur && <span className="muted">({t(cur.mode === 'auto' ? 'by score' : cur.mode === 'staff' ? 'by staff' : 'by learner')})</span>}
                    </label>
                  ); })}</div>
                </td></tr>}
              </Fragment>
            ))}</tbody>
          </table></div>}
      </section>
    </div>
  );
}

'use client';
/** Profile Doctor (docs/PROFILE_TOOLS_SPEC.md §5): paste a resume and/or LinkedIn text, get a score and a fix list. Nothing is stored. */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';
import { ProfileInput } from './ProfileInput';

type Finding = { id: string; severity: 'fix' | 'tip'; found: string; why: string; fix: string };
type Analysis = { score: number; checks: { id: string; label: string; weight: number; earned: number }[]; findings: Finding[]; strengths: string[]; evidenceGaps: { item: string; line: string }[]; stats: { words: number; bullets: number; bulletsWithNumbers: number; skills: number } };
type Compare = Record<'companiesOnlyInResume' | 'companiesOnlyInLinkedin' | 'titlesOnlyInResume' | 'titlesOnlyInLinkedin' | 'skillsOnlyInResume' | 'skillsOnlyInLinkedin', string[]>;
type Result = { resume: Analysis | null; linkedin: Analysis | null; compare: Compare | null };
const ROLES = [['', 'No target role'], ['data', 'Data Analyst'], ['agents', 'AI Agent Developer'], ['genai', 'GenAI Developer'], ['ml', 'Machine Learning Engineer']] as const;

function Report({ title, a }: { title: string; a: Analysis }) {
  const t = useT();
  const fixes = a.findings.filter(f => f.severity === 'fix'), tips = a.findings.filter(f => f.severity === 'tip');
  return (
    <section className="card card-pad stack gap-8" aria-label={title}>
      <h2 className="h3">{title}: {a.score}/100</h2>
      <p className="muted xs">{t('A checklist of completeness and clarity. It does not predict whether you will be hired.')}</p>
      {[...fixes, ...tips].map(f => (
        <div key={f.id + f.found} className="stack gap-4 small" style={{ borderTop: '1px solid var(--line, #e5e7eb)', paddingTop: 8 }}>
          <div><b>{t(f.severity === 'fix' ? 'Fix' : 'Tip')}:</b> <Tv v={f.found} /></div>
          <div className="muted"><Tv v={f.why} /></div>
          <div><i><Tv v={f.fix} /></i></div>
        </div>))}
      {a.strengths.length > 0 && <div className="small"><b>{t('Already good')}:</b> {a.strengths.map((s, i) => <span key={s}>{i > 0 && ' · '}<Tv v={s} /></span>)}</div>}
    </section>
  );
}

export function ProfileDoctor() {
  const t = useT(); const router = useRouter();
  const [resume, setResume] = useState(''); const [linkedin, setLinkedin] = useState(''); const [role, setRole] = useState(''); const [extra, setExtra] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [res, setRes] = useState<Result | null>(null);
  const run = async () => {
    if (busy) return; setBusy(true); setErr(''); setRes(null);
    try { setRes(await api<Result>('/api/v1/tools/profile-doctor', { method: 'POST', body: { resume: resume || undefined, linkedin: linkedin || undefined, targetRole: role || undefined, extraKeywords: extra.split(',').map(s => s.trim()).filter(Boolean).slice(0, 20) } })); }
    catch (x) { const a = x as ApiError; setErr(a.message || 'Something went wrong.'); } finally { setBusy(false); }
  };
  const gaps = res?.resume?.evidenceGaps ?? res?.linkedin?.evidenceGaps ?? [];
  const cmp = res?.compare; const diffs = cmp ? ([['Employers only on your resume', cmp.companiesOnlyInResume], ['Employers only on LinkedIn', cmp.companiesOnlyInLinkedin], ['Job titles only on your resume', cmp.titlesOnlyInResume], ['Job titles only on LinkedIn', cmp.titlesOnlyInLinkedin], ['Skills only on your resume', cmp.skillsOnlyInResume], ['Skills only on LinkedIn', cmp.skillsOnlyInLinkedin]] as const).filter(([, v]) => v.length) : [];
  return (
    <div className="stack gap-16">
      <div className="card card-pad stack gap-12">
        <ProfileInput label={t('Your resume')} value={resume} onChange={setResume} placeholder={t('Paste your resume text here')} />
        <ProfileInput label={t('Your LinkedIn profile (optional)')} value={linkedin} onChange={setLinkedin} linkedin placeholder={t('Paste the text of your LinkedIn profile here')} />
        <p className="muted xs">{t('What you add is checked in the request and then forgotten. Nothing is stored.')}</p>
        <div className="row gap-8 wrap" style={{ alignItems: 'flex-end' }}>
          <label className="stack gap-4 small">{t('Target role')}<select className="select" value={role} onChange={e => setRole(e.target.value)}>{ROLES.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</select></label>
          <label className="stack gap-4 small" style={{ flex: 1, minWidth: 200 }}>{t('Extra keywords from the job (comma separated)')}<input className="input" value={extra} maxLength={400} onChange={e => setExtra(e.target.value)} /></label>
          <button className="btn btn-primary btn-sm" type="button" disabled={busy || (resume.trim().length < 80 && linkedin.trim().length < 80)} onClick={run}>{t(busy ? 'Checking…' : 'Check my profile')}</button>
        </div>
        {err && <p className="field-err" role="alert"><Tv v={err} /></p>}
      </div>
      {res?.resume && <Report title={t('Resume')} a={res.resume} />}
      {res?.linkedin && <Report title="LinkedIn" a={res.linkedin} />}
      {diffs.length > 0 && <section className="card card-pad stack gap-8" aria-label={t('Resume and LinkedIn differ')}><h2 className="h3">{t('Resume and LinkedIn differ')}</h2><p className="muted xs">{t('Recruiters compare the two. Make them tell the same story.')}</p>
        {diffs.map(([l, v]) => <div key={l} className="small"><b>{t(l)}:</b> {v.join(', ')}</div>)}</section>}
      {gaps.length > 0 && <section className="card card-pad stack gap-8" aria-label={t('Done here, not yet on your profile')}><h2 className="h3">{t('Done here, not yet on your profile')}</h2><p className="muted xs">{t('These are recorded in your learning record but missing from your text. Add the ones that are true.')}</p>
        <ul className="stack gap-4" style={{ margin: 0, paddingLeft: 18 }}>{gaps.map(g => <li key={g.item} className="small"><b>{g.item}</b>: {g.line}</li>)}</ul></section>}
      {res && resume.trim() && <div><button className="btn btn-soft btn-sm" type="button" onClick={() => { try { sessionStorage.setItem('elevate.profileText', resume); } catch { /* storage may be blocked */ } router.push('/tools/profile-site'); }}>{t('Build my web page from this resume')}</button></div>}
    </div>
  );
}

'use client';
/**
 * Skills from a resume (docs/CAPABILITY_CLAIMS_SPEC.md §4, AC-5, AC-7). The resume is parsed on the server and only the
 * matched skills are kept. Matches marked "to confirm" are uncertain. The learner can delete them at any time.
 */
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';
import { ProfileInput } from '@/components/tools/ProfileInput';

type Skill = { skill: string; status: 'claimed' | 'unconfirmed' };
type Claims = { levels: { levelCode: string; levelTitle: string; skills: Skill[] }[] };

export function CapabilityClaims() {
  const t = useT();
  const [resume, setResume] = useState(''); const [claims, setClaims] = useState<Claims | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [notice, setNotice] = useState('');

  useEffect(() => {
    api<Claims>('/api/v1/capability/claims').then(setClaims).catch(x => setErr((x as ApiError).message || 'Something went wrong.'));
  }, []);

  const save = async () => {
    if (busy) return; setBusy(true); setErr(''); setNotice('');
    try {
      const out = await api<Claims>('/api/v1/capability/resume', { method: 'POST', body: { text: resume } });
      setClaims(out); setResume(''); setNotice('Your skills were updated. The resume text was not kept.');
    } catch (x) { setErr((x as ApiError).message || 'Something went wrong.'); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (busy) return; setBusy(true); setErr(''); setNotice('');
    try {
      await api('/api/v1/capability/claims?source=resume', { method: 'DELETE' });
      setClaims({ levels: [] }); setNotice('Your resume skills were deleted.');
    } catch (x) { setErr((x as ApiError).message || 'Something went wrong.'); }
    finally { setBusy(false); }
  };

  const hasClaims = (claims?.levels.length ?? 0) > 0;
  return (
    <div className="stack gap-16">
      <div className="card card-pad stack gap-12">
        <ProfileInput label={t('Your resume')} value={resume} onChange={setResume} placeholder={t('Paste your resume text here')} />
        <p className="muted xs">{t('Your resume is read to find these skills, then discarded. Only the skills and levels are kept until you delete them here.')}</p>
        <div className="row gap-8 wrap">
          <button className="btn btn-primary btn-sm" type="button" disabled={busy || resume.trim().length === 0} onClick={save}>{t(busy ? 'Checking…' : 'Find my skills')}</button>
          {hasClaims && <button className="btn btn-text btn-sm" type="button" disabled={busy} onClick={remove}>{t('Delete my resume skills')}</button>}
        </div>
        {err && <p className="field-err" role="alert"><Tv v={err} /></p>}
        {notice && <p className="muted small" role="status"><Tv v={notice} /></p>}
      </div>
      {claims && (hasClaims ? claims.levels.map(l => (
        <section key={l.levelCode} className="card card-pad stack gap-8" aria-label={l.levelTitle}>
          <h2 className="h3"><Tv v={l.levelTitle} /></h2>
          <ul className="stack gap-4 small">{l.skills.map(s => (
            <li key={s.skill}><Tv v={s.skill} /> <span className="muted xs">{s.status === 'unconfirmed' ? t('To confirm') : t('Found in your resume')}</span></li>
          ))}</ul>
        </section>
      )) : <p className="muted small">{t('No skills from this journey were found in your resume.')}</p>)}
    </div>
  );
}

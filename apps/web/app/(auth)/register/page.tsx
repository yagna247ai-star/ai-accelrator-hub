'use client';
/** Sign-up in two steps on one screen: 1 your course, 2 about you (docs/REGISTRATION_REDESIGN_SPEC.md). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AuthCard } from '@/components/auth/AuthCard';
import { CoursePicker } from '@/components/auth/CoursePicker';
import { api, ApiError } from '@/lib/client/api';
import { courseError, courseState, initialSlug, type CourseOption } from '@/lib/domain/courseCatalogCore';
import { cleanJoinCode } from '@/lib/domain/joinCodeCore';
import { Tr } from '@/components/i18n/Tr';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

type Form = { name: string; email: string; password: string; birthYear: string; inviteCode: string; guardianEmail: string; journeySlug: string; acceptTerms: boolean; trackAck: boolean };
type Key = keyof Form;
const THIS_YEAR = new Date().getFullYear();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Same rule as the server (lib/domain/account.ts): only the year is known, so assume the youngest possible age. */
function youngestAge(birthYear: string): number | null {
  const y = Number(birthYear);
  if (!birthYear || !Number.isInteger(y) || y < 1920 || y > THIS_YEAR) return null;
  return THIS_YEAR - y - 1;
}

function validate(f: Form): Partial<Record<Key, string>> {
  const e: Partial<Record<Key, string>> = {};
  if (f.name.trim().length < 2) e.name = 'Enter your full name.';
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'Enter a valid email address.';
  if (f.password.length < 10) e.password = 'Use at least 10 characters.';
  else if (!/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) e.password = 'Include at least one letter and one number.';
  const age = youngestAge(f.birthYear);
  if (age === null) e.birthYear = `Enter a year between 1920 and ${THIS_YEAR}.`;
  else if (age < 13) e.birthYear = 'Learners under 13 must be enrolled by their school or guardian.';
  else if (age < 18) {
    if (!EMAIL_RE.test(f.guardianEmail.trim())) e.guardianEmail = 'A parent or guardian email is required for learners under 18.';
    else if (f.guardianEmail.trim().toLowerCase() === f.email.trim().toLowerCase()) e.guardianEmail = 'Use your parent or guardian’s email, not your own.';
  }
  if (!f.acceptTerms) e.acceptTerms = 'Accept the terms and privacy notice to continue.';
  return e;
}

const ORDER: Key[] = ['inviteCode', 'journeySlug', 'trackAck', 'name', 'email', 'password', 'birthYear', 'guardianEmail', 'acceptTerms'];

export default function RegisterPage() {
  const t = useT();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [f, setF] = useState<Form>({ name: '', email: '', password: '', birthYear: '', inviteCode: 'AIHUB', guardianEmail: '', journeySlug: '', acceptTerms: false, trackAck: false }); // docs/REGISTRATION_HOME_SPEC.md AC-3
  const [domainKey, setDomainKey] = useState(''); // chosen industry domain (several courses when it has tracks)
  const [courses, setCourses] = useState<CourseOption[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [journeyCode, setJourneyCode] = useState('AIHUB');
  const [home, setHome] = useState<{ name: string; code: string | null } | null>(null); // where this code leads
  const [cohort, setCohort] = useState<{ name: string; fixedCourse: boolean } | null>(null); // the batch, when the code is a cohort's
  const [codeErr, setCodeErr] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  // Courses open for sign-up in the institution this code leads to. Reload when the code changes or the person presses Try again.
  useEffect(() => {
    let live = true;
    setCourses(null); setFailed(false);
    const q = journeyCode ? `?inviteCode=${encodeURIComponent(journeyCode)}` : '';
    api<{ journeys: CourseOption[]; institution?: { name: string; code: string | null } | null; cohort?: { name: string; fixedCourse: boolean } | null }>(`/api/v1/register/journeys${q}`, { method: 'GET' })
      .then(r => { if (!live) return; setHome(r.institution ?? null); setCohort(r.cohort ?? null); setCodeErr(''); setCourses(r.journeys); setF(p => ({ ...p, journeySlug: initialSlug(r.journeys, p.journeySlug), trackAck: false })); setDomainKey(''); })
      .catch((e: unknown) => {
        if (!live) return;
        setHome(null); setCohort(null);
        if (e instanceof ApiError && e.status === 400) { setCourses([]); setCodeErr(e.message); } // an unknown code: say so under the field
        else { setCourses(null); setFailed(true); }
      });
    return () => { live = false; };
  }, [journeyCode, reload]);

  // A batch link opens sign-up with its code filled in (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §6).
  const [inviteToken, setInviteToken] = useState('');
  // A hackathon join link (docs/HACKATHON_GUEST_SPEC.md rule 11): no course to choose; the account joins that hackathon only.
  const [hack, setHack] = useState<{ code: string; title: string; institution: string } | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search); const c = cleanJoinCode(q.get('code'));
    const hc = (q.get('hackathon') || '').trim();
    if (hc) api<{ title: string; institution: string }>(`/api/v1/hackathons/join?code=${encodeURIComponent(hc)}`, { method: 'GET' })
      .then(r => setHack({ code: hc, title: r.title, institution: r.institution }))
      .catch(() => setMsg('This join link does not work. Ask the organiser for a new one.'));
    if (!hc && q.get('guest') === '1' && q.get('invite')) setHack({ code: '', title: q.get('ht') || 'the hackathon', institution: q.get('hi') || '' }); // a guest invitation
    if (c) { setF(p => ({ ...p, inviteCode: c })); setJourneyCode(c); }
    const inv = q.get('invite'); if (inv) { setInviteToken(inv); const em = q.get('email'); if (em) setF(p => ({ ...p, email: em })); } // from an invitation email
  }, []);

  const state = courseState(courses, failed);
  const age = youngestAge(f.birthYear);
  const minor = age !== null && age >= 13 && age < 18;
  const clear = (k: Key) => setErrors(p => { if (!p[k]) return p; const n = { ...p }; delete n[k]; return n; });

  const set = (k: Key) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setF(p => ({ ...p, [k]: v }));
    clear(k);
  };

  const focusFirst = (errs: Partial<Record<Key, string>>) => {
    const k = ORDER.find(x => errs[x]);
    if (k) requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`#${k}`)?.focus());
  };

  const [dupAsk, setDupAsk] = useState(false); const [dupOk, setDupOk] = useState(false); // "You may already have an account" (docs/IDENTITY_DEDUP_RESEARCH.md)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setMsg('');
    if (!hack && state === 'loading') { setMsg('The courses are still loading. Please wait a moment.'); return; }
    if (!hack && state === 'error') { setMsg('We could not load the courses. Press Try again, then create your account.'); focusFirst({ journeySlug: 'x' }); return; }
    const local = validate(f);
    const open = courses ?? [];
    const problem = hack ? null : courseError(open, f.journeySlug, f.trackAck, domainKey);
    if (problem) local[/rules for the Critical/.test(problem) ? 'trackAck' : 'journeySlug'] = problem;
    if (Object.keys(local).length) { setErrors(local); setMsg('Please fix the highlighted fields.'); focusFirst(local); return; }
    setErrors({}); setBusy(true);
    try {
      const r = await api<{ next?: string | null }>('/api/v1/register', {
        body: {
          name: f.name.trim(), email: f.email.trim(), password: f.password, birthYear: Number(f.birthYear),
          inviteCode: hack ? '' : f.inviteCode.trim(), guardianEmail: minor ? f.guardianEmail.trim() : '', journeySlug: hack ? '' : f.journeySlug, acceptTerms: f.acceptTerms, trackAck: f.trackAck, inviteToken: inviteToken || undefined, confirmNewAccount: dupOk || undefined,
          hackathonCode: hack?.code || undefined,
        },
      });
      router.push(`/login?registered=1&email=${encodeURIComponent(f.email.trim())}${r?.next ? `&next=${encodeURIComponent(r.next)}` : ''}`);
    } catch (err) {
      const a = err instanceof ApiError ? err : new ApiError(0, 'UNKNOWN', 'Something went wrong. Please try again.');
      const fe = (a.details || {}) as Partial<Record<Key, string>>;
      setDupAsk(a.code === 'POSSIBLE_DUPLICATE');
      setErrors(fe); focusFirst(fe);
      setMsg(a.status === 409 ? a.message : a.requestId ? `${a.message} (Reference: ${a.requestId.slice(0, 8)})` : a.message);
      setBusy(false);
    }
  };

  const field = (k: Key, label: string, opts: { type?: string; hint?: string; ac?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']; required?: boolean; extra?: React.ReactNode } = {}) => (
    <div>
      <label className="field-label" htmlFor={k}><Tv v={label} />{opts.required !== false && <span aria-hidden="true" style={{ color: 'var(--danger)' }}> *</span>}</label>
      <div style={{ position: 'relative' }}>
        <input className="input" id={k} name={k} type={opts.type || 'text'} autoComplete={opts.ac} inputMode={opts.inputMode}
          value={String(f[k])} onChange={set(k)} required={opts.required !== false} disabled={busy}
          aria-invalid={!!errors[k]} aria-describedby={errors[k] || opts.hint ? `${k}-h` : undefined}
          style={errors[k] ? { borderColor: 'var(--danger)', ...(opts.extra ? { paddingRight: 64 } : {}) } : opts.extra ? { paddingRight: 64 } : undefined} />
        <Tv v={opts.extra} />
      </div>
      {errors[k] ? <div className="field-err" id={`${k}-h`} role="alert"><Tv v={errors[k]} /></div> : opts.hint ? <div className="field-hint" id={`${k}-h`}><Tv v={opts.hint} /></div> : null}
    </div>
  );

  return (
    <AuthCard wide title={t('Create your account')} subtitle="Free to start. Choose your course, then tell us about you. Level 1 opens immediately.">
      <form ref={formRef} className="reg-grid" onSubmit={submit} noValidate aria-busy={busy}>
        <section className="stack gap-16" aria-labelledby="reg-s1">
          <h2 className="reg-step" id="reg-s1"><span className="reg-n" aria-hidden="true">1</span>{hack ? <Tr>Your hackathon</Tr> : <Tr>Your course</Tr>}</h2>
          {hack ? <p className="course-note" role="status" style={{ margin: 0 }}><Tr>You are joining the hackathon</Tr> <b><Tv v={hack.title} /></b> {hack.institution ? <><Tr>at</Tr> <b><Tv v={hack.institution} /></b></> : null}. <Tr>You will see only this hackathon.</Tr></p> : <>
          <div onBlur={() => { const c = f.inviteCode.trim(); if (c !== journeyCode && (c === '' || c.length >= 4)) setJourneyCode(c); }}>
            {field('inviteCode', 'Institution code', { required: false, ac: 'off', hint: 'AIHUB joins AI Accelerator Hub. If your skill centre, college or company gave you a code (e.g. SLNHRD) or a batch invite code, type it instead. An admin can move you later.' })}
            {codeErr ? <p className="small" role="alert" style={{ color: 'var(--danger, #b42318)', margin: '4px 0 0' }}><Tv v={codeErr} /></p>
              : home ? <p className="small muted" role="status" style={{ margin: '4px 0 0' }}><Tr>You&apos;ll join</Tr>: <b><Tv v={home.name} /></b>{home.code ? <> · <span className="kbd-code">{home.code}</span></> : null}{cohort ? <> · <Tr>Batch</Tr>: <b><Tv v={cohort.name} /></b></> : null}</p> : null}
          </div>
          {state === 'loading' && <div className="course-note" role="status" aria-live="polite"><Tr>Loading the courses…</Tr></div>}
          {state === 'error' && (
            <div className="course-note" id="journeySlug" tabIndex={-1} role="alert">
              <Tr>We could not load the courses. Check your connection and try again.</Tr>{' '}
              <button type="button" className="btn btn-sm" onClick={() => setReload(n => n + 1)}><Tr>Try again</Tr></button>
            </div>
          )}
          {state === 'empty' && !codeErr && (
            <div className="course-note" role="status">
              <b><Tr>No course is open for sign-up yet.</Tr></b>{' '}
              <Tr>You can still create your account now. When your institution opens a course, you will choose it the first time you sign in.</Tr>
            </div>
          )}
          {state === 'ready' && courses && (
            <>
              {cohort?.fixedCourse && <p className="small" style={{ margin: 0 }}><b><Tr>Your batch follows this course.</Tr></b> <Tr>It was set by your institution, so there is nothing to choose.</Tr></p>}
              <CoursePicker courses={courses} slug={f.journeySlug} domainKey={domainKey} disabled={busy}
                onDomain={setDomainKey} onPick={s => { setF(p => ({ ...p, journeySlug: s })); clear('journeySlug'); }}
                ack={f.trackAck} onAck={v => { setF(p => ({ ...p, trackAck: v })); clear('trackAck'); }} error={errors.journeySlug || errors.trackAck} />
              <p className="field-hint" style={{ margin: 0 }}>{domainKey ? <Tr>Your track can change until Module 1 is complete; your points are always kept.</Tr> : <Tr>You can ask an admin to switch you later; your progress is kept.</Tr>}</p>
            </>
          )}
          </>}
        </section>

        <section className="stack gap-16" aria-labelledby="reg-s2">
          <h2 className="reg-step" id="reg-s2"><span className="reg-n" aria-hidden="true">2</span><Tr>About you</Tr></h2>
          {field('name', 'Full name', { ac: 'name' })}
          {field('email', 'Email', { type: 'email', ac: 'email', inputMode: 'email' })}
          {field('password', 'Password', {
            type: showPw ? 'text' : 'password', ac: 'new-password', hint: 'At least 10 characters, with a letter and a number.',
            extra: <button type="button" className="link small" onClick={() => setShowPw(s => !s)} aria-controls="password" aria-pressed={showPw}
              style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontWeight: 700 }}>{showPw ? <Tr>Hide</Tr> : <Tr>Show</Tr>}</button>,
          })}
          {field('birthYear', 'Year of birth', { type: 'text', inputMode: 'numeric', ac: 'bday-year', hint: 'Used only to apply age-appropriate safety settings.' })}
          {minor && field('guardianEmail', 'Parent or guardian email', { type: 'email', ac: 'off', inputMode: 'email', hint: 'Required for learners under 18. Community features unlock after consent.' })}
          <div>
            <label className="small" htmlFor="acceptTerms" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: 'pointer' }}>
              <input id="acceptTerms" type="checkbox" checked={f.acceptTerms} onChange={set('acceptTerms')} disabled={busy}
                aria-invalid={!!errors.acceptTerms} aria-describedby={errors.acceptTerms ? 'acceptTerms-h' : undefined} style={{ marginTop: 3, flex: 'none', width: 16, height: 16 }} />
              <span><Tr>I agree to the terms and the privacy notice. My data is used to run my learning journey and is never sold.</Tr></span>
            </label>
            {errors.acceptTerms && <div className="field-err" id="acceptTerms-h" role="alert"><Tv v={errors.acceptTerms} /></div>}
          </div>
          {msg && <p className="field-err" role="alert" aria-live="assertive" style={{ marginTop: 0 }}><Tv v={msg} /></p>}
          {dupAsk && !dupOk && <p className="small"><Link href="/login"><Tr>Sign in</Tr></Link> · <Link href="/forgot-password"><Tr>Reset password</Tr></Link> · <button type="button" className="btn btn-text btn-sm" onClick={() => { setDupOk(true); setDupAsk(false); setMsg('Thanks. Submit the form again to continue.'); }}><Tr>This is not me</Tr></button></p>}
          <button className="btn btn-gold btn-block" type="submit" disabled={busy}>{busy ? <Tr>Creating account…</Tr> : <Tr>Create account</Tr>}</button>
          <p className="small text-2"><Tr>Already have an account?</Tr> <Link className="link" href="/login"><Tr>Sign in</Tr></Link></p>
        </section>
      </form>
    </AuthCard>
  );
}

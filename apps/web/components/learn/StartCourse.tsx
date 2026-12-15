'use client';
/** "Choose your course" for a learner who has none yet: the same cards as sign-up, then Start (docs/REGISTRATION_REDESIGN_SPEC.md §2.5). */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';
import { CoursePicker } from '@/components/auth/CoursePicker';
import { courseError, initialSlug, type CourseOption } from '@/lib/domain/courseCatalogCore';
import { Tr } from '@/components/i18n/Tr';

export function StartCourse({ courses }: { courses: CourseOption[] }) {
  const router = useRouter();
  const [slug, setSlug] = useState(() => initialSlug(courses, ''));
  const [domainKey, setDomainKey] = useState('');
  const [ack, setAck] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);

  const start = async () => {
    const problem = courseError(courses, slug, ack, domainKey);
    if (problem) { setErr(problem); return; }
    setBusy(true); setErr('');
    try { await api('/api/v1/me/courses', { body: { slug, trackAck: ack } }); router.push('/levels'); router.refresh(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'); setBusy(false); }
  };

  return (
    <div className="card card-pad stack gap-16" style={{ maxWidth: 760 }}>
      <CoursePicker courses={courses} slug={slug} onPick={s => { setSlug(s); setErr(''); }} domainKey={domainKey} onDomain={setDomainKey} ack={ack} onAck={setAck} error={err || undefined} disabled={busy} />
      <button type="button" className="btn btn-gold" onClick={start} disabled={busy} style={{ alignSelf: 'flex-start' }}>{busy ? <Tr>Starting…</Tr> : <Tr>Start this course</Tr>}</button>
    </div>
  );
}

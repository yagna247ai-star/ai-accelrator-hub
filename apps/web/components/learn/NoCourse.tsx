import { requireCtx, hasPerm } from '@/lib/server/context';
import { openCoursesFor } from '@/lib/domain/journeyAccess';
import { StartCourse } from './StartCourse';
import { Tr } from '@/components/i18n/Tr';

/** Shown in place of any learner page when the learner has no course yet (docs/REGISTRATION_REDESIGN_SPEC.md AC-6). */
export async function NoCourse() {
  const ctx = await requireCtx();
  const { courses } = hasPerm(ctx, 'learn:self') ? await openCoursesFor(ctx) : { courses: [] };
  const open = courses.map(({ id: _id, fromTenantId: _from, ...c }) => c);
  return (<>
    <section className="ph ph-cream"><div style={{ position: 'relative' }}><span className="eyebrow"><Tr>Your course</Tr></span><h1 id="pageTitle"><Tr>Choose your course to begin</Tr></h1>
      <p className="desc"><Tr>Your account is ready. Pick the course you want to learn; Level 1 opens as soon as you start.</Tr></p></div></section>
    {open.length > 0 ? <div style={{ marginTop: 20 }}><StartCourse courses={open} /></div> : (
      <div className="card empty" role="status" style={{ marginTop: 20 }}>
        <h2 className="h3"><Tr>No course is open yet</Tr></h2>
        <p className="text-2" style={{ marginTop: 6, maxWidth: '56ch', marginInline: 'auto' }}><Tr>Your institution has not opened a course for new learners yet. Ask your mentor or institution admin to open one. It will appear here as soon as they do.</Tr></p>
      </div>
    )}
  </>);
}

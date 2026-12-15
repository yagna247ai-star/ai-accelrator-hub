/**
 * The setup checklist for an institution (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §4 and §5). Pure.
 * Status is read from counts each time, never stored, so it cannot be out of date.
 */
export type SetupSnapshot = {
  /** The self-serve institution (type platform): people register without a batch, so cohorts are optional. */
  selfServe: boolean;
  institution: { hasCode: boolean; hasAdmin: boolean };
  courses: { offered: number; withLevel1: number; hasDefault: boolean };
  cohorts: { total: number; withCourse: number; withoutCourse: number; withDate: number };
  content: { levelsTotal: number; levelsPublished: number };
  people: { staff: number; learners: number };
};
export type StepId = 'institution' | 'courses' | 'cohorts' | 'content' | 'people' | 'launch';
export type StepState = 'done' | 'next' | 'blocked' | 'optional';
export type Step = { id: StepId; n: number; title: string; state: StepState; reason: string; href: string; blockedBy?: StepId };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const TITLE: Record<StepId, string> = { institution: 'Institution', courses: 'Courses', cohorts: 'Cohorts', content: 'Content', people: 'People', launch: 'Launch' };
const HREF: Record<StepId, string> = { institution: '/settings/institute', courses: '/admin/journeys', cohorts: '/settings/cohorts', content: '/admin/materials', people: '/settings/people', launch: '/settings/cohorts' };
const ORDER: StepId[] = ['institution', 'courses', 'cohorts', 'content', 'people', 'launch'];

export function setupStatus(s: SetupSnapshot): { steps: Step[]; ready: boolean; doneCount: number; total: number; next: StepId | null } {
  const raw: Record<StepId, { state: 'done' | 'next' | 'optional'; reason: string }> = {
    institution: !s.institution.hasCode ? { state: 'next', reason: 'Give the institution a registration code.' }
      : !s.institution.hasAdmin ? { state: 'optional', reason: 'Recommended: name an owner admin. Invite them by email, or promote someone who has registered. You can carry on without one.' }
      : { state: 'done', reason: 'Code and owner admin are set.' },
    courses: s.courses.offered === 0 ? { state: 'next', reason: 'No course is offered yet, so learners have nothing to choose. Offer one from the catalogue or build your own.' }
      : s.courses.withLevel1 === 0 ? { state: 'next', reason: 'None of the offered courses has a Level 1 yet, so nobody can start. Add Level 1.' }
      : !s.courses.hasDefault ? { state: 'next', reason: 'Choose a default course for people who register with only the institution code.' }
      : { state: 'done', reason: `${plural(s.courses.offered, 'course is', 'courses are')} offered, one is the default.` },
    cohorts: s.cohorts.total === 0 ? (s.selfServe ? { state: 'optional', reason: 'Optional here: people join on their own without a batch.' } : { state: 'next', reason: 'Create the first cohort (a batch of one course) so it gets a batch link.' })
      : s.cohorts.withoutCourse > 0 ? { state: 'next', reason: `${plural(s.cohorts.withoutCourse, 'cohort has', 'cohorts have')} no course yet. Set one so the batch link can enrol learners.` }
      : s.cohorts.withDate === 0 ? { state: 'next', reason: 'Set a start date on a cohort.' }
      : { state: 'done', reason: `${plural(s.cohorts.total, 'cohort', 'cohorts')}, each with a course.` },
    content: s.content.levelsTotal === 0 || s.content.levelsPublished < s.content.levelsTotal
      ? { state: 'next', reason: `${s.content.levelsPublished} of ${s.content.levelsTotal} levels are published. Publish the rest so learners do not meet “content coming”.` }
      : { state: 'done', reason: `All ${s.content.levelsTotal} levels are published.` },
    people: s.people.staff === 0 ? { state: 'next', reason: 'Add a mentor or reviewer, so submissions get reviewed.' } : { state: 'done', reason: `${plural(s.people.staff, 'mentor or reviewer', 'mentors and reviewers')}, ${plural(s.people.learners, 'learner', 'learners')}.` },
    launch: { state: 'done', reason: '' }, // decided below, from the steps before it
  };

  const steps: Step[] = [];
  let firstOpen: StepId | null = null; // the first earlier step that is not done or optional
  for (const id of ORDER) {
    const n = ORDER.indexOf(id) + 1; const base = { id, n, title: TITLE[id], href: HREF[id] };
    if (id === 'launch') {
      if (firstOpen) steps.push({ ...base, state: 'blocked', blockedBy: firstOpen, reason: `Finish ${TITLE[firstOpen].toLowerCase()} first: learners cannot join until then.` });
      else if (s.people.learners === 0) steps.push({ ...base, state: 'next', reason: 'Everything is ready. Share the batch link or the institution code so the first learners can join.' });
      else steps.push({ ...base, state: 'done', reason: `Live: ${plural(s.people.learners, 'learner has', 'learners have')} joined.` });
      continue;
    }
    // Courses need the institution; everything after courses needs a course. People and content wait for courses only.
    const dep: StepId | null = id === 'courses' ? (steps[0].state !== 'next' ? null : 'institution') : id === 'institution' ? null : (steps[1].state === 'done' ? null : 'courses');
    if (dep) { steps.push({ ...base, state: 'blocked', blockedBy: dep, reason: dep === 'institution' ? 'Finish the institution step first: it needs a registration code.' : 'Blocked until a course is offered: there is nothing to run without one.' }); if (!firstOpen) firstOpen = id; continue; }
    const r = raw[id]; steps.push({ ...base, state: r.state, reason: r.reason });
    if (r.state === 'next' && !firstOpen) firstOpen = id;
  }
  const doneCount = steps.filter(x => x.state === 'done').length;
  const ready = steps.every(x => x.state === 'done' || x.state === 'optional');
  return { steps, ready, doneCount, total: steps.length, next: steps.find(x => x.state === 'next')?.id ?? null };
}

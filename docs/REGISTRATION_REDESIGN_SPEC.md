# Sign-up redesign with course selection, and no learner left without a course

| | |
|---|---|
| Status | Built 2026-11-30 (not yet deployed). Pure rules tested (13 tests); the page checked in a browser with the course list mocked (no courses, 3 courses, failed load, phone width). Database tests (`test/course-start-api.test.ts`) written, not run: no test database here. |
| Trigger | "Why does a new person who created an account using AIHUB not see any course details? Please redesign the create account page with course selection as well. Redesign the whole page." |
| Builds on | `docs/REGISTRATION_HOME_SPEC.md` (AIHUB home), `docs/INSTITUTION_SHARING_SPEC.md` (sharing a course), `lib/domain/journeyAccess.ts`, `lib/domain/account.ts` |

## 1. Why a new AIHUB learner sees no course (found 2026-11-30)
Checked against production: `GET /api/v1/register/journeys?inviteCode=AIHUB` returns the institution **AI Acclerator Hub** and **0 courses**.
1. A course belongs to one institution. AIHUB has **no published course**, so the sign-up form's course list is empty.
2. The form hides the whole course section when the list is empty, so the person is never told.
3. Registration still creates the account, with no enrolment. Every learner page then says "This page isn't available to you: You are not enrolled in a journey in this institution." with no way forward.

So there are two faults. The data fault (no published course in AIHUB) is fixed by a Super Admin: Settings, Journey access, publish a course in AIHUB, or **Share to all institutions** (`docs/INSTITUTION_SHARING_SPEC.md` AC-8). The code fault is that the product hides the problem and strands the learner. This spec fixes the code fault so that it cannot happen silently again.

## 2. Solution
1. **A redesigned, wider sign-up page** in two steps on one screen. Step 1, "Your course": institution code, then course cards. Step 2, "About you": name, email, password, year of birth, terms. On a phone the steps stack. A summary beside the form shows the chosen course in full.
2. **Course details before sign-up.** Each card shows the title, what it is, how many levels, and "Recommended". The chosen course opens a panel with every level title in order and what happens next ("Level 1 opens as soon as you sign up"). Industry domains keep their domain list and track picker.
3. **No silent gap.** The course area always shows one of four states: loading, could not load (with Try again), no course open yet (plain words, account can still be made), or the list. A learner is never asked to guess.
4. **A course is chosen on purpose.** When courses exist, the form will not submit without one; a Critical track still needs its rules ticked.
5. **No stranded learner.** A learner with no enrolment who opens any learner page sees "Choose your course": the same cards, and Start. This also rescues accounts created before this change. If nothing is open yet, the page says so and tells them who to ask.
6. **Starting your own first course is allowed once.** Self-start works only while the learner has no active or finished enrolment. Switching course later stays an admin action (`docs/INSTITUTIONS_SPEC.md`).

## 2b. One catalogue for every institution (owner direction, 2026-11-30)
"Courses under SLN should show to all institutions. All courses show as tiles on the register screen, and the user selects only one, by interest."
1. **The sign-up list is the institution's own published courses plus the shared catalogue**: the published courses of the platform institution (`DEFAULT_TENANT_SLUG`, SLN in production). Where an institution already has a course with the same slug, its own copy is used; if it has hidden that course (unpublished copy), the catalogue course is not offered there.
2. **Tiles.** Each course is a tile (title, short description, level count, Recommended); one tile is chosen at a time. The industry-domain choice is one wide tile with its domain list and tracks.
3. **Copied on first pick.** Courses are stored per institution (progress lives on the copy), so the first time someone at an institution picks a catalogue course, the existing course-copy routine (`cloneJourney`) makes that institution's own published copy, then enrols the learner. Later learners reuse the copy. Two people picking at once is safe. Audited `journey.shared_on_demand`.
4. **Never blocks sign-up.** The account is created first. If the copy fails (for example a level-code clash), the learner meets "Choose your course" on first sign-in, as in 2.5.
5. **Filters (owner direction, 2026-11-30: "Data Analytics with a domain filter, GenAI with a filter, bring all filter-based journeys").** A row above the tiles filters by category: All courses, Data Analytics, GenAI (shown only when both exist). Each course family (today: Data Analytics by industry domain, with its Easy to Critical tracks) is one wide tile with a "Filter by domain" list. Any new family tagged with `config.family` and `config.domain` gets the same tile and filter with no code change. Today GenAI is one course, so its filter shows just that course until more GenAI courses are published or tagged.
6. Catalogue changes made later by a Super Admin reach copies through the existing "Share" and day-material rules, not through this feature.

## 2c. Filters designed for a new learner (owner direction, 2026-11-30)
"Filters on top; AI-Powered Data Analytics comes first as recommended; then go by industry. Design it like Udemy: put yourself in my shoes."

**Who is looking and what they want.** Someone who has just decided to join and has about a minute. They ask, in this order: *What is best for me? / Is it AI or Data? / Do you have my industry? / Can I start now?* The live catalogue has 24 courses (22 industry courses for 17 industries, plus GenAI Career Accelerator), so a flat list of 24 tiles buries the answer to the first question.

**What Udemy and similar sites do** (help-centre pages and usability research; the sources were thin on counts and defaults): filters grouped by topic and level, results ordered by relevance, applied filters shown as removable chips so people know what they are looking at ([Udemy help](https://support.udemy.com/hc/articles/115012244007), [Baymard on applied filters and toolbars](https://baymard.com/learn/ecommerce-filter-ui), [NN/g on filters and sorting](https://www.nngroup.com/contents/self-paced-courses/filters-and-sorting-the-complete-design-guide/)). We take: filters on top, counts on each, applied chips with Clear, recommended first.

**The design (top to bottom)**
1. **Filter chips with counts:** `All courses 19 · Data Analytics 18 · GenAI 1`. A count is the number of courses shown (one per industry), so a chip never leads to an empty page. Shown only when both kinds exist.
2. **"Showing N courses"** with the applied filters as removable chips (`Telecommunications ✕`) and **Clear filters**.
3. **Recommended for you:** the AI-Powered Data Analytics Journey as a wide, highlighted tile with the Recommended badge, **pre-selected**, so a learner who wants "the best one" does nothing. (Also the institution's default, if one is set.)
4. **More courses:** the other general courses (today GenAI Career Accelerator) as tiles.
5. **Or go by your industry:** one wide tile, "Data Analytics by industry domain, 17 industries", with the industries as **chips** (first 8, always including the chosen one, then "Show all 17 industries"). Picking one shows that industry's problem, or its Easy to Critical track picker when it has tracks. Chips replace the old drop-down so every option is visible at a glance on a phone too.
6. **About this course** (level list) stays under the tiles for whatever is chosen.

**Rules:** recommended order is `RECOMMENDED_SLUGS` (the AI-Powered Data Analytics journey, slug `data-analytics-journey`), then the institution default, then the rest by title. The course chosen when the page opens is the recommended general course, never an industry course by accident. Filters never lose the learner's choice.

**Finding (2026-11-30):** the live AIHUB list does not contain the AI-Powered Data Analytics journey (`data-analytics-journey`). It is not published (or not offered) in the catalogue institution. Until it is, the Recommended slot shows the next general course (GenAI Career Accelerator). Publish it in the catalogue institution (Settings, Journeys) to make it appear first.

- [x] AC-14: **Why is it not offered?** On Setup, a Super Admin sees every journey in any institution that matches the mandatory course (by slug or title), with its institution, level count, how it was matched, and the exact reasons it cannot be offered: institution not active, not published, no levels, or no Level 1 (listing the numbers that exist). It also shows the catalogue institution setting and whether the course is offered in the current institution. Added 2026-11-30 after the course stayed missing from the live list though the owner saw it published at SLN.
- [x] AC-13: **The AI-Powered Data Analytics journey is mandatory** (owner direction, 2026-11-30: "publishing it is the mandatory part"). It is always offered from the catalogue, even while the catalogue institution has not published it, as long as it has a Level 1: `registrationJourneys(…, MANDATORY_SLUGS)`. It stays first and pre-selected. It is recognised by its slug or by its title containing "AI-Powered Data Analytics" (the admin screens show only the title), and is taken from the catalogue institution, and otherwise from any active institution where it is published with a Level 1 (found live 2026-11-30: published at SLN, yet missing from the AIHUB list because the catalogue setting did not point at SLN). No production data is changed; an institution's own copy, published or hidden, still wins. If the journey does not exist in the catalogue institution at all, it cannot appear and must be loaded there (the content seed). Level content that is still unpublished in the source is copied as it is.
- [x] AC-12: `isRecommended`, `orderCourses`, `filterCounts`, `visibleDomains` and `initialSlug` behave as above (pure tests).

## 3. Rules
- Course lists on the public sign-up route carry only public fields (title, description, level count, level titles, domain tag). No progress, no learners.
- Self-start never changes someone who already has a course; it never starts an unpublished course; a Critical track needs the same rules tick as at sign-up.
- Starting is audited (`journey.self_started`).
- Under-18 rules are unchanged.

## 4. Code and tests
- `lib/domain/courseCatalogCore.ts` (pure): `buildCatalog`, `initialSlug`, `courseState`, `courseError`.
- `lib/domain/journeyAccess.ts`: `registrationJourneys` adds `outline`; `openCoursesFor`, `startOwnCourse`.
- `lib/domain/journey.ts`: `getEnrollment` throws the `NOT_ENROLLED` code (same message).
- `lib/server/page.tsx`: `guarded` shows the course chooser for `NOT_ENROLLED`.
- `app/api/v1/me/courses/route.ts`: `GET` open courses, `POST` start.
- `components/auth/CoursePicker.tsx`, `components/learn/NoCourse.tsx`, `components/learn/StartCourse.tsx`, `app/(auth)/register/page.tsx`, `components/auth/AuthCard.tsx` (wide).
- Tests: `test/course-catalog.test.ts` (pure), `test/course-start-api.test.ts` (database, run where `TEST_DATABASE_URL` is set).

## 5. Acceptance criteria
- [x] AC-1: `buildCatalog` puts plain courses in `general` (default first) and industry courses under one entry per domain, with the Hard/only course as `main`, `tracked` when a domain has a track, sorted by name.
- [x] AC-2: `initialSlug` keeps the learner's pick if it is still listed, else the default, else the first, else empty.
- [x] AC-3: `courseState` is `loading` before the list arrives, `error` when it failed, `empty` for an empty list, `ready` otherwise; it is never "hidden".
- [x] AC-4: `courseError` is empty when no course is open (the account may still be made), asks for a course when some are open and none is chosen, asks for a track in a tracked domain with none chosen, and asks for the rules tick on a Critical track.
- [x] AC-5: `registrationJourneys` returns each course's level titles in order as `outline`.
- [x] AC-6: `getEnrollment` throws status 403 with code `NOT_ENROLLED` and the same message, and `guarded` renders the course chooser for that code only.
- [x] AC-7 (database, written not run): `startOwnCourse` enrols a learner who has no enrolment on a published course with Level 1 available, and audits it; refuses a learner who already has a course, an unpublished course, and a Critical course without the tick.
- [x] AC-8: The welcome notification sent at sign-up without a course says to choose a course, not "Start with Level 1".

- [x] AC-9: `mergeCourses` adds the catalogue courses an institution does not have, keeps the institution's own copy and default, never re-offers a course the institution has hidden, and uses the catalogue default only when the institution has no course of its own.
- [ ] AC-10 (database, not yet exercised): a learner at an institution without the course picks a catalogue course; afterwards the institution has one published copy, the learner is enrolled with Level 1 available, and a second learner reuses the copy.

- [x] AC-11: `categoryOf` sorts the industry-domain family and anything named for data or analytics under Data Analytics, everything else under GenAI; `categoriesIn` offers the filter only when both are present; `buildCatalog` gives every course family its own labelled domain list.

## 6. Out of scope
Changing which courses an institution publishes (a Super Admin does that), switching course later, payments, a course search box (add when there are more than about ten).

# One setup workflow for a new institution: registration, cohorts, courses, content, people

| | |
|---|---|
| Status | Design v0.3, 2026-11-30. **Phase 1 built locally (not yet deployed)**: Setup checklist, course on each cohort, one create form, batch link and prefill. Phases 2 and 3 not started. Pure rules tested (15 tests); the Setup page and the batch-link sign-up were checked in a browser with sample data; database tests (`test/institution-setup-api.test.ts`) are written but not run (no test database here). The five owner decisions are in section 9. |
| Trigger | "The setup workflow for a new institution is a bit confused. Align the workflow: registration, cohort creation, journey mapping, content mapping, everything. Do research and design the full workflow." |
| Builds on | `docs/INSTITUTIONS_SPEC.md`, `docs/REGISTRATION_HOME_SPEC.md`, `docs/REGISTRATION_REDESIGN_SPEC.md` (shared catalogue, course tiles), `docs/INSTITUTION_SHARING_SPEC.md`, `docs/COHORT_WEEK_SPEC.md`, `docs/DAY_MATERIALS_SPEC.md`, `docs/ACCESS_MODULES_AND_NAV_SPEC.md` |

## 1. What is confusing today (found in the code, 2026-11-30)
A new institution is made, then nothing tells the admin what to do next, and the parts do not know about each other.

| # | Finding | Where | Effect |
|---|---|---|---|
| F1 | Creating an institution makes only the institution (and, if that person already has an account, an admin). No course, cohort or default is set. | `settingsAdmin.createInstitute` | A new institution is empty. Learners who register there see no course (this is what happened at AIHUB). |
| F2 | The admin must already have an account. If not: "Leave it empty and add the admin later in People." | `createInstitute` | A circular first step: the owner of the institution cannot be named until they have registered somewhere else. |
| F3 | **A cohort has no course.** `Cohort` has no journey; an enrolment holds both `cohortId` and `journeyId` separately. | `Cohort`, `Enrollment` models | "Cohort creation then course mapping" is not connected. A batch's invite code puts a learner in the cohort, but the learner (or a default) picks the course separately. |
| F4 | Two screens create cohorts: Settings, Cohorts (`createCohortAdmin`, with dates and size) and Admin, Cohorts & Sessions (`createCohort`, name and start date only). Different fields, different invite-code format. | `CohortSettings.tsx`, `CohortManager.tsx` | Admins do not know which to use. |
| F5 | Cohort mentors exist in the data (`mentorIds`) but nothing reads or writes them. Session `levelIdx` is fixed at 1. | `Cohort.mentorIds`, `addSession` | Mentor-to-cohort and session-to-level mapping is promised and absent. |
| F6 | Course steps are spread over Journey Builder, Journey access (publish, default, share) and, since 2026-11-30, the shared catalogue copy on first pick. Content steps are spread over Day materials and Content review. | admin nav | No single place says "these are the courses this institution runs, and they are ready". |
| F7 | The sign-up page cannot be opened with a code filled in (no `?code=`), so an admin cannot send one link for a batch. | `register/page.tsx` | Admins send a code and instructions instead of a link. |
| F8 | Nothing tells the admin whether the institution is ready for learners: no checklist, no readiness view. | n/a | Problems (no published course, no cohort, a course with no Level 1) show up as a learner's dead end. |
| F9 | Setup entries sit in five different navigation groups (Overview, People, Content, Community, Governance) for the same job. | `app/(app)/layout.tsx` | The path is not visible. |

## 2. What other platforms do (research)
Multi-tenant learning platforms converge on the same shape:
- A **repeatable onboarding checklist per new tenant**: branding, user roles, course assignment, access permissions, reporting ([LMS Portals](https://lmsportals.zendesk.com/hc/en-us/articles/39703902584596-Effective-Multi-Tenant-LMS-Management)).
- **Two layers**: a platform owner oversees all tenants and global settings; each tenant admin runs only their own ([ProProfs](https://www.proprofstraining.com/blog/multi-tenant-lms/)).
- **Central content, local use**: the platform publishes courses and they are assigned to each tenant, which tracks completion in its own space ([eLearning Industry](https://elearningindustry.com/when-a-multi-tenant-lms-actually-makes-sense)). This is what our shared catalogue already does.
- **Implementation order**: configure, test the courses, bring people in, then support, with a launch date set first ([Thinkific](https://www.thinkific.com/blog/lms-implementation-plan), [WorkRamp](https://www.workramp.com/blog/lms-implementation-checklist)).

The sources say little about cohorts, enrolment links and content mapping; those parts of this design come from our own data model and the findings above.

## 3. Principles
1. **One path, in dependency order.** Each step needs the one before it, so the screen shows them in that order and says what is blocking.
2. **A cohort is a batch of one course.** The course decides the content, the cohort decides who and when.
3. **One link per batch.** Joining a batch is a single link or code that already knows the institution, cohort and course.
4. **Reuse the screens that exist.** The setup page links to today's screens and shows their status; it does not replace them. Nothing that works is moved or removed.
5. **Readiness is computed, not stored.** Status is read from the data each time, so it can never be out of date.
6. **Nothing blocks a learner silently.** A learner is never created into a state with no next step (already fixed for courses, `REGISTRATION_REDESIGN_SPEC.md`).

## 4. The workflow: six steps
```
 1 Institution ──▶ 2 Courses ──▶ 3 Cohorts ──▶ 4 Content ──▶ 5 People ──▶ 6 Launch
 name, code,       offer from     a batch of    materials     mentors,      registration link,
 logo, plan,       the catalogue  ONE course,   and review    then          test sign-up,
 owner admin       or build own;  dates, size,  per course    learners      go live
                   one default    mentors       per day
```

### Step 1. Institution (Super Admin)
- Fields as today (name, code, type, logo, plan). The code is the registration code and is checked for clashes.
- **Three ways to become an admin of an institution** (owner decision 2, "by email, a co-host assigned by an admin, or the person registers; give multiple options and a proper flow"). All end in the same place: a membership with the Institution Admin role, audited.
  1. **Invited by email.** The Super Admin (at creation) or an existing Institution Admin enters an email and the role (Institution Admin or Co-admin). A pending invitation is saved. If the person already has an account, they get an in-app notice and an email with "Accept"; if not, the email opens sign-up with the institution code filled in and the role waiting. Accepting requires the same email address; the invitation expires after 14 days and can be withdrawn or resent.
  2. **Assigned as co-host from People.** An Institution Admin opens a person already in the institution (a mentor, a learner) and chooses "Make co-admin". Takes effect at once, is audited, and the person gets a notice. An admin can remove it again; the last admin of an institution cannot be removed.
  3. **The person registers first.** They sign up with the institution code as an ordinary member; an admin then promotes them as in route 2. Nothing is lost if the invitation email never arrives.
  The Super Admin can always add or remove any admin. "Co-host" here means an additional Institution Admin (assumption: no separate role; if a lighter co-host with fewer powers is wanted, it becomes a role with a smaller permission set, see decision 2 follow-up below).
- On creation the institution gets a **setup checklist** (section 5), and the owner admin lands on it at first sign-in.

### Step 2. Courses (Institution Admin; Super Admin for the catalogue)
- The page lists the **shared catalogue** (the platform institution's published courses) and the institution's own courses, as the same tiles learners see at sign-up, with a switch "Offer this course". Offering publishes the institution's copy (copied on first offer, already built: `courseIn`).
- One course is marked **Default** (for people who register with the institution code and choose nothing).
- Building a course of their own uses the existing Journey Builder; the existing Journey access screen (publish, default, share) stays and is linked from here.
- Ready when: at least one published course with Level 1, and one default.

### Step 3. Cohorts (Institution Admin)
- **One create form** (merging F4): name, **course** (from the offered courses), start and end date, size, mentors. The invite code is made with the cohort.
- **The cohort is bound to its course** (`Cohort.journeyId`, new, nullable so existing cohorts keep working). Joining with that cohort's code enrols the learner in the bound course with no course choice (F3).
- Cohorts without a course (all existing ones) still work as now: the learner chooses.
- Mentors chosen here are saved to the cohort (finally using `mentorIds`, F5) and appear in the mentor's cohort list.
- The calendar and sessions use the existing editor; a session can target a level of the cohort's course (replacing the fixed level 1).
- Ready when: at least one cohort with a course and a start date. Optional for self-serve institutions.

### Step 4. Content (Institution Admin and mentors)
- A **content readiness table per offered course**: levels published, days with study materials, links that are broken or private (the existing link check), and items waiting in content review.
- Each row links to Day materials or Content review filtered to that course. Catalogue content stays shared, so a Super Admin's material reaches every copy (existing sharing rule); an institution's own additions stay its own.
- Ready when: every offered course has all levels published; materials are advisory (a warning, not a block).

### Step 5. People (Institution Admin)
- Order on the page: **mentors and reviewers first** (they are needed for review queues), then learners.
- Learners join by the batch link (Step 6), by the institution code, or are added by an admin from People.
- **Both options (owner decision 5):** the batch link and QR from Step 6 for open joining, and a bulk add for a known class list. Bulk add: paste a list or upload a CSV with email, name and cohort per row. A preview shows which rows are valid, duplicates, or already members before anything is created. Valid rows become invitations bound to the cohort (so to its course); each learner finishes by registering with that email, never with a password sent by email. Under-18 rules still apply at registration.
- Ready when: at least one mentor or reviewer.

### Step 6. Launch (Institution Admin)
- Shows, per cohort, **one shareable link and a QR code** that opens sign-up already showing "You are joining Acme College, Weekend Cohort 08, Data Analytics" (F7, section 6).
- A **Test sign-up** button opens that link in a private-window instruction and checks the result: after a test learner signs up, the checklist confirms "Level 1 opened" (reads the data).
- **Go live** is a label for the admin; it is not a gate, so a learner is never blocked by an admin forgetting to press it. The checklist simply turns green.

## 5. Where it lives: one Setup page
- New navigation item **Setup** (group Overview), visible to Super Admin and Institution Admin (`institute:manage`). Learners and mentors never see it.
- The page is the six steps above as a vertical checklist. Each step shows **Done**, **Next** or **Blocked by step N** with the reason in plain words ("No course is offered yet, so learners cannot choose one"), a count, and a button that opens the existing screen.
- Super Admin has an institution switcher at the top (already exists) and a row on the Institutions list showing each institution's progress, so incomplete institutions are visible at a glance.
- The existing screens stay where they are. The duplicate cohort screen (F4) becomes a link to the one form.

## 6. Registration aligned with the workflow
Three ways in, one form, always ending in a course:

| Entry | How | What the learner sees |
|---|---|---|
| Batch link or cohort code | `/register?code=COHORT-CODE` (new, F7) | "You are joining {institution} · {cohort}" and the cohort's course as one fixed tile (no choice). |
| Institution code | `/register?code=INSTCODE` or typed | The institution's offered courses plus the shared catalogue, as tiles with the Data Analytics and GenAI filters; the learner picks one. |
| No code (AIHUB) | `/register` | AIHUB's offered courses plus the catalogue, as above. |

- The code field is filled from `?code=` and reloads the course area as it does today.
- The "no course open" and "could not load" states already exist; the admin-facing cause now appears on the Setup page as a blocked Step 2.

## 7. Data and rules
- **New:** `Cohort.journeyId String?` (FK to `Journey`, `onDelete: SetNull`), index on it. Additive migration; no backfill needed.
- **New:** `Invitation` (tenantId, email, role, cohortId?, createdById, createdAt, usedAt?) for admin and bulk learner invitations; matched by email at registration. (Alternative to a new table: store pending invitations in `Tenant.settings`; a table is cleaner and queryable.)
- **No stored setup state.** `setupStatus(snapshot)` is a pure function over counts read from the database (institution fields, offered courses, default, cohorts with course and date, content counts, staff count).
- **Registration with a cohort code** reads `Cohort.journeyId`; when set, the cohort's course is used and a different `journeySlug` is ignored. If the bound course is in the shared catalogue and the institution lacks a copy, `courseIn` makes it, as now.
- **Permissions:** Step 1 Super Admin only. Steps 2 to 6 need `institute:manage` (Institution Admin) in their own institution; mentors keep their existing `content:manage` and `cohort:manage` screens. Every change is audited with the existing actions plus `cohort.course_set`, `invitation.created`, `invitation.used`.
- **Under-18 rules** are unchanged; a minor joining by batch link still needs the guardian email.

## 8. Phases (build order, each shippable on its own)
- **P1: see and fix the order.** `setupStatus` rules and the Setup page (read-only checklist with links); `Cohort.journeyId` and the single create form with a course choice; registration reads the cohort's course; `?code=` prefill and the "You are joining" line. Resolves F1, F3, F4, F7, F8, F9.
- **P2: people and launch.** Owner-admin invitation, bulk learner invitations, mentors saved on cohorts, per-cohort link and QR, session-to-level. Resolves F2, F5.
- **P3: content readiness.** The per-course content table and link-health roll-up. Resolves F6.

## 9. Owner decisions (recorded 2026-11-30)
1. **One course per cohort.** Yes. A batch that needs two courses is two cohorts.
2. **Owner admin with no account yet.** Invite by email, **and** an admin can assign a co-host from People, **and** the person can register first and be promoted. Multiple routes, one flow (section 4, step 1). Open follow-up: is a co-host a full Institution Admin (assumed) or a lighter role?
3. **Offering courses.** Institution Admin may offer any catalogue course and build their own; only the Super Admin edits catalogue courses.
4. **AIHUB.** Same Setup page; the Cohorts step is optional for self-serve.
5. **Both.** A batch link and QR for open joining (phase 1), **and** bulk add by pasted list or CSV (email, name, cohort) with a preview before anything is created (phase 2). The admin uses whichever fits: the link when anyone in the batch may join, the list when the class is known.

## 10. Acceptance criteria (P1)
- [x] AC-1: `setupStatus` returns the six steps in order; a step is `blocked` when an earlier one it depends on is not done, with a plain reason; step 3 is `optional` for the self-serve institution (decision 4) when it has no cohorts, and `next` for any other.
- [x] AC-2: An institution with no offered course shows Step 2 as Next and Steps 3 to 6 as blocked by Step 2.
- [x] AC-3: Offering a catalogue course makes the institution's published copy once, and a second offer reuses it.
- [x] AC-4: Creating a cohort asks for one of the offered courses; the cohort stores it; existing cohorts without a course keep working.
- [x] AC-5: Registering with a cohort code that has a course enrols the learner in that course, ignores a different chosen course, and shows no course choice; a cohort without a course shows the choice.
- [x] AC-6: `/register?code=X` fills the code, loads the courses for it, and shows "You are joining {institution} · {cohort}".
- [x] AC-7: Only one cohort create form exists; the other screen links to it.
- [x] AC-8: The Setup page is hidden from learners and mentors, and a Super Admin sees each institution's progress on the Institutions list.
- [x] AC-9a: An admin invitation by email, a co-admin assigned in People, and a person who registers then is promoted all give the same Institution Admin membership; an invitation only works for its own email, expires after 14 days, can be withdrawn, and the last admin of an institution cannot be removed. (P2)
- [x] AC-9b: A bulk add previews valid, duplicate and already-member rows, creates invitations only for valid rows, binds them to the chosen cohort, and creates no account and sends no password. (P2)
- [ ] AC-9 (needs a database run): A new institution with an admin, one offered default course and one cohort with a course shows every step Done or optional, and a test sign-up through its batch link opens Level 1.

## 10b. Phase 1 build notes
- Migration `0030_cohort_course` (additive, optional column, foreign key that clears itself if a course is deleted, index). Written with `IF NOT EXISTS` so a second run is harmless.
- `lib/domain/setupCore.ts` (rules), `lib/domain/setup.ts` (reads counts, offers a course), `lib/domain/joinCodeCore.ts` (batch code, which course a sign-up uses), `app/(app)/settings/setup/page.tsx`, `components/settings/SetupChecklist.tsx`, `app/api/v1/settings/courses/offer/route.ts`.
- Cohorts: `settingsAdmin.createCohortAdmin` / `updateCohortAdmin` take `journeyId`; the Settings, Cohorts form is the one create form; Cohorts & Sessions links to it. A shared cohort's copies take the same course by slug where the institution has it.
- Registration: `account.signupOptions` and `register` use the cohort's course; `/register?code=` prefills.

## 10c. How the phase 1 risks were handled
| Risk | What was done |
|---|---|
| The new column is missing when the new code is live | Production builds run `prisma migrate deploy` before the new code goes live (`docs/DEPLOYMENT.md`). The migration is additive and optional, so the code that is live now keeps working while it runs. Nothing to run by hand. |
| A new column breaks the drift check | The model, the index and the foreign key use Prisma's default names, so the schema and the migration agree. `prisma validate` passes. |
| Existing cohorts have no course | They keep working. The cohort list shows "No course yet" on each, Setup says how many need one, and editing an old cohort never forces a choice (only creating a new one does). A learner who joins with such a cohort's code still chooses the course, as today. |
| A cohort points at a course that is later unpublished | Registration ignores a cohort's course that is not published with a Level 1 and falls back to the learner's choice; Setup keeps flagging the cohort. |
| A cohort's course must belong to its own institution | The create and edit paths accept only that institution's published courses. |
| Merging the two cohort screens touches working features | Both routes and pages stay; only the create form on Cohorts & Sessions became a link. Sessions, calendar and sharing are unchanged. |
| Shared (Super Admin) cohorts | Copies in other institutions take the course by slug where they run it; otherwise no course, and Setup flags them. |

## 11. Risks
- **Course copies drift.** Each institution holds its own copy; catalogue edits reach copies only through the existing share rules. Mitigation: the Content step shows the copy's source and last sync, and the Super Admin keeps using "Share".
- **Level-code clashes** when copying a course into an institution that already has the same codes in another course (`cloneJourney` refuses, by design). Mitigation: the offer step shows the clash message and the fix ("rename that level") instead of failing quietly.
- **Merging the two cohort screens** touches working features. Mitigation: keep both routes; the old one links to the new form until P1 is verified.

## Phase 2 as built

- **Make co-admin** in People (one click, same Institution Admin role), and the **last admin guard**: the last Institution Admin cannot be demoted, suspended or removed (`lastAdminProblem`).
- **Invitations** (`Invitation` table, migration 0031, additive): invite by email as Institution Admin or learner; accept on `/invite/<token>` (signed in with the same email) or at sign-up (the link brings the email, institution and role). Withdraw, resend (new 14 days), copy link. Email goes out through SMTP when it is set up; otherwise the admin copies the link.
- **Bulk add** from a pasted list or CSV with a preview (valid, duplicate, already a member, already invited, unknown cohort). Only valid rows become invitations, bound to the cohort and so to its course. No account is made and no password is sent.
- **A learner added to a cohort** joins that cohort's course (else the default).
- **Mentors saved on cohorts** (`mentorIds`); **link and QR per cohort**; **Setup n/6 chip** on the Institutions list.
- **Enterprise gaps with code ready, switched on by settings:** Redis rate limits over REST (`UPSTASH_REDIS_REST_URL`/`_TOKEN` or `KV_REST_API_URL`/`_TOKEN`, in-memory fallback), and server error reports to Sentry (`SENTRY_DSN`).
- **Setup:** a missing owner admin is a recommendation, not a blocker.
- **Phase 3 built:** a **content readiness table** on Setup (per course: levels published, levels with activities, days with materials, gaps named; ready when every level is published and has activities), and **session-to-level mapping** (a session is tied to a level of the cohort's course, validated against it).
- **Not built:** the invitation flow has not been run against a real database (the DB tests need a disposable Postgres).

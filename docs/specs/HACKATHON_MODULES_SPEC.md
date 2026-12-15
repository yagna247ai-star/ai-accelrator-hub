# Hackathon Season Modules — Specification

| | |
|---|---|
| Version | 1.0, 2026-12-09 |
| Trigger | Bring Freedom With AI hackathon modules into AI Accelerator Hub and make the learner experience more powerful. |
| Size | L — new cohort program involving learner submissions, personal data, AI review and scoring. |
| Builds on | `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md`, `docs/COHORT_WEEK_SPEC.md`, `docs/THIS_WEEK_SPEC.md`, `docs/AGENT_LAB_PROOF_SCORING_SPEC.md`, `docs/AUTO_REVIEW_ONLY_SPEC.md`, `docs/RANKS_UNIFIED_SPEC.md`, `docs/SHOWCASE_GITHUB_SPEC.md`, `docs/AGENT_P0_BUILD_PLAN.md`, and `research/freedomwithai_hackathon_s11.md`. |
| Code | Reuse `packages/db/prisma/schema.prisma`, `apps/web/lib/domain/hackathon.ts`, `apps/web/lib/domain/autoReview.ts`, `apps/web/lib/domain/cohortCalendar.ts`, `apps/web/lib/domain/weekPlan.ts`, `apps/web/lib/domain/ranks.ts`, and existing learner/admin hackathon and cohort screens. Proposed additions are listed in §4. |
| Decisions | 2026-12-11 (user): Week 0 is an extra unranked week **before** six build weeks (seven weeks in all). Default weekly due time is the **next Sunday 6:59 pm IST**, just before the next unlock. Default Demo Day is the **Sunday after week 6 opens, 7:30 pm IST** (start + 7 × weeks); admins may override every default per season. Schema (Phase 1 task 1): season settings live in a new tenant-scoped `hackathon_seasons` table (one row per `Hackathon`, zod-validated JSON config), so the `hackathons` table and weekend hackathons are untouched; migration `0034_hackathon_season` is written, not applied (0033 is reserved by the InterviewIQ branch). Tenant isolation relies on the Prisma `tenantId` path, not RLS. |
| Tests | Extend `apps/web/test/auto-review-only.test.ts`, `apps/web/test/cohort-week.test.ts`, `apps/web/test/ranks.test.ts`, and hackathon domain tests; add focused season schedule, task submission, scoring and Builder tests. |

---

## 1. Problem

The Hub has detailed learning journeys, cohort scheduling, proof review, XP/ranks, a showcase and a basic hackathon feature, but learners do not get them as one short, outcome-led season. A learner needs a clear first win, one build task per week, visible support sessions, timely feedback, progress points and a final demo. Rebuilding these as a separate learning, review or leaderboard system would fragment the Hub.

## 2. Solution

Add an optional, cohort-scoped **Hackathon Season** that composes existing Hub modules. The default template is six weekly levels, matching the verified Freedom With AI Batch 11 cadence; week 0 is a guided first-win and readiness step before the six scored/build weeks. An admin may create a shorter season from the same weekly template. The first release is fully usable with deterministic checks and the existing review flow; AI-generated review feedback is a later phase behind the AI governance and provider gates.

### Verified reference facts

The Freedom With AI portal research was read on 2026-12-09. Batch 11 has six levels, Sunday unlocks at 7:00 pm IST and live classes at 7:30 pm IST; Level 1 covered niche and three project ideas, a promise, asking AI well, and setting up a laptop agent. Its points are +100 for live attendance, +60 for a proof pass, up to +90 quality points (proof score out of 10 × 90), +100 for completing all activity steps, and a streak multiplier starting at ×1.0 that grows by ×0.1 per consecutive live day. Batch 10's verified project scoring was 60 marks hidden-data tests, 30 bonus marks, 10 mobile/light-dark usability marks, three attempts with best score kept, and earlier submission as tie-break. Those project-specific marks are a reference template, not an automatic Hub scoring rule.

| User need | Hub module to reuse |
|---|---|
| Week 0 first win and weekly build task | `Journey`, `Level`, `Activity`, `ActivityProgress`, `Progress`, `Submission` |
| Weekly live class, Thursday help and recordings | `Cohort.schedule`, cohort calendar, attendance, `This week` |
| Submission checks and actionable feedback | `Submission`, `Review`, existing deterministic/automated review, appeal flow |
| Points and leaderboard | `XpLedger`, `pointsRule.ts`, `/ranks` (per course and institution) |
| Hackathon Builder, teams and Demo Day | Existing `Hackathon`, `Team`, `HackathonEntry`, `PeerReview`, `resultJson`, showcase and project links |

### Initial product defaults

- Default season: six weekly levels, Sunday releases at 7:00 pm IST and live session at 7:30 pm IST, derived from the verified Batch 11 schedule. Exact end time/duration is configured by the cohort admin.
- Week 0 is an unranked first-win/readiness flow. It helps the learner choose a niche, write a promise, practise a useful AI request, set up an agent, and submit a small proof. The specific proof and its reward are Hub design choices, not portal facts.
- Thursday help sessions are optional, cohort-configured events; the Hub does not assume a time or skip dates automatically.
- Weekly task points are recorded through existing level XP and the existing `/ranks` rules. No new competing leaderboard or streak system is introduced.
- The Demo Day final artifact uses the existing Hackathon entry and showcase flow. A configurable rubric may use the verified 60/30/10 project-score pattern when appropriate.

## 3. Behaviour

1. An admin can create a season for one cohort from a six-week template or choose a shorter length, set a start date, select an existing journey, and preview the resulting weeks and event dates before publishing.
2. Publishing creates/links each weekly build task to one Hub level/activity. A learner sees one task per season week with its brief, required evidence, due date, expected effort and submission status. The task does not replace or unlock the learner's normal Accelerator activities.
3. Before Week 1, the learner sees Week 0: a short niche-and-agent first win, including a clear checklist, setup guidance, a submit-proof action and a completion state. Week 0 is not included in the `/ranks` score unless a later owner decision explicitly changes this.
4. Weekly tasks unlock at their configured release time. Dates are computed in the cohort's timezone/calendar and shown in IST. A schedule change updates learner views and is recorded for staff review.
5. Each week may include a Sunday live class, a Thursday help session, and a recording link. Events appear on the cohort calendar and `This week`; joining follows existing session rules. Attendance uses the existing cohort attendance model. Help sessions are optional and do not block task submission.
6. A learner submits the weekly artifact using the existing Submission flow (link, repo, file, video or document as supported) and receives a receipt and review state. The initial release uses existing deterministic checks and review feedback. AI review feedback is enabled only after the AI prerequisites in the plan are satisfied.
7. Reviews return a verdict, rubric breakdown where available, and concrete next steps. A learner may resubmit when the result is `needs_changes` or use the existing appeal flow. Feedback never exposes answer keys, another learner's submission, or another institution's data.
8. AI is an assistant to the existing governed review process: it cannot invent a pass, change points, publish results or bypass policy. For AI-enabled reviews, the Hub redacts learner text, records `isAiReview`, and uses the existing approved review/appeal rules. If AI is unavailable or denied by policy, the review falls back to the deterministic path or existing human escalation; the submission remains saved.
9. XP is awarded through the existing ledger and idempotency rules. The learner's rank uses the existing course-and-institution `/ranks` calculation; season points do not create a cross-course or cross-institution ranking. Hidden/private and under-18 learners retain current anonymous display rules.
10. Demo Day presents each team's final project, repository/deployed link, short demo and reflection through the existing Hackathon entry/showcase flow. Judges use a published rubric before scoring. Results can be published after judging; placements and XP reuse existing hackathon decision rules.
11. The Builder supports template-based setup first. Brief/PDF import, AI-generated task creation, SQL execution inside the Hub, sponsor or prize operations, and new certificates are not required for the first release.
12. Admin views show draft/published/active/completed state, cohort, season weeks, event schedule, submission progress and Demo Day status. A draft is learner-invisible until published.
13. Season, event, submission, review and score queries are tenant- and cohort-scoped. Only authorized staff can edit or judge. Any new learner-facing feature follows existing module switches and child-safety rules.

## 4. Data and API

Use existing Prisma models wherever possible:

- `Cohort` and its `schedule` plus `SessionAttendance` provide cohort timing, event links and attendance.
- `Journey`, `Level`, `Activity`, `Enrollment`, `Progress` and `ActivityProgress` represent the season and the weekly build tasks.
- `Submission` and `Review` hold artifacts, state, feedback, rubric scores, AI-review marker and appeals. Add a nullable `activityId` or equivalent stable task key to `Submission` only if implementation confirms `progressId` alone cannot distinguish the weekly task from other proof submissions within that level.
- `XpLedger` and existing award functions hold points; existing `/ranks` remains the sole ranking API/page.
- Existing `Hackathon`, `Team`, `HackathonEntry`, `PeerReview` and `resultJson` provide team formation, final entry, peer feedback and final placements.
- Existing `Project` / `ProjectRepo` and showcase pages provide public portfolio display when the learner chooses to publish.

Proposed additive changes, subject to implementation verification:

- Extend `Hackathon` with season configuration (template/version, length, start date, publish/archive timestamps, weekly schedule and Demo Day settings) or add a small season configuration model related to `Hackathon` if a single JSON field would make validation unsafe. A season is optional; existing weekend hackathons remain valid.
- Add a stable week/task mapping to the existing `Level`/`Activity` model or a `HackathonWeek` model keyed by `hackathonId` and week number, referencing the corresponding level/activity and release/due times. Do not create a second submission or XP ledger.
- Add no new review or ranking API. Reuse current submission/review, auto-review, appeal, point-award and rank routes. New season endpoints, if needed, must use existing `route()` rate limits, permission checks, OpenAPI generation and signed-out smoke checks.
- Session event details should extend the existing cohort schedule representation only if that format cannot express Thursday help and recordings. Keep current calendar and `This week` behavior for non-season cohorts.
- Any migration is additive and separately reviewed; this spec does not authorize applying it.

## 5. UI

- **Admin Builder:** choose template, cohort, journey, six-week or shorter length, start date, weekly task links, Sunday live-session and optional Thursday help details, recording links and Demo Day settings; preview learner view; save draft; publish after required fields validate.
- **Learner season page:** Week 0 first-win checklist, week rail, current build task, expected evidence, release/deadline, submission status, review feedback, next action and scheduled sessions/recordings.
- **This week:** show the live class, Thursday help session, recording, build-task due date and Demo Day event alongside existing course activities; label each event clearly.
- **Review:** reuse existing submission detail and review feedback presentation. Show AI or deterministic review source where applicable and preserve existing appeal actions.
- **Progress and ranks:** show season completion and task points; link to `/ranks` with the relevant course. Do not create a second leaderboard.
- **Demo Day:** reuse existing hackathon entry, peer-review/judging and showcase displays, with a published rubric and event schedule.

## 6. Acceptance criteria

- [x] AC-1: Given an admin creates a six-week season, when they preview it, then six weekly build tasks and the week-0 first-win flow are visible with dates calculated from the cohort calendar.
- [x] AC-2: Given the verified default schedule, when the cohort season is published, then weekly unlock is displayed as Sunday 7:00 pm IST and the live class as Sunday 7:30 pm IST; changing a cohort's configured schedule changes displayed event dates without changing course activity unlock rules.
- [x] AC-3: Given a Thursday help session is configured, when a learner opens `This week`, then the session time, location/link, optional status and recording link (when present) appear on the correct date.
- [x] AC-4: Given an enrolled learner opens the season, when Week 0 is incomplete, then the checklist, guidance, first-win task and status are available and Week 0 contributes no rank points.
- [ ] AC-5: Given an enrolled learner submits a weekly task, when the submission is saved, then it appears in the existing submission/review flow with the correct cohort, level/task and review state.
- [ ] AC-6: Given deterministic review is active, when a submission fails a published check, then the learner sees the failed check and an actionable fix; a permitted resubmission updates the same task's review history without duplicate XP.
- [ ] AC-7: Given AI review prerequisites are unmet, a provider is disabled, or policy denies the call, when the learner submits, then no learner text is sent to an LLM, the submission is retained, and the deterministic or human-fallback path is shown.
- [ ] AC-8: Given AI review is enabled and allowed, when an eligible submission is reviewed, then redaction and gateway/policy checks run, the review is marked as AI-generated, feedback is stored in the existing review record, and appeal remains available.
- [ ] AC-9: Given a review earns task XP, when the award is retried, then the existing idempotency rule prevents a duplicate ledger award and `/ranks` shows the same course-scoped points used elsewhere.
- [ ] AC-10: Given an admin creates a draft season, when an unrelated cohort or institution learner requests it, then the season content is not returned; after publish, only eligible cohort members can see it.
- [ ] AC-11: Given Demo Day is published, when a learner or judge opens the final event, then the final entry, demo links and published rubric are shown through the existing Hackathon/showcase flow; only authorized judges can record placements.
- [ ] AC-12: Given a private or under-18 learner appears in ranks or public Demo Day materials, when those views render, then existing anonymity, consent and child-safety rules apply.
- [x] AC-13: Given no optional short format is selected, when a new season is created, then the six-week format is used; given a shorter format, when configured, then the Builder requires one task for every included week and the schedule contains no orphan week.
- [x] AC-14: Given a season with no overrides, when its schedule is computed, then Week 0 opens one week before Week 1, each week N task is due the next Sunday at 6:59 pm IST, and Demo Day is the Sunday after the last week opens at 7:30 pm IST; a per-task due date/time or a Demo Day date set by the admin replaces the default.
- [x] AC-15: Given migration `0034_hackathon_season`, when it is reviewed, then it only creates the tenant-scoped `hackathon_seasons` table (one row per hackathon, cascade on hackathon delete) with `IF NOT EXISTS`/duplicate-object guards, alters no existing table, and a hackathon without a season row behaves exactly as today's weekend hackathon.

### Progress (2026-12-11, Phase 1 tasks 1-7)

Built on branch `feature/hackathon-season`:
- Rules: `apps/web/lib/domain/hackathonSeasonCore.ts`. Database layer: `apps/web/lib/domain/hackathonSeason.ts` (save, publish, learner view, This week events).
- API: `GET/PUT /api/v1/hackathons/{id}/season` and `POST /api/v1/hackathons/{id}/season/publish`, both `cohort:manage`, rate-limited, in OpenAPI.
- Screens: Admin → Hackathon builder → "Season →" (`/admin/hackathons/[id]/season`, with preview, save and publish). The learner hackathon page shows a season panel: the Week 0 checklist (ticks are kept in the browser), the week rail, task status, live and help sessions, and Demo Day. `This week` shows the season's classes, help sessions, deadlines and Demo Day for both the cohort-calendar view and the plan view.
- Reuse decision (tasks 6-7): a weekly task is an existing level activity (the proof activity, 5, by default). Submissions, deterministic and automatic review, resubmission, appeals, XP idempotency, `/ranks`, anonymity and Demo Day judging run through their current code, unchanged. No new review, XP or ranking path exists.

AC status:
- Ticked (pure tests pass): AC-1, AC-2, AC-3, AC-4, AC-13, AC-14, AC-15.
- Code and database tests written, **not run** because this machine has no `TEST_DATABASE_URL` (`apps/web/test/hackathon-season-db.test.ts`): AC-5 and AC-6 (task status read from Progress, ActivityProgress and Submission), AC-10 (draft hidden; other cohorts and institutions see nothing). Tick them after `npm test` passes on a disposable Postgres.
- Satisfied by reusing unchanged modules (their existing suites cover them; nothing new to test): AC-9 (XP idempotency, `/ranks`), AC-11 (Demo Day uses the hackathon's existing entry, peer review and judging), AC-12 (existing anonymity and child-safety rules).
- Phase 2, not built: AC-7 and AC-8 (AI review). Note: the existing proof flow already calls `judgeAnswers` for reflection quality; the season adds no new model call.
- Known limits: Week 0 checklist ticks live in the learner's browser (no new table); the Demo Day date is shown on the season and `This week`, but the hackathon status (open → submit → review → closed) is still advanced by staff, as today.

## 7. Out of scope

- Replacing the Hub's 15-level journeys, cohort calendar, submission/review system, XP ledger, ranks or showcase.
- Treating the Freedom With AI portal's closed Batch 10 project deadline, prizes or projects as Hub commitments.
- Automatic AI generation of curricula, grading criteria or hidden answer keys.
- Running arbitrary SQL or learner code on Hub servers; in-hub SQL execution remains a separate, later decision.
- Payments, prize funding, sponsor/recruiter workflow, WhatsApp reminders, and new certificate generation.
- Publishing, migrating production data, deploying, or pushing to `main` as part of this specification.

## 8. Open questions

### Portal facts still unverified (from `research/freedomwithai_hackathon_s11.md`, updated 2026-12-09)

- What are the exact Batch 11 Level 2–6 prompts, and will Level 5 reuse Hisaab/FrontDesk AI or introduce new projects? — Keep the Hub template editable and do not hard-code future prompts — Product owner decides whether to refresh the template at each weekly unlock.
- What are the exact weekly submission deadlines for Batch 11 Levels 2–6, and do the 24 Dec / 31 Dec Thursday help sessions move? — Make Hub dates configurable; do not infer a portal deadline — Product owner decides any event-specific schedule.
- What are the contents of the four project JSON downloads and five course PDFs/resources? — Do not copy or rely on their contents until inspected — Product owner decides whether any are needed as seed material.

### Hub product decisions

- Should the initial Hub season target SLN, a broader learner cohort, or both? — Recommend piloting with one cohort and a six-week template — Vishal decides.
- Should the initial season be six weeks with Week 0 beforehand, or should Week 0 count as one of six total weeks? — Recommend Week 0 as an unranked onboarding step before six weekly build tasks — Vishal decides.
- What is the short-season length and what are its reduced deliverables? — Recommend admin-selectable 2–4 week formats only after the six-week template is proven — Vishal decides.
- Which task artifacts and proof types are required per week, and what are the deterministic pass checks? — Recommend one visible deliverable and a small published rubric per week — Vishal and the pilot mentor decide.
- Should the Batch 10 60/30/10 scoring pattern, three-attempt best-score rule and earlier-submission tie-break be used for Hub Demo Day? — Recommend use only as an editable template, not a platform-wide default — Vishal decides.
- Which AI provider, learner-data mode, and funding/key setup may be used for AI feedback after P0 T2–T4? — Keep learner LLM calls disabled until a provider decision and policy approval are recorded — Vishal decides.
- Who owns the weekly live classes and Thursday help sessions, their exact time/duration, recordings and holiday changes? — Recommend setting these per cohort in IST and keeping help optional — Cohort owner decides.

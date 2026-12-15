# Hackathon Season Modules — Plan

| | |
|---|---|
| Spec | `docs/specs/HACKATHON_MODULES_SPEC.md` |
| Size | L total — multi-phase learner feature, personal data and AI review. |
| Owner | Builder for implementation; Architect for spec/decision records; Reviewer for verification; Vishal for product and provider decisions. |

## Phases

### Phase 1 — Six-week season MVP (L; shippable on its own)

Delivers a complete season that can run without AI grading. It uses a six-week template plus an unranked Week 0, existing cohort events and attendance, existing task submissions/reviews, existing XP/ranks, and the current Hackathon flow for Demo Day. Admins can configure the cohort, start date, task links, weekly live session, optional Thursday help and Demo Day, then preview and publish. A short season can be selected later; the first release ships the six-week format only.

| # | Task | Files | Done when | Tests / checks | Owner |
|---|---|---|---|---|---|
| 1 | Confirm the season configuration and migration design against the current schema; decide whether to add `HackathonWeek` or use existing level/activity fields. | `packages/db/prisma/schema.prisma`; new additive migration only if required | Proposed fields preserve existing weekend hackathons and do not duplicate Submission, Review, XP or Rank data; migration SQL is reviewed but not applied. | Schema/migration contract test; Reviewer checks tenant scope and rollback plan. | Builder; Reviewer |
| 2 | Create the six-week season template and Week 0 first-win checklist. | New `apps/web/lib/domain/hackathonSeasonCore.ts`; new `apps/web/lib/hackathon/templates/*`; existing journey/activity mapping | Template validates exactly six weekly tasks, week-0 checklist, published task evidence and schedule configuration; no future Batch 11 prompts are hard-coded. | Pure template validation and schedule tests, including Sunday unlock at 7:00 pm IST and live class at 7:30 pm IST. | Builder |
| 3 | Extend the Hackathon Builder with template selection, cohort/journey, start date, weekly task links, events and learner preview. | `apps/web/components/admin/HackathonBuilder.tsx`; existing `apps/web/lib/domain/hackathon.ts`; admin hackathon page/routes (confirm paths before edit) | Admin can save a draft, preview dates/tasks and publish; draft is not visible to learners; existing weekend Builder path still works. | Builder component/API tests and `apps/web/e2e` season Builder test. | Builder |
| 4 | Add learner season page and week-0 first-win flow. | New season route/page under `apps/web/app/(app)/hackathons/`; existing `ThisWeek.tsx` and `weekPlan.ts` | Eligible learners see Week 0, weekly task, release/deadline, submission state and next action; no other cohort can access the season. | Unit tests for access/date selection; browser test for learner flow and cross-cohort 404. | Builder |
| 5 | Surface Sunday live sessions, Thursday help and recordings on `This week`; reuse attendance. | Existing `apps/web/lib/domain/cohortCalendar.ts`, `apps/web/lib/domain/weekPlan.ts`, `apps/web/components/learn/CohortWeek.tsx`, `apps/web/components/learn/ThisWeek.tsx` | Events appear on correct dates in IST; Thursday help remains optional; recording appears only when configured; attendance is recorded by existing flow. | Extend `apps/web/test/cohort-week.test.ts` and `apps/web/test/this-week.test.ts`; browser check with holiday and no-recording cases. | Builder |
| 6 | Wire weekly task submissions to current review and appeal flow; use deterministic checks/manual fallback for launch. | `apps/web/lib/domain/journey.ts`, `apps/web/lib/domain/autoReview.ts`, `packages/db/prisma/schema.prisma` only if task key required | Weekly tasks create ordinary Submission/Review records with task identity, actionable feedback and retry history; no LLM call is needed. | Extend `apps/web/test/auto-review-only.test.ts`; add task submit/retry/appeal tests; verify no duplicate award. | Builder |
| 7 | Reuse existing XP/ranks and Hackathon Demo Day entry/judging/showcase; do not add a second board. | `apps/web/lib/domain/xp.ts`, `apps/web/lib/domain/ranks.ts`, `apps/web/lib/domain/hackathon.ts`, existing showcase screens | Approved weekly task XP appears on the existing course-scoped `/ranks`; Demo Day has final entry, rubric, judge placement and existing award rules. | Extend rank and hackathon domain tests; verify idempotency, tenant isolation and minor anonymity. | Builder |
| 8 | Reviewer verification and release candidate. | Phase 1 files; spec acceptance criteria | Every Phase 1 criterion has a passing test or a recorded limitation; no migration is applied, no deploy is made, and no push to `main` occurs in this plan's work. | Run the project-required checks in the implementation handoff; Reviewer reports each AC ✅ / ❌ / ⚠️. | Reviewer |

**Phase 1 dependencies:** none on P0 T2–T4 or a provider choice because AI review is off. Requires cohort/journey/weekly task mapping and existing review/rank/hackathon modules to be verified in code during implementation.

**Phase 1 risks:** cohort schedule JSON may not express one-off Thursday support/recordings cleanly; existing Submission attaches to Progress rather than Activity; existing Hackathon status is manually advanced. Mitigate by choosing the smallest additive, tenant-scoped extension and preserving legacy behavior.

### Phase 2 — Governed AI feedback (M)

Adds AI-generated feedback to eligible weekly submissions after AI gateway readiness and the provider decision. Keep this phase disabled until the required policy, redaction, gateway, provider and learner-data approvals are in place.

| # | Task | Files | Done when | Tests / checks | Owner |
|---|---|---|---|---|---|
| 1 | Verify P0 T2 redaction, T3 in-app gateway, T4 vendor decoupling and the approved coach provider decision. | `docs/AGENT_P0_BUILD_PLAN.md`; `apps/web/lib/ai/coach.ts`; gateway files specified by P0 | T2–T4 are complete and verified; approved provider and learner-data policy are recorded; learner LLM remains off unless the separate enablement gate is satisfied. | Reviewer checks P0 evidence, redaction tests, policy-deny tests and provider configuration without exposing secrets. | Builder; Reviewer; Vishal for provider decision |
| 2 | Add weekly-submission review prompt/rubric through the governed gateway, using redacted task evidence and a no-answer-key context. | Existing auto-review files; P0 gateway/policy packages; new season review module if needed | Eligible reviews return feedback and rubric-scored recommendation; no answer key or unrelated learner data enters the prompt; `Review.isAiReview` is true. | Unit tests for data minimization, prompt injection, policy deny, malformed output, timeout and no-provider fallback. | Builder |
| 3 | Preserve appeal and deterministic/manual fallback; gate AI review per tenant/cohort. | Existing `autoReview.ts`, review appeals, admin settings/Customize | Policy denial, provider outage or malformed output saves the submission and invokes the approved fallback; AI does not bypass appeal or alter award/idempotency rules. | Integration tests for enabled/disabled tenant, outage, appeal, retry and idempotency paths. | Builder |
| 4 | Review privacy, child-safety and security behavior before enabling the feature for a cohort. | AI governance policy, review endpoints, audit paths | Reviewer verifies learner data handling, minor rules, tenant boundaries and a documented rollback switch; any eventual rollout requires separate approval. | Reviewer security pass; staging-only evidence after the owner-approved rollout plan. | Reviewer |

**Dependencies:** P0 T2, T3 and T4 complete; policy package T1 available; Vishal's coach/provider choice and approval of learner-data use; AI learner feature explicitly enabled for the target tenant. If any dependency is unmet, ship Phase 1 behavior only.

**Risks:** learner text may contain personal or sensitive information; a vendor/model may not satisfy policy; LLM output may be inconsistent or disclose answers. Mitigate with redaction, deny-by-default policy, answer-key exclusion, strict structured output, fallback, appeal and a cohort gate.

### Phase 3 — Short seasons and reusable Builder (M)

After a complete six-week season has run, add editable compact formats and re-usable templates without changing the learner/review/rank model.

| # | Task | Files | Done when | Tests / checks | Owner |
|---|---|---|---|---|---|
| 1 | Add configurable 2–4 week season templates with explicit task, support and Demo Day requirements per included week. | Season template module and Builder; additive schema only if needed | Each selected short format validates with no orphan task/week; six-week default remains unchanged. | Pure tests for each allowed length, dates and required deliverables. | Builder |
| 2 | Add template save/copy and admin editing of task briefs, rubric, event schedule and preview. | Existing `HackathonBuilder.tsx`, hackathon domain and admin route | Edits to a draft are validated and previewed; published weeks lock scoring/answer criteria, with audited text corrections only. | Builder API and browser tests; audit and lock tests. | Builder |
| 3 | Add import from pasted text/PDF only if the existing PDF extraction path supports it; all imported material stays draft until human review. | Existing browser PDF utilities referenced in `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md`; Builder | Imported content never publishes automatically and is fully editable before publishing. | Import tests for empty, malformed and large input; accessibility/manual preview. | Builder |
| 4 | Reviewer verification for the new optional formats. | Phase 3 files | Existing six-week seasons remain unchanged and all criteria pass. | Reviewer checklist against ACs and regression suite. | Reviewer |

**Dependencies:** Phase 1 shipped and reviewed; review schema and Builder behavior settled. Phase 3 does not require P0 T2–T4 unless AI is added to import (which remains out of scope here).

**Risks:** configurable Builder scope can expand into a generic curriculum authoring system. Keep templates limited to weekly tasks/events, preserve locked published scoring, and defer AI authoring.

## Order and dependencies

1. Complete Phase 1 end to end; it is independently shippable with deterministic checks and current review/rank flows.
2. Phase 2 follows only after P0 T2–T4, the policy foundation and the coach provider/learner-data decision. It is not a prerequisite to running a season.
3. Phase 3 follows the first successful six-week season; no dependency on Phase 2.
4. Reviewer verifies every phase before any production release. Migration apply, deploy and `main` push are separate gated work and are not included here.

## Test plan

- Pure: season templates, week count, cohort-calendar dates, IST conversion, optional short formats, points/idempotency and scoring tie-breaks.
- Domain/database: tenant and cohort access, weekly task mapping, submission/review history, appeals, deterministic/AI fallback, Demo Day entry/judging, XP once only.
- Browser: admin draft/preview/publish; learner Week 0 and weekly tasks; session/recording display; review feedback and retry; ranks link; Demo Day.
- Security: no draft leaks, no cross-tenant/cross-cohort reads, answer-key secrecy, minor/privacy rules, rate limits and policy denial.

## Rollout and rollback

- Phase 1: feature/module switch off by default until Reviewer pass; one pilot cohort in staging first. If schedule, review or scoring regression occurs, turn off the season module and retain existing cohort/hackathon behavior. Any additive migration rollback is documented before it is applied; do not delete learner submissions or XP.
- Phase 2: AI review disabled by default; enable only for the approved tenant/cohort after a staging check. Roll back by disabling the AI review gate; saved submissions/reviews remain readable and the deterministic/human path continues.
- Phase 3: template changes affect new drafts only; published seasons keep their copied configuration. Roll back by disabling new Builder options, leaving existing seasons readable.

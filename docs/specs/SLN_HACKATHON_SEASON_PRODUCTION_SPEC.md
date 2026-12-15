# SLN Hackathon Season — production specification (draft for approval)

| | |
|---|---|
| Status | Spec approved (owner, 2026-12-14). Approval covers the spec only. It does not authorize migration, publishing levels, live release, deployment or push to `main`; those remain separate gated steps (§12). |
| Extends | `docs/specs/HACKATHON_MODULES_SPEC.md` (AC-1 to AC-15, Phase 1 built on `feature/hackathon-season`). |
| Pilot | One cohort: SLN. Adult learners only. |
| Start | Sunday 20 Dec 2026 (Week 0 opens Sunday 13 Dec 2026). |

## 1. Problem

A six-week, project-based season in which each learner picks a niche in Week 0 and then builds three small projects (automation, app, AI agent) over Weeks 1 to 6. The season ends with a Demo Day that shows one or two projects with a running public URL. Points are awarded automatically from submitted proof. There are no staff judges.

## 2. Evidence base (what the current trend says)

- **Automated judging is common, but it needs a human check.** Recent hackathon judging tools score repositories, decks and screenshots with LLMs, and their builders say fair scoring was among the hardest problems ([JudgeLens, Devpost](https://devpost.com/software/judgelens)). Judgeflow also runs eligibility and cheat checks before scoring ([Judgeflow, Devpost](https://devpost.com/software/judgeflow)). A 2025 Cognizant write-up frames the trade-off directly: manual review gives quality but does not scale, and automated tests scale but miss nuance ([Cognizant, multi-agent evaluation](https://www.cognizant.com/us/en/ai-lab/blog/multi-agent-evaluation-system)). **Design response:** deterministic checks decide points; any model-assisted signal is advisory and is shown to a human before it changes a result.
- **Uncertain grades should be deferred to a human.** Rubric-conditioned grading work uses agreement across runs as a confidence signal and sends uncertain cases to a human ([arXiv 2601.08843](https://arxiv.org/html/2601.08843v1)). A 2026 handwritten-maths study adds a final human verification step before any grade is released ([arXiv 2603.13083](https://arxiv.org/html/2603.13083v1)). **Design response:** no grade is released without either a deterministic pass or a human decision, and any AI signal is only ever a recommendation.
- **Fairness must be a separate check.** A multi-agent feedback paper includes explicit fairness checks, which most grading systems omit ([arXiv 2511.11772v2](https://arxiv.org/pdf/2511.11772v2)). **Design response:** before any AI grading is enabled (Phase 2), a labelled evaluation set with subgroup review is required.
- **Vibe-coding education is moving to process-based assessment.** A 2026 scoping review finds that assessment and academic integrity are being redesigned around process rather than the final artifact ([MDPI AI Educ. 2026, 2, 34](https://www.mdpi.com/3042-8130/2/4/34/pdf)). Studies also warn that over-reliance can erode the learner's ability to check AI output ([arXiv 2602.20206](https://arxiv.org/html/2602.20206v1)). **Design response:** the proof of each weekly task asks the learner to explain their checks, not just to paste an output, and the Demo Day project must be reachable and explainable.
- **Gap:** none of the sources gives a validated rubric for judging deployed student projects, and no 2026 market report was found. Treat the points rules in §5 as a proposal to be validated on the pilot, not as an industry standard.

## 3. Scope

**In scope (pilot):** Week 0 niche selection from a fixed list; six weekly tasks mapped to course levels; automatic points from deterministic checks; a public-URL check for the Demo Day project; Demo Day showcase of the top one or two projects; appeal through the existing review flow; audit, rate limits and kill switch.

**Out of scope (this spec):** LLM niche suggestions; LLM grading or feedback; cross-tenant or guest participants; minors; payments or prizes; server-side file uploads; any production migration or deploy without a separate authorization.

## 4. Season flow

| Step | When (IST) | Learner action | System behaviour |
|---|---|---|---|
| Week 0 | Opens Sun 13 Dec 2026, 7:00 pm; unranked | Picks a niche from the fixed list and writes a one-line promise | The niche fixes the three project types. Earns no rank points. |
| Week 1 | Unlocks Sun 20 Dec 2026, 7:00 pm; due Sun 27 Dec 2026, 6:59 pm | Inventories the niche's data (DA01 Fundamentals) and submits proof | Deterministic proof check; points on pass |
| Week 2 | Next Sunday | Automation project: core queries (DA02 SQL) | As above |
| Week 3 | Next Sunday | Clean and analyse data (DA03, DA04 Python) | As above |
| Week 4 | Next Sunday | App project: dashboard (DA05 Power BI) | As above |
| Week 5 | Next Sunday | AI agent project: AI-assisted insight with privacy notes (DA06) | As above |
| Week 6 | Next Sunday | Deploy the three projects to a running public URL (DA09 Capstone) | Public-URL check (§5.3) |
| Demo Day | Sunday after Week 6 opens, 7:30 pm | Projects shown | Top one or two by points, with a passing URL check |

Live classes: Sundays 7:30 pm IST. Thursday help sessions stay optional. Dates come from cohort configuration, not from hard-coded values.

**Unlock rule:** a level opens only after the previous level is completed, as the course already works. A learner who finishes early gets the next week immediately; a learner who is late keeps the next level locked until the previous one is completed. Due dates are reminders; they do not lock the level.

## 5. Scoring

### 5.1 Points (proposed, to validate on the pilot)
- Each weekly task: a fixed base score from the existing activity XP, paid once, on the first deterministic pass. Resubmission updates the same review and does not pay twice (AC-6, AC-9).
- Demo Day ranking: sum of the three project-task scores, then the earliest completion time as the tie-break. No human judge, and no second leaderboard; `/ranks` remains the only ranking surface (AC-9).

### 5.2 Deterministic checks
Each weekly task publishes its checks in advance (for example: a required file or query exists, a query runs and returns rows, a dashboard link resolves). The learner sees the failed check and what to fix (AC-6). Checks are versioned; a change to a check applies only to new submissions.

### 5.3 Public-URL check (Demo Day and Week 6)
- Accept only `https://` URLs. Reject `localhost`, private and link-local addresses, and redirects to them.
- Fetch with a 10-second timeout and no more than 3 redirects; the response must be HTTP 200 without a login wall.
- Vercel deployment protection returns an auth page to outside visitors. A protected URL fails the check with an actionable message, not a silent pass.
- The check runs in an isolated worker with an egress allow-list; it never reads the learner's cookies or secrets.
- Results are stored with the time of the check. A project whose URL fails at Demo Day is not shown, and the learner is told why.

**Limit to state openly:** a URL that loads proves the deployment is live, not that the learner built it. Authorship is a human check: staff can see the submitted repository and the learner's notes before a project is shown publicly. Flag any project that needs this review.

### 5.4 Human deferral
Any submission that fails a check it cannot judge deterministically (for example, a visual dashboard check) goes to a human reviewer, not to an automated score. Reviewers use the existing review queue.

## 6. Appeal and corrections
Learners appeal through the existing review and appeal flow (AC-6). A corrected result creates a new review record; the old one is kept for audit. A points change is written to the existing XP ledger with its own idempotency key, never by editing a past award.

## 7. Week 0 niche selection

- **v1 (this pilot):** the learner picks one niche from a fixed list. Each niche has a fixed set of three project types and a short description. No model call.
- **v2 (later, gated):** LLM suggestions from the learner's answers. Blocked until the provider decision, learner-data approval and P0 tasks T2 to T4 are complete (`docs/plans/HACKATHON_MODULES_PLAN.md`, Phase 2).
- The niche list is reviewed by the course owner before publication.

## 8. Course levels and publication
- Weekly tasks may only attach to levels that are published in the SLN course. DA02 to DA09 are draft today.
- Publishing DA02 to DA09 needs a content sign-off by a Super Admin, recorded in the audit log. No level is published by the season setup itself.

## 9. Security, privacy and safety
- Adult learners only in this pilot. No minors' data and no child-facing flows (`docs/CHILD_SAFETY_POLICY.md`; RT-02).
- Invitations, if used for the pilot, use hashed single-purpose tokens (RT-03). The season itself needs no invitation for enrolled SLN members.
- Authorization: staff actions use `cohort:manage`; learners see only their own cohort's season. Drafts are staff-only (AC-10).
- Demo Day shows display names and project links only. Ranks follow the existing anonymity and consent rules (AC-12).
- All staff actions (save, publish, level publication, score correction) are audited in the same transaction as the change.
- Rate limits on the URL check and on submission endpoints; a kill switch that disables the Demo Day check and the season without deleting learner data.

## 10. Operations and release
- **Environments:** test and staging use a disposable database or a Neon branch, never the production database (RT-08). Preview deploys must not carry the production `DATABASE_URL`.
- **Migration 0034:** written, not applied. Apply only on staging first, then production, each with a separate authorization. Rollback: the table is additive and unused by weekend hackathons, so it can be dropped without touching existing data.
- **Feature flag:** the season is off by default and switched on for the SLN cohort only.
- **Monitoring:** alerts on failed URL checks, submission errors, and points that do not match the ledger.
- **Runbook:** how to pause the season, re-run a URL check, and correct a score.

## 11. Acceptance criteria (new, for the pilot)

- [ ] PA-1: Week 0 niche choice fixes the three project types; no model call is made.
- [ ] PA-2: A level opens only after the previous level is completed; due dates never lock a level.
- [ ] PA-3: A resubmitted task updates the same review and pays no second XP (AC-6, AC-9).
- [ ] PA-4: The public-URL check rejects non-https, localhost, private addresses, redirects to them, login walls and timeouts, and shows the reason.
- [ ] PA-5: Demo Day shows only projects with a passing check in the last 24 hours and ranks them by points, then earliest completion.
- [ ] PA-6: A failed or deferred check goes to a human reviewer; no automated score is released for it.
- [ ] PA-7: Every staff action creates an audit row in the same transaction.
- [ ] PA-8: Drafts and other cohorts see nothing (AC-10); the database tests for AC-5, AC-6 and AC-10 pass on a disposable database.
- [ ] PA-9: Kill switch disables the season and the URL check without deleting data.

## 12. Open decisions (owner)
1. Points values per task and the rank formula (proposal in §5.1).
2. Which niches are on the v1 list, and who signs them off.
3. Sign-off for publishing DA02 to DA09.
4. Whether Demo Day requires a staff authorship check on each shown project (recommended: yes).
5. Authorization to apply migration 0034 to staging, then production.

## 13. Definition of done
All PA-1 to PA-9 pass on a disposable database, the existing 779 pure tests still pass, typecheck is clean, and a reviewer has signed off the security section (§9) and the URL check (§5.3). Production release needs a separate authorization.

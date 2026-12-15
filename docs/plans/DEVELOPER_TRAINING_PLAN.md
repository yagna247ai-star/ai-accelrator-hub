# Developer training plan: the whole AI Accelerator Hub

| | |
|---|---|
| Audience | A developer new to the product (full stack, comfortable with TypeScript and React; no prior knowledge of this codebase) |
| Goal | In 4 weeks the developer can **ship a small change safely**; in 90 days, own a feature end to end (spec, tests, build, release) |
| Format | A reading order, a map of the product and the code, ten hands-on labs, a short assessment, and a list of mistakes this project has already made once |
| Version | 1.0, 2026-12-02. Facts here were checked against the repository on that date; if a path has moved, the source file wins. |
| Companion | `docs/README.md` is the index of every document. This plan tells you **in what order** to read and **what to do**. |

## 1. Start here: the first two hours
Do these in order. Do not skim; the order is the point.

| # | Do | Where | You should be able to say afterwards |
|---|---|---|---|
| 1 | Read what the product is and who uses it | `README.md`, then `docs/PRODUCTION_GUIDE.md` sections 1 to 3 | "Institutions run cohorts of learners through a course of levels, days and activities; admins manage it; staff review work." |
| 2 | Read the rules of working here | section 4 of this plan ("How we work") | the five-step house process and the five things you must never do |
| 3 | Run it on your machine | `docs/LOCAL_SETUP.md` (Postgres from `docker-compose.yml`, root `.env`, migrations, seed for **local only**) | you can sign in locally as a learner and as an admin |
| 4 | Run the checks | from `apps/web`: `npm run typecheck`, `npm run lint:ci`, `npm run test:pure` | they pass; you know the pure tests need no database |
| 5 | Find the five files that explain the most | section 3.3 | you can say what each does in one sentence |

## 2. A map of the product
The product has seven areas. Learn them in this order, because each builds on the one before.

| # | Area | What it is | Learn it from |
|---|---|---|---|
| 1 | **Institutions and people** | An institution (`Tenant`) has a code, a profile, people with roles, and invitations. One account can belong to several institutions. | `docs/INSTITUTIONS_SPEC.md`, `lib/domain/institutions.ts`, `invitations.ts`, `account.ts`; Settings → People, Institute |
| 2 | **Cohorts and the calendar** | A cohort is a batch with a course, mentors, an invite code and a weekly calendar (classes, labs, attendance). | `docs/COHORT_WEEK_SPEC.md`, `cohortCalendar.ts`, `cohortWeek.ts`; Settings → Cohorts |
| 3 | **Courses (journeys)** | A journey has levels, days and six activities per level. Courses come from a shared catalogue; domain courses (`da-*`) are generated. | `docs/AI_ACCELERATOR_HUB_JOURNEY_GAMIFICATION_MODEL.md`, `docs/DOMAIN_ANALYTICS_JOURNEYS_SPEC.md`, `journeyAccess.ts`, `courseCatalogCore.ts`, `packages/db/prisma/seed-*.ts` |
| 4 | **Learning and scoring** | The learner works days and activities, submits work, is reviewed, earns XP, badges and ranks. | `journey.ts`, `review.ts`, `xp.ts`, `badges.ts`, `points.ts`, `standings.ts`; the learner pages under `app/(app)/levels` |
| 5 | **Community** | Feed, showcase, hackathons, ranks, moderation. | `docs/FEED_ENGAGEMENT_SPEC.md`, `feed.ts`, `hackathon.ts`; `/feed`, `/hackathons`, `/showcase` |
| 6 | **Help and AI** | Agent Lab, the AI coach, the stuck helper, Resources (recall PDFs), Tools (profile tools), Help. | `docs/AGENT_ORCHESTRATION_SPEC.md`, `lib/ai/`, `lib/resources/`, `lib/tools/` |
| 7 | **Admin and platform** | Setup checklist, Customize, Access, audit log, analytics, billing (off), Settings. | `docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md`, `docs/CUSTOMIZE_MODULES_SPEC.md`, `docs/ACCESS_MODULES_AND_NAV_SPEC.md`, `lib/domain/setup.ts`, `customize.ts` |

Learn the **roles** early (`lib/server/rbac.ts`): `super_admin`, `tenant_admin` (shown as Institution Admin), `program_mgr`, `instructor`, `mentor`, `reviewer`, `learner`, `team_lead`, `finance`, `support`. Most bugs are "the wrong role could do this" or "the right role could not".

## 3. A map of the code

### 3.1 The repository
| Path | Holds |
|---|---|
| `apps/web` | the Next.js app (App Router): pages, API routes, components, library code, tests |
| `packages/db` | the Prisma schema, migrations, seed scripts |
| `packages/ai-governance` | the AI policy engine shared by the app and the planned gateway |
| `docs/` | every spec, guide and plan (index: `docs/README.md`); `docs/enterprise-gaps/` for production status; `docs/architecture/` for design records |
| `scripts/` | `deploy-prod.sh` (the only way to deploy) and `ci/verify.sh`, `ci/smoke.sh` |
| `specs/`, `.specify/` | an earlier spec-kit workflow for one journey |
| Root files such as `standalone*.html`, `app-v3`, `UI-design`, `verify.mjs` | earlier prototypes and scripts. **Not the product**; ignore them until you need history. `apps/web/_retired` is old code kept for reference |

### 3.2 Inside `apps/web`
| Path | Pattern |
|---|---|
| `app/(app)/…/page.tsx` | pages for signed-in people; `(auth)` for sign-in and register. A page wraps itself in `guarded()` and starts with `requireCtx()` |
| `app/api/v1/…/route.ts` | JSON API. Always `route()` from `lib/server/http.ts`, a zod schema for the body, then **one call into a domain function** |
| `lib/domain/*.ts` | **where the business rules and the database calls live.** The only code that writes |
| `lib/domain/*Core.ts` | **pure** rules with no database and no `@/` imports where possible, so they are tested fast (for example `setupCore`, `settingsRules`, `customizeCore`, `contentReadinessCore`) |
| `lib/server/` | the request machinery: `http.ts` (route wrapper, rate limits), `context.ts` (who is calling: `getCtx`, `requireCtx`, `hasPerm`), `rbac.ts` (roles and permissions), `audit.ts` (`audit`, `notify`), `errors.ts` |
| `components/` | React components, grouped by area (`settings`, `learn`, `admin`, `feed`, ...) |
| `lib/i18n/` | the translation system; every visible word goes through `<Tr>` or `t()` |
| `test/` | `*.test.ts`: pure tests (listed in `vitest.pure.config.ts`) and database tests (need `TEST_DATABASE_URL`) |
| `e2e/` | Playwright browser tests |

### 3.3 The five files to read first
| File | Why |
|---|---|
| `lib/server/context.ts` | how every request knows the person, the institution and the permissions |
| `lib/server/http.ts` | how an API route is built: same-origin check, rate limits, error shape |
| `lib/domain/xp.ts` (`awardXp`) | the house pattern for a safe write: validated, **idempotent by key**, hash-chained |
| `lib/domain/setupCore.ts` and `setup.ts` | the best example of "state is computed from data, never stored", pure core plus data layer |
| `packages/db/prisma/schema.prisma` (search `model Tenant`) | the shape of the data; every row belongs to a `tenantId` |

### 3.4 The rules of the data model
1. **Every row has a `tenantId`** and every query filters by it from the caller's context, never from the request.
2. **Schema changes are additive migrations** under `packages/db/prisma/migrations/` (see `0031_invitations`): `CREATE TABLE IF NOT EXISTS`, indexes, foreign keys in guarded blocks. No drops.
3. **Writes that must not repeat** carry an idempotency key.
4. **Row-level security is not applied** (gap 04), so the application filter is the only wall. Treat a missing `tenantId` as a security bug.

## 4. How we work (the house process)
1. **Spec first.** For anything bigger than a small fix, write `docs/<NAME>_SPEC.md` (problem, solution, code and test pointers, acceptance criteria). The `spec-it` skill does this.
2. **Failing tests next.** Write the tests that describe the acceptance criteria and watch them fail. The `build-it` skill runs the loop (spec, tests, code, green).
3. **Build.** Domain rule in a `*Core.ts` file if it can be pure; data code in the domain file; a thin API route; the page; text through `<Tr>` / `t()`.
4. **Checks.** `npm run typecheck`, `npm run lint:ci`, `npm run test:pure`, and `npm run i18n:extract` if you touched text, `npm run openapi` if you touched routes. New pure test files must be **added to the list** in `vitest.pure.config.ts`.
5. **Release only by the script, only on the owner's explicit "deploy to prod".** From the repository root: `bash scripts/deploy-prod.sh`. It refuses a dirty tree or an unpushed commit, runs audit, lint, type check, tests, schema validation and a build, deploys, runs a smoke test and rolls back if it fails. The build applies migrations and seeds course content (`apps/web/scripts/release-db.sh`).

**Never do these five things**
1. `prisma db push`, `migrate reset` or `migrate dev` against production; or run `packages/db/prisma/seed.ts` against production.
2. Deploy without the explicit instruction, or by any route other than the script.
3. Commit secrets (`.env*`, `.vercel/`), or paste production data into a prompt or a document.
4. Add UI text outside `<Tr>` / `t()` on learner pages (a test fails) or invent a new design when an existing component fits (the "minimal UI changes" rule).
5. Apply row-level security, or change who can see what, without a staging database and a written plan.

## 5. The four-week plan
Each week has reading, labs and a checkpoint. Pair with an experienced developer for the checkpoints.

### Week 1: orient, run, read
| Day | Reading | Lab |
|---|---|---|
| 1 | Section 1; `docs/LOCAL_SETUP.md`; `docs/DATA_MODEL.md` (conventions only) | **Lab 1:** get the app running; sign in as learner, mentor and admin; click through every menu entry and write a one-line description of each screen |
| 2 | `lib/server/context.ts`, `rbac.ts`, `http.ts` | **Lab 2:** trace one request end to end: from `Settings → People` page to its API route to the domain function to the database row and the audit entry; draw it on one page |
| 3 | `docs/AI_ACCELERATOR_HUB_JOURNEY_GAMIFICATION_MODEL.md`; `lib/domain/journey.ts` (skim) | explain a level, a day and an activity to a colleague without notes |
| 4 | `docs/COHORT_WEEK_SPEC.md`; `lib/domain/cohortCalendar.ts` and its test `test/cohort-week.test.ts` | **Lab 3:** in a scratch test, map ten dates to course days for a cohort with a holiday |
| 5 | `docs/PRODUCTION_GUIDE.md`; `docs/DEPLOYMENT.md` | shadow a release: watch (do not run) one `deploy-prod.sh` run and say what each gate checks |
**Checkpoint 1:** draw the layers (browser, route, domain, database) and name the file that enforces permission and the file that writes the audit log.

### Week 2: change a pure rule and a page
| Day | Reading | Lab |
|---|---|---|
| 1 | `lib/domain/customizeCore.ts` and `test/customize.test.ts`; `docs/CUSTOMIZE_MODULES_SPEC.md` | **Lab 4 (TDD):** add a new module key with its path to Customize. Write the failing test, then the code. Run the pure tests |
| 2 | `app/(app)/settings/customize/page.tsx`, `components/settings/CustomizeSettings.tsx`, `app/api/v1/settings/customize/route.ts` | **Lab 5:** add a small read-only Settings page that shows one fact (for example the number of people) using the same shape: page, route, domain function, test |
| 3 | `lib/i18n/core.ts`, `test/i18n-coverage.test.ts` | **Lab 6:** put your page's text through `<Tr>`, run `npm run i18n:extract`, and make the coverage test pass; deliberately add one plain English string and read the failure |
| 4 | `lib/domain/xp.ts`, `badges.ts`, `lib/server/audit.ts` | **Lab 7:** write a pure test for `awardXp`-style idempotency: the same key twice awards once |
| 5 | `docs/CHILD_SAFETY_POLICY.md`; `lib/domain/childSafety.ts` | explain which rules apply to a learner under 18 and where they are enforced |
**Checkpoint 2:** review a colleague's Lab 5 pull request against section 4.

### Week 3: data and releases
| Day | Reading | Lab |
|---|---|---|
| 1 | `packages/db/prisma/migrations/0031_invitations/migration.sql`; `schema.prisma` model `Invitation` | **Lab 8:** write (do not apply) an additive migration for a small new table, in the same style; run `npx prisma validate` |
| 2 | `docs/CI_CD_DEVSECOPS_SPEC.md`; `scripts/deploy-prod.sh`, `scripts/ci/verify.sh`, `scripts/ci/smoke.sh`, `apps/web/scripts/release-db.sh` | list every gate and what failing it looks like; find where migrations and seeds run |
| 3 | `docs/enterprise-gaps/README.md` and files 03, 04, 05, 11 | explain why row-level security is not applied and why preview builds are a risk (they share the production database) |
| 4 | `vercel logs` and the Vercel CLI | **Lab 9:** read the last 30 minutes of production error logs (`vercel logs --since 30m --query 'level:error'`) and explain each entry; the free plan keeps logs only briefly |
| 5 | Section 7 (lessons learned) | pick two lessons and show where in the code each is guarded |
**Checkpoint 3:** a short written plan for a real small change: spec section, tests, files, migration (if any), how you would release it.

### Week 4: ship something real
| Day | Task |
|---|---|
| 1 | Choose a small real item from the open list (a gap doc correction, a small UI fix, a pure rule). Write the spec section. |
| 2 | Failing tests, then code. |
| 3 | Checks; self-review with the checklist in section 8. |
| 4 | Pull request; the reviewer runs the build and exercises the page in a browser. |
| 5 | **Lab 10:** with the owner's approval, take part in the release (the owner or a senior runs the script; you read the log and the smoke test result and explain them). |
**Checkpoint 4 (assessment):** section 9.

## 6. Tracks after week 4 (pick one to deepen, learn the others by pairing)
| Track | Focus | Read next | First real tasks |
|---|---|---|---|
| **Learning engine** | journeys, activities, review, XP, ranks | `journey.ts`, `review.ts`, `autoReview*.ts`, `points.ts`, `docs/LEVEL_*` and `docs/PROFILE_*` specs | fix a scoring edge case with a pure test |
| **Admin and platform** | Setup, cohorts, invitations, Customize, Access | `setup*.ts`, `invitations.ts`, `settingsAdmin.ts`, `customize*.ts` | extend the Setup checklist; add a Customize module |
| **Content and data** | domain journeys, datasets, seeds, SQL checks | `lib/domain/daDomains/`, `genericGuided/`, `packages/db/prisma/seed-*.ts`, `docs/COURSE_CONTENT_CHECK_SPEC.md` | add a content check; improve a lesson with a test |
| **AI and agents** | coach, Agent Lab, orchestration | `docs/AGENT_ORCHESTRATION_SPEC.md`, `docs/PLATFORM_ORCHESTRATION_SPEC.md`, `docs/architecture/platform-orchestration/`, `lib/ai/`; `docs/plans/ORCHESTRATION_SPIKE_PLAN.md` | run the spike plan |
| **Quality and operations** | tests, e2e, CI, observability, incident handling | `e2e/`, `scripts/`, `docs/enterprise-gaps/10-observability.md`, `lib/server/errorReport.ts` | grow the e2e suite; set up the alerts in the NFR document |

## 7. Lessons this project has already paid for
Read these like a post-mortem list. Each one cost time once.

| What happened | The lesson | Where it is guarded |
|---|---|---|
| Every Resources PDF returned a server error on Vercel (2026-12-01) | A library can work locally and fail when deployed: **file tracing** missed pdfkit's font files because they were loaded by a run-time `require`. Test the **deployed** build for anything that loads files at run time | `lib/resources/pdf.ts` registers fonts statically; `test/resources-pdf-fonts.test.ts` |
| A new security advisory failed the deploy gate (2026-12-01) | Fix one package with `npm update <pkg> --package-lock-only`, not `npm audit fix`, which changes unrelated packages | the audit step in `scripts/ci/verify.sh` |
| A deploy was refused: wrong directory, or "Push first" | Run the script **from the repository root**, on a clean, pushed commit | `scripts/deploy-prod.sh` |
| A clean copy of the repo failed lint with "DATABASE_URL is not set" | `.env` and `node_modules` are not in git; a second working copy needs them | `apps/web/next.config.js` |
| The Setup page showed "0 of 6" for a fully set-up institution | A step that depended on a missing owner blocked everything. Make recommendations optional, and compute state from data | `lib/domain/setupCore.ts` |
| The mandatory course was missing from the register page | Courses reach production through the **build's** seed step and the institution's own copy overrides the shared one; look at data (the Setup "why" panel) before changing code | `courseWhyCore.ts`, `release-db.sh` |
| An instruction was run from the wrong place (bash 3.2 on macOS, long heredocs) | Use files for long content; `sed -i` needs a suffix on macOS | n/a |
| Free-plan limits changed a design | Scheduled jobs on the free plan run at most every 15 minutes with drift, and runtime logs are kept briefly. Read the platform limits before designing timers | `docs/PLATFORM_ORCHESTRATION_SPEC.md` principle 7 |
| Preview builds share the production database | Never run risky changes in a preview until preview has its own database variables | `docs/CI_CD_DEVSECOPS_SPEC.md` §4 |

## 8. Self-review checklist before every pull request
- [ ] A spec section or issue explains why; acceptance criteria are ticked only with a passing test.
- [ ] Every query filters by the caller's `tenantId`; permissions use `hasPerm` / `requirePerm`.
- [ ] Writes that must not repeat have an idempotency key; side effects (notify, XP) are inside the transaction where they belong.
- [ ] Text is in `<Tr>` / `t()`; `npm run i18n:extract` was run; routes changed means `npm run openapi` was run and its test passes.
- [ ] New pure test files are in `vitest.pure.config.ts`.
- [ ] Any migration is additive and written like `0031`; it has not been applied by hand anywhere shared.
- [ ] No secret, no real learner data, no production URL in the diff.
- [ ] If anything is loaded from disk at run time (fonts, data files), a deployed check exists.
- [ ] You exercised the page in a browser, in light and dark, at phone width, as the right role and as a role that should be refused.
- [ ] You did not deploy; the owner said "deploy to prod" if it is to go live.

## 9. Assessment (end of week 4)
| Skill | Evidence |
|---|---|
| Reads the system | draws the request path from memory and names the files |
| Tests first | a pull request whose first commit is a failing test |
| Respects the data rules | a review of a sample diff that finds the planted `tenantId` omission and the non-additive migration |
| Writes clearly | a spec section another developer can build from |
| Knows the limits | explains three of the lessons in section 7 and where they are guarded |
| Safe with releases | explains every gate in `deploy-prod.sh` and why a release is refused on a dirty tree |

## 10. Where to look when you are stuck
| Question | Look at |
|---|---|
| Who may do this? | `lib/server/rbac.ts`, `docs/ACCESS_MODULES_AND_NAV_SPEC.md` |
| Why is this screen empty? | the data first (Setup "why" panels, readiness table), then the code |
| Which env var does this need? | `docs/ENVIRONMENT_VARIABLES.md`, `apps/web/next.config.js` |
| What is live and what is not? | `docs/enterprise-gaps/README.md` |
| What did we decide, and why? | the spec for that area, and for the platform work `docs/architecture/platform-orchestration/02-principal-architect-document.md` |
| What is the open work? | `docs/plans/`, `docs/README.md`, the Setup and gap documents |
| Production is misbehaving | `docs/PRODUCTION_GUIDE.md` incident steps; `vercel logs`; roll back with the printed rollback command from the last deploy log |

## 11. For the mentor
- Pair for the labs; do not give the answer first.
- After each checkpoint, ask the developer to explain one decision from `docs/architecture/platform-orchestration/02-principal-architect-document.md` or a spec, in their own words.
- Track three signs of readiness: they write the failing test unprompted, they ask "which institution is this for?" about every query, and they say "I will not deploy that" when it has not been approved.

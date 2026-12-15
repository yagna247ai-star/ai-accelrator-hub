# Component Options, First-Principles Records and Economics

Version 1.1 · 2026-12-09 · Applies to proposed Hackathon Engine only. This file corrects the earlier DARE assumption.

## Decision framework and evidence boundary

The requested DARE is Sandeep Swadia’s first-principles framework: **D — Decompose**, **A — Audit assumptions**, **R — Recombine**, **E — Experiment**. Verified from `/Users/apple/Documents/My_Business/research/sandeep_swadia_dare_framework.md`, which records direct verification against the video transcript and official prompt-pack page on 2026-12-09. The Hub’s existing `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md` also uses “DARE” for Decompose, Assumptions, Reassemble, Experiments in the learner worksheet; that is a separate product mnemonic, not this architecture decision method.

Each component below gives plain-language rationale, three cost/size options, recommendation and tier triggers; SWOT evidence; Ikigai scores/overlaps; and DARE. Scores are judgment (1 weak–5 strong), not measured survey data. Costs are planning estimates unless explicitly sourced.
## Pricing evidence (checked 2026-12-09)

All cost ranges in this document are **planning estimates in USD**, not vendor quotes, and exclude existing sunk Hub costs unless stated. Every tier row includes estimated one-off setup cash ($0 assumes no vendor onboarding fee; this must be verified) and a separate person-day effort estimate; the cash estimate excludes labor. Monthly estimates assume one pilot event, up to 300 participants, 6 weekend milestones, low-volume notifications, one tenant, and modest model authoring; actual usage/provider/model/region can change them. One-off effort is person-days, not a cash quote. Official references: [Vercel pricing](https://vercel.com/pricing) (page showed Pro at $20/user/month with $20 usage credit on 2026-12-09); [Neon pricing](https://neon.tech/pricing) (usage based; page showed Free plus CU-hour pricing); [Upstash Redis pricing](https://upstash.com/pricing/redis) (page stated free tier 250 MB/500K commands and $0.20/100K commands beyond, 2026-12-09); [Resend pricing](https://resend.com/pricing); [AWS SQS pricing](https://aws.amazon.com/sqs/pricing/); [AWS S3 pricing](https://aws.amazon.com/s3/pricing/); [DigitalOcean Droplet pricing](https://www.digitalocean.com/pricing/droplets); [OpenAI API pricing](https://openai.com/api/pricing/); [LangGraph JS docs](https://docs.langchain.com/oss/javascript/langgraph/overview). Only the cited Vercel and Upstash figures above were extracted from page text in this pass; all other dollar ranges remain explicitly estimates.

---

## 1. Orchestration runtime

### Why it exists and why this choice

Coordinates durable multi-step work and human approval pauses. The platform already selected LangGraph JS as the common engine runtime (D8), so duplicating a Hackathon state machine or adding Python would split operations and security controls.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Plain Postgres state machine, existing DB; $0 incremental software/month, one-off 4–8 engineer-days estimate. Gain simple durable approvals and no checkpointer dependency. Lose graph interrupts/subgraph conventions; team owns retry/resume/version code.| Postgres tables + domain transition functions |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Shared LangGraph JS, shared orchestration tables/checkpoint schema; $0 library incremental, hosting/DB costs are existing baseline; one-off 5–10 engineer-days plus one-week P0 spike estimate. Gain common graph approvals, run console and versioning. Lose simplicity and add checkpoint operations.| LangGraph StateGraph + platform RunContext/Proposal/Approval |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Dedicated Python worker + durable queue/checkpointer; estimated $40–250/month infra before model use; one-off 15–30 engineer-days estimate. Gain isolation and long-running document workloads. Lose one-runtime ops and adds network/data processor boundary.| Worker, queue, isolated parser, separate observability |

**Recommendation:** MEDIUM — reuse platform LangGraph JS wrapper pinned by the platform spec, but only after P0 durability spike. Deterministic lifecycle and time gates remain domain code.

**Tier-change trigger:** Move down to plain Postgres state machine only if spike shows graph adds no needed value and Vishal/ARB supersedes D8. Move up to isolated worker only if measured Vercel/runtime limits fail and region/cost are approved.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. Shared platform architecture already has D1–D8 decisions and RT controls (`PLATFORM_ORCHESTRATION_SPEC.md`). 2. LangGraph JS exists in `stuckHelper.ts`; P0 plan specifies gateway integrations. 3. One orchestrator avoids duplicate approvals and run consoles.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` §§5.5–7, §13; `apps/web/lib/ai/stuckHelper.ts`; `docs/AGENT_P0_BUILD_PLAN.md`.
- **Weaknesses (internal):** 1. Platform spec says nothing is built; P0 spike is still a gate. 2. Checkpoint storage adds Neon connections/retention burden. 3. Current Vercel Hobby background-job fit is not established.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` §§5.5–7, §13; `apps/web/lib/ai/stuckHelper.ts`; `docs/AGENT_P0_BUILD_PLAN.md`.
- **Opportunities (external):** 1. Reuse approvals, signed proposals, event outbox and engine version patterns. 2. Graph can later serve other Hub engines. 3. A DB state machine remains a reversible fallback.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` §§5.5–7, §13; `apps/web/lib/ai/stuckHelper.ts`; `docs/AGENT_P0_BUILD_PLAN.md`.
- **Threats (external):** 1. Checkpoint poisoning could bypass gates if trusted. 2. Neon/Vercel plan limits may invalidate runtime choice. 3. Provider/library upgrades may break in-flight state.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` §§5.5–7, §13; `apps/web/lib/ai/stuckHelper.ts`; `docs/AGENT_P0_BUILD_PLAN.md`.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | One-person team can maintain TS stack already used by Hub; second runtime is avoided. (Convention based on codebase.) |
| Good at | 4 | Next.js/TypeScript/Prisma are current strengths; graph spike remains unproven. (Repo evidence.) |
| World needs | 4 | Learners need durable, reviewable publishing and failure recovery. (Product requirement.) |
| Paid for | 3 | Shared workflow can reduce repeated engineering; no payback measured. (Unknown.) |

Overlaps: **Passion** = Love + Good at (3.5/5); **Mission** = Love + World needs (3.5/5); **Vocation** = World needs + Paid for (3.5/5); **Profession** = Good at + Paid for (3.5/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Workflow request → typed run context → deterministic nodes → interrupt gates → signed proposal/approval → controller apply → checkpoint/trace.`

**A — Audit assumptions, load-bearing first:**

1. **The shared platform runtime is a real design constraint** — tag: **fact**. Evidence: `PLATFORM_ORCHESTRATION_SPEC.md` v0.4 records D8 and says nothing is built. Eliminate it: a new DB state machine can be chosen without migration; invert it: duplicating LangGraph is disallowed.
2. **A graph adds value beyond stored approvals** — tag: **convention**. Evidence: this engine has a linear proposal path with human gates. Eliminate it: plain Postgres may be simpler; invert it: keep LangGraph only if experiment demonstrates needed durability.
3. **P0 spike fits current Vercel/Neon limits** — tag: **unknown**. Evidence: no Hackathon durability measurement exists. Eliminate it: choose deterministic/manual path; invert it: use isolated worker only after a superseding ADR.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Postgres tables + domain transition functions`; rejects convention: `Convention that every workflow needs an agent graph`; biggest failure: `Transition correctness and multi-day approval duration`.
2. **MEDIUM:** use `LangGraph StateGraph + platform RunContext/Proposal/Approval`; rejects convention: `Convention of a separate per-feature orchestration stack`; biggest failure: `Resume behavior and DB connection/storage overhead`.
3. **LARGE:** use `Worker, queue, isolated parser, separate observability`; rejects convention: `Convention that application server must run every task`; biggest failure: `Cross-service consistency and region/secret management`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Implement 3 transitions and restart/resume with 100 seeded runs; rule out if duplicate/stale apply occurs; keep alive if all resume exactly once; learn state-machine burden; revisit approval-state block if all fail.
- Medium: Run 100 forced-restart pause/resume trials on staging; rule out on lost/duplicated apply or unacceptable DB load; keep alive at 100/100 safe resumes within measured resource cap; learn checkpoint cost; revisit checkpoint block if fail.
- Large: Prototype 100 representative runs; rule out if event/approval sync cannot be made idempotent or residency differs; keep alive if p95/availability meet NFR without tenant boundary failures; revisit hosting boundary if fail.
- If all fail, revisit `LangGraph StateGraph + platform RunContext/Proposal/Approval` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move down to plain Postgres state machine only if spike shows graph adds no needed value and Vishal/ARB supersedes D8. Move up to isolated worker only if measured Vercel/runtime limits fail and region/cost are approved. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 2. Queue and scheduler

### Why it exists and why this choice

Runs generation outside request latency and sends unlock reminders. Unlock correctness is schedule data on read; timers are notification-only. The platform has already chosen Vercel Schedules every 15 minutes for dispatch (D4), with paid plan upgrade if punctuality matters.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Existing DB outbox + Vercel Schedules; $0 incremental if current plan supports it; Pro is $20/user/month when needed (official Vercel pricing page checked 2026-12-09); one-off 2–5 engineer-days estimate. Gain little new ops. Lose sub-15-minute dispatch precision and durable long-job semantics.| Outbox + scheduled dispatcher |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Managed queue/workflow (e.g., Inngest/QStash) with Hub callbacks; $20–100/month estimate, one-off 5–10 engineer-days. Gain retries, concurrency controls, visibility. Lose one-vendor simplicity and introduce processor callbacks.| Queue, signed callback, idempotent handler |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). AWS SQS + worker/Lambda or Temporal; $100–600/month estimate excluding labor/model, one-off 15–30 engineer-days. Gain explicit queue isolation and scale. Lose low-ops simplicity and adds cross-cloud network/security.| Queue, worker, dead-letter queue, metrics |

**Recommendation:** CHEAPEST — existing platform outbox + Vercel Schedules for notifications; async graph execution itself must fit the approved execution mechanism, so no assumption that Cron is a queue. Pilot only short bounded jobs until a queue decision is accepted.

**Tier-change trigger:** Move to managed queue if backlog, retries or Vercel time ceilings are hit. Move to worker/enterprise queue only for measured sustained volume or strict notification SLA.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. Read-time schedule correctness is explicit in platform spec ARB-1. 2. Existing Vercel schedule choice D4 limits drift to notification only. 3. Postgres is already the system of record.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` §§7, 13 (D4); `docs/AGENT_P0_BUILD_PLAN.md` T13; `apps/web/vercel.json`.
- **Weaknesses (internal):** 1. Hobby Schedules are beta and drift up to 15 minutes plus cadence. 2. Vercel deployment docs show preview DB shares production today. 3. No background worker/queue is established for this feature.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` §§7, 13 (D4); `docs/AGENT_P0_BUILD_PLAN.md` T13; `apps/web/vercel.json`.
- **Opportunities (external):** 1. A queue can absorb generation bursts and bounded retries. 2. Notifications can be localized after schedule is finalized. 3. Outbox can be shared with other engines.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` §§7, 13 (D4); `docs/AGENT_P0_BUILD_PLAN.md` T13; `apps/web/vercel.json`.
- **Threats (external):** 1. Retries amplify cost without caps. 2. Cross-vendor callbacks broaden attack surface. 3. Missed schedules can make reminders late.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` §§7, 13 (D4); `docs/AGENT_P0_BUILD_PLAN.md` T13; `apps/web/vercel.json`.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | Familiar TypeScript and DB work; queue vendor operations are new. (Repo evidence.) |
| Good at | 4 | Next/Vercel/Postgres skills match cheapest pilot. (Repo evidence.) |
| World needs | 4 | Weekend unlocks must be predictable across zones. (Spec requirement.) |
| Paid for | 3 | Queue reliability reduces staff toil; volume/payback unknown. |

Overlaps: **Passion** = Love + Good at (3.5/5); **Mission** = Love + World needs (3.5/5); **Vocation** = World needs + Paid for (3.5/5); **Profession** = Good at + Paid for (3.5/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Domain event/outbox → due-time query → scheduler/dispatcher → bounded delivery → idempotent handler → retry/dead-letter → notification.`

**A — Audit assumptions, load-bearing first:**

1. **Time-gate truth can be derived from schedule data** — tag: **fact**. Evidence: platform ARB-1 and existing season spec. Eliminate it: timers would need state transitions; invert it: missed notifications may not change unlock.
2. **Vercel schedule tick is enough for notification only** — tag: **convention**. Evidence: D4 is 15-minute cadence with drift; exact current plan is unverified. Eliminate it: no notification dispatcher in pilot; invert it: select queue by measured SLA.
3. **Peak workload fits bounded function execution** — tag: **unknown**. Evidence: no Hackathon job volume measured. Eliminate it: stay manual; invert it: add managed queue/worker.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Outbox + scheduled dispatcher`; rejects convention: `Convention that every event needs immediate background execution`; biggest failure: `Outbox idempotency and function runtime limits`.
2. **MEDIUM:** use `Queue, signed callback, idempotent handler`; rejects convention: `Convention that a cron tick is an adequate job queue`; biggest failure: `Retries, delivery ordering and cross-region data flow`.
3. **LARGE:** use `Queue, worker, dead-letter queue, metrics`; rejects convention: `Convention that Vercel should host all workload types`; biggest failure: `Cross-cloud consistency, region and ops staffing`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Replay 1,000 due events with scheduler disabled; rule out if state correctness changes or events duplicate; keep alive if state remains correct and notifications meet agreed bound; revisit dispatcher block if fail.
- Medium: Run 10k duplicate/out-of-order jobs; rule out on double publish or lost job; keep alive if all operations idempotent and queue delay meets NFR; revisit idempotency block if fail.
- Large: Load/chaos test 10x peak and region outage; rule out if retry can change ordering/results; keep alive if isolation and recovery meet SLO; revisit event/outbox block if fail.
- If all fail, revisit `Queue, signed callback, idempotent handler` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move to managed queue if backlog, retries or Vercel time ceilings are hit. Move to worker/enterprise queue only for measured sustained volume or strict notification SLA. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 3. Model provider and gateway

### Why it exists and why this choice

AI can draft grounded tasks and feedback, but provider changes, learner-data policy, privacy and cost require a controlled gateway. Existing P0 plan says all providers route through governance/gateway; learner LLM stays off until explicit decision.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). No LLM; manual/template authoring; $0 model/month, one-off 1–3 days to curate; gain predictable cost/privacy and immediate ship path; lose generation speed and multilingual drafts.| Human-authored template and published course material |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Approved provider via Hub AI Gateway; model spend $1–50/season planning estimate, gateway incremental $0 after P0 baseline; one-off 5–12 days integration/evaluation estimate. Gain portability, policy, usage telemetry. Lose dependence on provider quotas and model variance.| Gateway, policy, content-only provider profile, evaluator |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Dedicated private model serving or contracted enterprise endpoint; $500–5,000+/month planning estimate plus model ops; one-off 20–60 engineer-days. Gain data-control/throughput contract potential. Lose capital, GPU ops and portability.| Private endpoint, isolated model gateway, evaluation ops |

**Recommendation:** CHEAPEST for Phase 1 — no model calls, manual approved templates. Phase 2 MEDIUM — existing Hub gateway, approved content profile, provider-neutral interface; only after P0 T2–T4 and content budget stop are verified.

**Tier-change trigger:** Move up to dedicated gateway capacity only after measured throughput/availability; move down to manual drafting on policy deny, cost limit or evaluation regression.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. P0 defines policy, redaction, gateway, usage traces and provider routing. 2. Coach currently has redaction, but T2–T4 are not complete. 3. Manual flow can operate with no LLM.
  - Evidence checked: `docs/AGENT_P0_BUILD_PLAN.md` T1–T4; `packages/ai-governance/src/policy.ts` R6; `apps/web/lib/ai/coach.ts`.
- **Weaknesses (internal):** 1. Current R6 budget rule does not stop content at 100%. 2. Provider, model and learner-data decision are open. 3. Direct provider calls still exist in coach/stuck helper.
  - Evidence checked: `docs/AGENT_P0_BUILD_PLAN.md` T1–T4; `packages/ai-governance/src/policy.ts` R6; `apps/web/lib/ai/coach.ts`.
- **Opportunities (external):** 1. Gateway can route providers/config without feature code changes. 2. Synthetic evaluation can catch poor grounding before learner exposure. 3. No-AI first release keeps delivery useful.
  - Evidence checked: `docs/AGENT_P0_BUILD_PLAN.md` T1–T4; `packages/ai-governance/src/policy.ts` R6; `apps/web/lib/ai/coach.ts`.
- **Threats (external):** 1. Prompt injection in source material. 2. Unbounded retries and provider price changes. 3. Learner PII could cross vendor boundary.
  - Evidence checked: `docs/AGENT_P0_BUILD_PLAN.md` T1–T4; `packages/ai-governance/src/policy.ts` R6; `apps/web/lib/ai/coach.ts`.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | Team has AI agent interest but model ops/cost policy is unfinished. (P0 evidence.) |
| Good at | 4 | Existing LangChain/provider code and governance work are relevant. (Repo evidence.) |
| World needs | 4 | Learners benefit from grounded, timely feedback; no AI needed for first release. (Spec.) |
| Paid for | 2 | No revenue/payback data or validated cost/season yet. (Unknown.) |

Overlaps: **Passion** = Love + Good at (3.5/5); **Mission** = Love + World needs (3.5/5); **Vocation** = World needs + Paid for (3.0/5); **Profession** = Good at + Paid for (3.0/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Input data class → policy decision → redaction → provider/model route → bounded call → output validation → usage/cost trace → human decision.`

**A — Audit assumptions, load-bearing first:**

1. **Learner model calls are disabled until P0 and owner gates pass** — tag: **fact**. Evidence: `AGENT_P0_BUILD_PLAN.md` keeps learner LLM off; Reviewer confirms T2–T4 are unfinished. Eliminate it: learner data could leave Hub; invert it: keep all grading human-only.
2. **A shared gateway can enforce all-purpose budget stops** — tag: **convention**. Evidence: existing R6 currently fails to stop `content` at 100%. Eliminate it: no model feature; invert it: enforce engine-side atomic budget until policy is fixed.
3. **One provider meets grounding, latency and privacy needs** — tag: **unknown**. Evidence: no provider chosen or evaluated for this engine. Eliminate it: manual templates; invert it: compare approved providers on synthetic set.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Human-authored template and published course material`; rejects convention: `Convention that AI is required because requirement mentions agents`; biggest failure: `Human authoring effort and content quality`.
2. **MEDIUM:** use `Gateway, policy, content-only provider profile, evaluator`; rejects convention: `Convention of direct vendor SDK in product code`; biggest failure: `Policy enforcement, output grounding and cap accuracy`.
3. **LARGE:** use `Private endpoint, isolated model gateway, evaluation ops`; rejects convention: `Convention that any public model API is adequate`; biggest failure: `TCO, regional availability and acceptable quality`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Have two course reviewers create one six-level season; rule out if scope exceeds agreed staff time; keep alive if accepted without content gaps; learn authoring effort; revisit template block if fail.
- Medium: Generate 100 synthetic proposals with fake/approved provider; rule out on unsupported source claims or cap overspend; keep alive if 100% citations valid and budget stops; learn variance/cost; revisit redaction/budget block if fail.
- Large: Benchmark on deidentified corpus; rule out if total cost/quality misses agreed threshold; keep alive if residency and SLA verified with signed terms; learn cost per season; revisit data-class block if fail.
- If all fail, revisit `Gateway, policy, content-only provider profile, evaluator` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move up to dedicated gateway capacity only after measured throughput/availability; move down to manual drafting on policy deny, cost limit or evaluation regression. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 4. Database and checkpoint persistence

### Why it exists and why this choice

Stores canonical event, approvals, schedules, submissions and audit. Current Hub uses Prisma/Postgres on Neon. Shared platform decision D5 chose same Neon in a separate checkpoint schema with retention/size alert; RLS and staging are not closed.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Reuse existing Neon project; $0 incremental if under current allowance, one-off 2–5 engineer-days; gain no new vendor; lose isolation from production and staging gaps.| Existing Postgres/Prisma |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Neon staging branch + prod separate env + dedicated checkpoint schema/role; $20–150/month estimate depending compute/storage, one-off 5–12 days. Gain clear env separation and observable checkpoint limits. Lose more database spend/ops.| Neon branches, pooled app URL, restricted checkpoint role/schema |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Separate regional database/service per tenant or dedicated Postgres cluster; $300–2,000+/month estimate, 20–50 days. Gain isolation/residency options. Lose shared reporting and operational simplicity.| Dedicated DB, network, migration/backup automation |

**Recommendation:** MEDIUM — use existing Neon for business data and shared checkpoint schema only after staging branch/non-owner/RLS plan, pool cap and restart spike. Phase 1 single-tenant scope does not authorize relaxing tenant filters.

**Tier-change trigger:** Move to dedicated DB/schema/cluster if measured connection/storage pressure or regional requirements; move checkpointing to DB state machine only by formally superseding D5/D8.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. Prisma/Postgres/Neon are established stack. 2. Production database is us-east-1 and preview env currently has production DB credentials. 3. RLS is not implemented/verified; no staging branch per Reviewer.
  - Evidence checked: `packages/db/prisma/schema.prisma`; `docs/PRODUCTION_DATABASE.md`; `docs/enterprise-gaps/04-tenancy-rls.md`; `docs/PLATFORM_ORCHESTRATION_SPEC.md` D5.
- **Weaknesses (internal):** 1. Shared checkpoint schema adds connection/storage growth. 2. Production Prisma migrations run in Vercel build. 3. Tenant filtering is app-layer today.
  - Evidence checked: `packages/db/prisma/schema.prisma`; `docs/PRODUCTION_DATABASE.md`; `docs/enterprise-gaps/04-tenancy-rls.md`; `docs/PLATFORM_ORCHESTRATION_SPEC.md` D5.
- **Opportunities (external):** 1. Staging branch can close Preview DB exposure. 2. Non-owner role and RLS can add defense in depth. 3. Checkpoint retention can cap cost.
  - Evidence checked: `packages/db/prisma/schema.prisma`; `docs/PRODUCTION_DATABASE.md`; `docs/enterprise-gaps/04-tenancy-rls.md`; `docs/PLATFORM_ORCHESTRATION_SPEC.md` D5.
- **Threats (external):** 1. Bad migration can affect sign-in/prod. 2. Checkpoint tampering could bypass gates if trusted. 3. US storage may not meet future residency obligations.
  - Evidence checked: `packages/db/prisma/schema.prisma`; `docs/PRODUCTION_DATABASE.md`; `docs/enterprise-gaps/04-tenancy-rls.md`; `docs/PLATFORM_ORCHESTRATION_SPEC.md` D5.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | Postgres operations are familiar but production guardrails need work. (Repo evidence.) |
| Good at | 5 | Postgres, Prisma, Neon are core skills. (Repo.) |
| World needs | 4 | Durable learner progress and data boundaries matter globally. (Requirement.) |
| Paid for | 3 | Existing DB reduces new vendor cost; scale economics unmeasured. |

Overlaps: **Passion** = Love + Good at (4.0/5); **Mission** = Love + World needs (3.5/5); **Vocation** = World needs + Paid for (3.5/5); **Profession** = Good at + Paid for (4.0/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Tenant/event identifiers → canonical course/event rows → transactional writes → connection pools → checkpoint schema → backup/retention/restore.`

**A — Audit assumptions, load-bearing first:**

1. **Hub business data remains on Postgres/Prisma** — tag: **fact**. Evidence: opened `schema.prisma`, `PRODUCTION_DATABASE.md`. Eliminate it: requires platform rearchitecture; invert it: no new schema until compatibility review.
2. **One Neon database can safely host app and checkpoints** — tag: **convention**. Evidence: platform D5 chose same DB, separate schema; its spike is still pending. Eliminate it: do not enable checkpoints; invert it: use dedicated store only after a superseding ADR.
3. **RLS, staging and PITR provide adequate isolation/recovery** — tag: **unknown**. Evidence: `enterprise-gaps/04-tenancy-rls.md` says no staging and RLS unverified; production guide names US-East. Eliminate it: no federation or production migration; invert it: single-tenant only.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Existing Postgres/Prisma`; rejects convention: `Convention that one database is automatically safe for every workload`; biggest failure: `Tenant isolation and shared-resource pressure`.
2. **MEDIUM:** use `Neon branches, pooled app URL, restricted checkpoint role/schema`; rejects convention: `Convention that preview may share production DB`; biggest failure: `RLS, backups, connection budget and retention`.
3. **LARGE:** use `Dedicated DB, network, migration/backup automation`; rejects convention: `Convention that a single shared DB is cheapest at any scale`; biggest failure: `Regional data lifecycle and operational staffing`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Create staging branch/non-owner role and test 100 tenant-isolation cases; rule out if any cross-tenant read succeeds; keep alive if all pass; learn RLS readiness; revisit connection model if fail.
- Medium: Restore branch, replay 100 paused runs, pool load-test; rule out on production preview access or cap breach; keep alive if no cross-env access and resume succeeds; revisit role/schema block if fail.
- Large: Run failover/restore and residency audit; rule out if app code still cross-queries regions; keep alive if verified residency and RPO/RTO; revisit tenant boundary if fail.
- If all fail, revisit `Neon branches, pooled app URL, restricted checkpoint role/schema` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move to dedicated DB/schema/cluster if measured connection/storage pressure or regional requirements; move checkpointing to DB state machine only by formally superseding D5/D8. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 5. Course file storage and parsing

### Why it exists and why this choice

A course-upload input is part of the requested simple setup, but parsing untrusted files can expose secrets or crash the app. Existing Builder spec recommends browser-only extraction; current production upload path refuses PDFs without ClamAV.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Browser-only PDF/brief extraction; $0/month storage, one-off 1–3 days; gain no data retention/server parser risk; lose format coverage and resumability.| Existing `pdfClient.ts`, browser memory, manual final outcome |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Private object store + ClamAV + isolated no-secret parser; $10–100/month estimate, one-off 10–20 days; gain resumable extraction/audit. Lose ops and file retention obligations.| Private blob, AV service, sandbox worker, source manifest |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Region-bound object store, malware pipeline and disposable VM/microVM parser; $200–1,000+/month estimate, one-off 25–60 days; gain stronger isolation and region choices. Lose cost and team simplicity.| Regional bucket, isolated parser fleet, KMS lifecycle, DLP |

**Recommendation:** CHEAPEST Phase 1 — browser-only extraction, ephemeral text and human confirmation, no server storage. MEDIUM future — private object storage plus AV and isolated parser after infrastructure gate.

**Tier-change trigger:** Move to isolated worker only when accepted course volume, file types or parsing risk outgrow browser extraction. Never move down from scanner/isolation for server-side untrusted files.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. Existing PDF extraction runs in browser and stores nothing. 2. Production `files.ts` refuses PDFs without ClamAV. 3. Current supported file API does not accept all course types.
  - Evidence checked: `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md`; `apps/web/lib/domain/files.ts`; `docs/enterprise-gaps/07-file-uploads-and-storage.md`; `packages/db/prisma/seed-data-analytics.ts`.
- **Weaknesses (internal):** 1. Server parser in Vercel would share environment secrets. 2. Course may contain answer keys embedded in Activity.config. 3. No AV host is provisioned per gap doc.
  - Evidence checked: `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md`; `apps/web/lib/domain/files.ts`; `docs/enterprise-gaps/07-file-uploads-and-storage.md`; `packages/db/prisma/seed-data-analytics.ts`.
- **Opportunities (external):** 1. Browser extraction can validate value before infra spend. 2. Sandboxed parser can later support documented formats. 3. Source hashes/citations make drafts auditable.
  - Evidence checked: `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md`; `apps/web/lib/domain/files.ts`; `docs/enterprise-gaps/07-file-uploads-and-storage.md`; `packages/db/prisma/seed-data-analytics.ts`.
- **Threats (external):** 1. Malicious PDF/zip bomb and hidden text. 2. Answer keys leak into learner prompts if not stripped. 3. Storage region/retention creates privacy risk.
  - Evidence checked: `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md`; `apps/web/lib/domain/files.ts`; `docs/enterprise-gaps/07-file-uploads-and-storage.md`; `packages/db/prisma/seed-data-analytics.ts`.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 2 | Browser approach is low maintenance; secure parser ops less familiar. (Repo.) |
| Good at | 4 | TypeScript/document tooling available; isolation runtime is not. (Repo.) |
| World needs | 5 | Course upload convenience matters but safe ingestion matters more. (Requirement.) |
| Paid for | 2 | No user volume or time saved measured. (Unknown.) |

Overlaps: **Passion** = Love + Good at (3.0/5); **Mission** = Love + World needs (3.5/5); **Vocation** = World needs + Paid for (3.5/5); **Profession** = Good at + Paid for (3.0/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Browser selection → byte/type validation → quarantine → malware scan → isolated parser → source manifest → retention/deletion.`

**A — Audit assumptions, load-bearing first:**

1. **Phase 1 can use browser-only extraction** — tag: **fact**. Evidence: `HACKATHON_BUILDER_TEMPLATES_SPEC.md` says PDF text extraction in browser with nothing stored. Eliminate it: manual text entry; invert it: no server parser in pilot.
2. **Production server upload path currently refuses PDF/video without ClamAV** — tag: **fact**. Evidence: `files.ts` refuses production PDF/video if ClamAV is absent; gap 07 says scanner not provisioned. Eliminate server upload: stay browser-only; invert the current restriction: provision AV and isolated worker before use.
3. **Extracted course text never contains grading secrets** — tag: **unknown**. Evidence: seed stores answer keys inside Activity.config. Eliminate it: no model context; invert it: deterministic allowlist stripping and canary tests.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Existing `pdfClient.ts`, browser memory, manual final outcome`; rejects convention: `Convention that every uploaded file must be persisted centrally`; biggest failure: `Browser compatibility and extraction quality`.
2. **MEDIUM:** use `Private blob, AV service, sandbox worker, source manifest`; rejects convention: `Convention that web server may parse files inline`; biggest failure: `Scanner availability, sandbox isolation, residency`.
3. **LARGE:** use `Regional bucket, isolated parser fleet, KMS lifecycle, DLP`; rejects convention: `Convention that one shared bucket/parser fits every jurisdiction`; biggest failure: `Residency, deletion proofs and operational coverage`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Test 20 representative PDFs across supported browsers; rule out if tables/text are unusable or sensitive text persists; keep alive if extraction is usable and memory clears; learn format coverage; revisit parser block if fail.
- Medium: Run malicious corpus/zip bombs and 100 normal docs; rule out on secret access/network escape; keep alive if AV fail-closed and within CPU limits; learn extraction throughput; revisit sandbox boundary if fail.
- Large: Run isolation escape tests plus deletion/restore audit; rule out on any tenant/region crossover; keep alive with signed residency controls and measured costs; revisit trust boundary if fail.
- If all fail, revisit `Private blob, AV service, sandbox worker, source manifest` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move to isolated worker only when accepted course volume, file types or parsing risk outgrow browser extraction. Never move down from scanner/isolation for server-side untrusted files. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 6. Authentication and invitations

### Why it exists and why this choice

Invitations connect learners to an event, but the existing invitation mechanism grants institution membership and stores plaintext tokens. The pilot can avoid a new identity model by inviting only existing adult members in the host tenant.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Existing tenant adult member event registration; $0/month incremental, one-off 2–4 days; gain minimal identity expansion; lose true open global signup.| Hub user + tenant membership + event join |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Separate event invite token hash + Redis limiter; Upstash official page checked 2026-12-09 lists free 250MB/500K commands, $0.20 per 100K commands beyond plan; 1–3 day setup plus 5–10 engineer-days; gain revocable event scope and abuse control. Lose Redis dependency and invite lifecycle complexity.| Hashed event token, atomic CAS, Redis rate limit |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Federated identity/guest accounts with RLS and region policy; $100–1,000+/month estimate, 30–80 engineer-days; gain cross-tenant reach. Lose simplicity and expands privacy/legal surface.| Federated identity, isolated event participant, RLS, consent |

**Recommendation:** CHEAPEST — existing authenticated same-tenant users + event membership; do not reuse legacy `Invitation`. Medium hashed event invite and Redis only after atomic and adult checks.

**Tier-change trigger:** Move to external guest identity only after RLS, identity proofing, consent and regional data flow are approved.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. `members:manage` permission exists for institutional invitations. 2. Current Invitation is one-use but plaintext and its routes expose metadata per Reviewer. 3. `childSafety.ts` treats missing learner settings as minor, but invite upsert may set defaults.
  - Evidence checked: `packages/db/prisma/schema.prisma` (Invitation/UserSetting); `apps/web/lib/domain/invitations.ts`; `apps/web/lib/domain/childSafety.ts`; `docs/enterprise-gaps/03-redis-rate-limit-leaderboard.md`.
- **Weaknesses (internal):** 1. In-memory rate limiting is per Vercel instance until Redis configured. 2. No event-specific guest model exists. 3. Cross-tenant RLS gap is open.
  - Evidence checked: `packages/db/prisma/schema.prisma` (Invitation/UserSetting); `apps/web/lib/domain/invitations.ts`; `apps/web/lib/domain/childSafety.ts`; `docs/enterprise-gaps/03-redis-rate-limit-leaderboard.md`.
- **Opportunities (external):** 1. Same-tenant adult pilot enables international time zones safely. 2. Hashed token/CAS can be narrowly scoped. 3. Later federation can build on verified RLS.
  - Evidence checked: `packages/db/prisma/schema.prisma` (Invitation/UserSetting); `apps/web/lib/domain/invitations.ts`; `apps/web/lib/domain/childSafety.ts`; `docs/enterprise-gaps/03-redis-rate-limit-leaderboard.md`.
- **Threats (external):** 1. Invite enumeration and brute force. 2. Minors could be silently adult-defaulted. 3. Broad membership leaks tenant content.
  - Evidence checked: `packages/db/prisma/schema.prisma` (Invitation/UserSetting); `apps/web/lib/domain/invitations.ts`; `apps/web/lib/domain/childSafety.ts`; `docs/enterprise-gaps/03-redis-rate-limit-leaderboard.md`.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | Existing user membership is easiest to operate. (Code.) |
| Good at | 4 | Auth and Prisma are familiar; federation is not. (Repo.) |
| World needs | 5 | Global learners need low-friction safe access. (Need.) |
| Paid for | 3 | Safer limited pilot avoids compliance/rework cost. (Estimate.) |

Overlaps: **Passion** = Love + Good at (3.5/5); **Mission** = Love + World needs (4.0/5); **Vocation** = World needs + Paid for (4.0/5); **Profession** = Good at + Paid for (3.5/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Authenticated identity → tenant membership → server-held age/consent → invite token → distributed limiter → atomic event join → audit/revoke.`

**A — Audit assumptions, load-bearing first:**

1. **Pilot participants are existing adult members of the host tenant** — tag: **convention**. Evidence: Reviewer RT-01/02; no safe federation/RLS today. Eliminate it: no invite endpoint; invert it: federation only after RLS and guest identity ADR.
2. **Legacy Invitation stores plaintext tokens and can create tenant membership** — tag: **fact**. Evidence: schema and `invitations.ts` store/return plaintext token and can create tenant membership. Eliminate this legacy path: build a separate event token; invert its broad membership behavior: event join never grants tenant membership.
3. **Redis limiter and adult check are configured in production** — tag: **unknown**. Evidence: gap 03 says Redis unset; child safety requires server-held status. Eliminate it: no invite redemption; invert it: fail closed.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Hub user + tenant membership + event join`; rejects convention: `Convention that global invitation means cross-tenant membership`; biggest failure: `Adult status and event authorization`.
2. **MEDIUM:** use `Hashed event token, atomic CAS, Redis rate limit`; rejects convention: `Convention that institution Invitation can be reused safely`; biggest failure: `Atomic max-use and uniform errors`.
3. **LARGE:** use `Federated identity, isolated event participant, RLS, consent`; rejects convention: `Convention that every participant must be tenant member`; biggest failure: `RLS and child safety must be verified end-to-end`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Test role/age/membership matrix for 100 attempts; rule out if nonmember/minor enters; keep alive if only authorized adults join; learn policy gaps; revisit identity block if fail.
- Medium: Parallel redeem 100 requests on maxUses=1 and brute-force simulation; rule out if >1 succeeds or metadata leaks; keep alive if one redemption and limits hold; revisit CAS/rate limit if fail.
- Large: Cross-tenant penetration test and legal/data-flow review; rule out on any tenant escape or missing consent; keep alive only with all regions approved; revisit identity boundary if fail.
- If all fail, revisit `Hashed event token, atomic CAS, Redis rate limit` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move to external guest identity only after RLS, identity proofing, consent and regional data flow are approved. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 7. Submission, grading and execution sandbox

### Why it exists and why this choice

Learners need actionable feedback; the Hub already has Submission/Review/Rubric/appeals. Existing hackathon judges are human. Never execute arbitrary learner code in the web application.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Existing human Submission/Review and deterministic checks; $0 AI/month, one-off 3–7 days; gain safe operation and existing appeals; lose immediate automated feedback.| Hub Review, Rubric, deterministic checks |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). AI feedback recommendation only through gateway, human confirms; $1–50/season estimate plus 5–12 days; gain faster first feedback. Lose model uncertainty and privacy/vendor boundary.| Redacted evidence, approved rubric, gateway, human Review |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Disposable sandbox for static SQL/Python checks; $200–2,000+/month estimate, 30–90 days; gain reproducible execution at scale. Lose operational complexity and attack surface.| Isolated microVM, no secrets/network, resource caps, curated datasets |

**Recommendation:** CHEAPEST Phase 1 — human review and deterministic checks only. Medium later — AI rubric suggestions via gateway with human decision. Large sandbox only if bounded code execution becomes a confirmed requirement.

**Tier-change trigger:** Move to sandbox only after product confirms executable checks; move to AI only after P0 governance, content policy and evaluation gates.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. Submission, Review, Rubric, appeal fields exist. 2. AI coach currently calls providers; P0 T2–T4 are unbuilt. 3. Hackathon human judge flow writes decision/XP directly.
  - Evidence checked: `packages/db/prisma/schema.prisma` (Submission/Review/Rubric); `apps/web/lib/domain/hackathon.ts`; `apps/web/lib/domain/review.ts`; `docs/specs/HACKATHON_MODULES_SPEC.md`.
- **Weaknesses (internal):** 1. Review record supports one reviewer and single verdict, not independent multi-judge aggregation. 2. Submission requires course Progress and does not fit external event guests. 3. Arbitrary SQL/code execution is out of existing scope.
  - Evidence checked: `packages/db/prisma/schema.prisma` (Submission/Review/Rubric); `apps/web/lib/domain/hackathon.ts`; `apps/web/lib/domain/review.ts`; `docs/specs/HACKATHON_MODULES_SPEC.md`.
- **Opportunities (external):** 1. Reuse review/appeals while keeping AI disabled first. 2. Add aggregate judging only after schema/design review. 3. Curated deterministic hidden tests can improve consistency.
  - Evidence checked: `packages/db/prisma/schema.prisma` (Submission/Review/Rubric); `apps/web/lib/domain/hackathon.ts`; `apps/web/lib/domain/review.ts`; `docs/specs/HACKATHON_MODULES_SPEC.md`.
- **Threats (external):** 1. Prompt injection inside submissions. 2. Model bias, leaked answer keys, false passes. 3. Sandbox escape and cheating/proof forgery.
  - Evidence checked: `packages/db/prisma/schema.prisma` (Submission/Review/Rubric); `apps/web/lib/domain/hackathon.ts`; `apps/web/lib/domain/review.ts`; `docs/specs/HACKATHON_MODULES_SPEC.md`.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | Manual grading is familiar; AI evaluation requires policy maintenance. (Repo.) |
| Good at | 4 | Review domain and deterministic checks exist. (Repo.) |
| World needs | 5 | Learners need fair feedback and appeals. (Spec.) |
| Paid for | 3 | Automation can reduce reviewer time, not measured yet. |

Overlaps: **Passion** = Love + Good at (3.5/5); **Mission** = Love + World needs (4.0/5); **Vocation** = World needs + Paid for (4.0/5); **Profession** = Good at + Paid for (3.5/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Artifact upload → submission receipt → deterministic checks → optional governed suggestion → human review → appeal → idempotent award.`

**A — Audit assumptions, load-bearing first:**

1. **Human review remains final authority** — tag: **convention**. Evidence: existing Review and appeal domain; platform hackathon spec says models do not decide prizes. Eliminate it: no AI grading launch; invert it: AI-only pass/fail is prohibited.
2. **Current Submission supports weekly hackathon evidence** — tag: **fact**. Evidence: schema requires `progressId`; HackathonEntry is one per team. Eliminate it: define reviewed event evidence association; invert it: no claim of multi-level submissions until schema design.
3. **Running learner code is necessary** — tag: **unknown**. Evidence: request does not require execution and existing spec excludes arbitrary code. Eliminate it: no sandbox; invert it: isolated microVM only after explicit need.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Hub Review, Rubric, deterministic checks`; rejects convention: `Convention that AI grading is needed for scale`; biggest failure: `Reviewer workload and turnaround`.
2. **MEDIUM:** use `Redacted evidence, approved rubric, gateway, human Review`; rejects convention: `Convention that model verdict can be final grade`; biggest failure: `Grounding, fairness and feedback utility`.
3. **LARGE:** use `Isolated microVM, no secrets/network, resource caps, curated datasets`; rejects convention: `Convention that learner code can run with app privileges`; biggest failure: `Escape resistance and safe dataset handling`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Review 50 sample submissions manually; rule out if agreed turnaround cannot be met; keep alive if mentor capacity meets target; learn reviewer hours; revisit cohort size block if fail.
- Medium: Blind-compare 100 labeled examples; rule out if severe error >1% or subgroup gap > agreed threshold; keep alive if evidence-grounded and human override works; learn rubric gaps; revisit source/rubric block if fail.
- Large: Run adversarial sandbox corpus with network/secret probes; rule out on escape or unbounded resource; keep alive if isolation verified independently; learn test coverage; revisit trust boundary if fail.
- If all fail, revisit `Redacted evidence, approved rubric, gateway, human Review` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move to sandbox only after product confirms executable checks; move to AI only after P0 governance, content policy and evaluation gates. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 8. Leaderboard and scoring

### Why it exists and why this choice

Progress points motivate learners, but `/ranks` is the sole learner ranking page and scoped by course/institution. Event placements need judging but should not become a second cross-tenant learner leaderboard.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Existing `/ranks` plus event result placements; $0/month incremental, one-off 1–3 days; gain consistency and no new ranking rules; lose realtime event scoreboard.| XpLedger and existing result confirmation |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Same-tenant event-only standings from independently approved scores; $0–20/month estimate, one-off 5–10 days; gain event progress visibility. Lose extra score aggregation and privacy review.| Event participant + judge score rows |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Federated global ranking across tenants; $50–500/month estimate, 20–50 days; gain worldwide competition. Lose privacy simplicity, requires RLS/federation and fairness policy.| Cross-tenant aggregate service, opt-in identity, RLS |

**Recommendation:** CHEAPEST — existing `/ranks` for XP, approved final placements only for the event; no realtime leaderboard.

**Tier-change trigger:** Move to event standings only if explicitly approved with precise tie/privacy rules. Do not introduce cross-tenant ranks without RLS/legal approval.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. `ranks.ts` and XpLedger are existing sources of truth. 2. Current rank scope is institution and course. 3. Existing hackathon scoring hardcodes XP and single-decider result.
  - Evidence checked: `apps/web/lib/domain/ranks.ts`; `docs/RANKS_UNIFIED_SPEC.md`; `apps/web/lib/domain/hackathon.ts`; `docs/specs/HACKATHON_MODULES_SPEC.md`.
- **Weaknesses (internal):** 1. A new board would contradict Hackathon Modules spec. 2. Cross-tenant aggregation needs missing federation protections. 3. Score tie rules not selected.
  - Evidence checked: `apps/web/lib/domain/ranks.ts`; `docs/RANKS_UNIFIED_SPEC.md`; `apps/web/lib/domain/hackathon.ts`; `docs/specs/HACKATHON_MODULES_SPEC.md`.
- **Opportunities (external):** 1. Event placement can be shown without global learner profile. 2. Idempotent XP can reuse ledger functions. 3. A private cohort can pilot engagement effect.
  - Evidence checked: `apps/web/lib/domain/ranks.ts`; `docs/RANKS_UNIFIED_SPEC.md`; `apps/web/lib/domain/hackathon.ts`; `docs/specs/HACKATHON_MODULES_SPEC.md`.
- **Threats (external):** 1. Public ranking can expose minors or identities. 2. Different currencies/time zones create perception issues. 3. Tie/appeal disputes can damage trust.
  - Evidence checked: `apps/web/lib/domain/ranks.ts`; `docs/RANKS_UNIFIED_SPEC.md`; `apps/web/lib/domain/hackathon.ts`; `docs/specs/HACKATHON_MODULES_SPEC.md`.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | Existing ranks are maintained; cross-tenant scoreboard is not. (Repo.) |
| Good at | 5 | Ranking and XP domain are well understood. (Repo.) |
| World needs | 4 | Motivation matters, fairness/privacy matter more. (Requirement.) |
| Paid for | 3 | Existing XP reduces build cost; payoff of live board unknown. |

Overlaps: **Passion** = Love + Good at (4.0/5); **Mission** = Love + World needs (3.5/5); **Vocation** = World needs + Paid for (3.5/5); **Profession** = Good at + Paid for (4.0/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Canonical XP ledger → course/tenant rank scope → event judge scores → visibility/consent → appeals/ties → result publication.`

**A — Audit assumptions, load-bearing first:**

1. **`/ranks` remains the sole learner leaderboard** — tag: **convention**. Evidence: `HACKATHON_MODULES_SPEC.md` and `RANKS_UNIFIED_SPEC.md`. Eliminate it: conflicting duplicate ranking; invert it: show event placements, not a new global learner rank.
2. **Current hackathon result code supports fair multi-judge scoring** — tag: **fact**. Evidence: `hackathon.ts` has one judge decision, tie restrictions and hard-coded XP. Eliminate it: no prizes/results feature; invert it: add independent score/conflict records before award.
3. **Learners want a live scoreboard** — tag: **unknown**. Evidence: no pilot feedback. Eliminate it: show final placements only; invert it: private event-only standings after consent review.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `XpLedger and existing result confirmation`; rejects convention: `Convention every hackathon requires a live leaderboard`; biggest failure: `Learner motivation vs privacy`.
2. **MEDIUM:** use `Event participant + judge score rows`; rejects convention: `Convention `/ranks` can represent event competition`; biggest failure: `Tie policy, private/underage rendering`.
3. **LARGE:** use `Cross-tenant aggregate service, opt-in identity, RLS`; rejects convention: `Convention that global means one shared learner rank`; biggest failure: `Identity linkage and data minimization`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Pilot six weeks with no live leaderboard; rule out only if learner feedback shows measurable need; keep alive if engagement acceptable; learn fairness preference; revisit visibility block if fail.
- Medium: Test permission/privacy and equal-score cases; rule out if rank leaks private/minor data; keep alive if 100% event scoping and deterministic ties; learn scoring policy; revisit consent block if fail.
- Large: Red-team tenant isolation and demographic fairness; rule out if identity/data can be inferred; keep alive only after privacy approval and measured benefit; revisit rank purpose if fail.
- If all fail, revisit `Event participant + judge score rows` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move to event standings only if explicitly approved with precise tie/privacy rules. Do not introduce cross-tenant ranks without RLS/legal approval. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 9. Observability, audit and security operations

### Why it exists and why this choice

A production workflow must explain who approved what, where it failed and how much it cost. Platform spec already calls for DB traces, signed proposals, kill switches and run console; external SaaS logs risk PII leakage.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Existing `audit_logs` and platform logs; $0 incremental, one-off 2–5 days; gain no new vendor; lose retention/search guarantees (Vercel Hobby logs expire quickly per Reviewer).| Transactional audit event, redacted DB traces |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Shared DB traces + external alert sink without payloads; $20–150/month estimate, 5–12 days; gain notifications and run diagnostics. Lose provider integration/retention maintenance.| Run trace, alerts, scrubbed metrics |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). SIEM/central logs with regional controls and immutable audit; $300–3,000+/month estimate, 20–50 days; gain incident retention/correlation. Lose cost and vendor lock-in.| SIEM, log drain, key management, retention policy |

**Recommendation:** MEDIUM — structured redacted DB trace and transactional audit using shared platform schema, plus tested alert sink; no learner content or prompts in logs.

**Tier-change trigger:** Move up to managed SIEM/log drain when retention, alert coverage or audit obligations exceed in-app capability.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. Platform orchestration spec includes DB traces, kill switch and audit. 2. Current `audit()` is invoked after mutations in hackathon domain, not transactionally. 3. Reviewer found Vercel Hobby log retention short.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` D6/§7; `apps/web/lib/server/audit.ts`; `apps/web/lib/domain/hackathon.ts`; Reviewer `08_REVIEWS.md` RT-10.
- **Weaknesses (internal):** 1. Audit trail currently split among domain writes and audit writes. 2. Alert sink is not selected. 3. No numeric thresholds set yet.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` D6/§7; `apps/web/lib/server/audit.ts`; `apps/web/lib/domain/hackathon.ts`; Reviewer `08_REVIEWS.md` RT-10.
- **Opportunities (external):** 1. Transactional outbox can improve trace and audit consistency. 2. Redacted metrics can alert without content retention. 3. Shared console can reduce time-to-diagnose.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` D6/§7; `apps/web/lib/server/audit.ts`; `apps/web/lib/domain/hackathon.ts`; Reviewer `08_REVIEWS.md` RT-10.
- **Threats (external):** 1. Logs can leak PII/prompts. 2. Audit failure can leave unaudited state. 3. No alert sink means failures are silent.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` D6/§7; `apps/web/lib/server/audit.ts`; `apps/web/lib/domain/hackathon.ts`; Reviewer `08_REVIEWS.md` RT-10.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | One-person team benefits from searchable traces, but must keep ops light. (Need.) |
| Good at | 4 | DB/TypeScript telemetry is familiar. (Repo.) |
| World needs | 5 | Trust and incident response are required for global learners. (Requirement.) |
| Paid for | 3 | Reduced incident time has value; costs not measured. |

Overlaps: **Passion** = Love + Good at (3.5/5); **Mission** = Love + World needs (4.0/5); **Vocation** = World needs + Paid for (4.0/5); **Profession** = Good at + Paid for (3.5/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Domain action → transaction/outbox → run correlation → redacted trace/metrics → alert routing → retention/incident review.`

**A — Audit assumptions, load-bearing first:**

1. **Audit must be atomic with privileged state changes** — tag: **convention**. Evidence: Reviewer RT-10 found current `audit()` writes after mutations. Eliminate it: unaudited publish/invite risk; invert it: mutation rolls back if audit fails.
2. **DB-only traces suffice for first platform phase** — tag: **fact**. Evidence: orchestration D6; LangSmith only synthetic dev data. Eliminate it: avoid external learner content logs; invert it: use external sink only for redacted metrics and later ADR.
3. **Existing alerting reaches an accountable operator** — tag: **unknown**. Evidence: no alert sink chosen in these files. Eliminate it: no production workflow; invert it: provision/test alert sink before generation.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Transactional audit event, redacted DB traces`; rejects convention: `Convention that console logs are durable observability`; biggest failure: `Retention and correlation across run nodes`.
2. **MEDIUM:** use `Run trace, alerts, scrubbed metrics`; rejects convention: `Convention that model observability requires prompt logging`; biggest failure: `Alert delivery and PII exclusion`.
3. **LARGE:** use `SIEM, log drain, key management, retention policy`; rejects convention: `Convention that one DB is enough for all audit needs`; biggest failure: `Data processor and retention governance`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Simulate failed node and privileged mutation; rule out if actor/hash missing or audit failure does not roll back; keep alive if complete trace is queryable; learn ops friction; revisit storage block if fail.
- Medium: Inject failure, budget alert, deny spike; rule out if alert absent >5 minutes or contains PII; keep alive if every alert routes; learn thresholds; revisit sink if fail.
- Large: Run deletion/retention and incident drill; rule out if logs contain unredacted learner text; keep alive if legal retention and incident SLA proven; learn forensic completeness; revisit data classification if fail.
- If all fail, revisit `Run trace, alerts, scrubbed metrics` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move up to managed SIEM/log drain when retention, alert coverage or audit obligations exceed in-app capability. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 10. Hosting and deployment environments

### Why it exists and why this choice

Hub already runs on Vercel and Neon, but production migration-on-build and preview-to-production DB wiring make schema changes risky. Background processing/availability needs plan-aware design.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Current Vercel Hobby + Neon usage; current incremental spend unverified, one-off 3–7 days to isolate preview/staging; gain minimal cash cost; lose SLA, observability retention and background capacity.| Existing deployment and DB |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Vercel Pro + Neon staged branch; Vercel page showed $20/user/month and $20 usage credit checked 2026-12-09; DB and excess usage variable; 5–12 days; gain deployment controls/team operations. Lose usage cost exposure and still shared platform limits.| Pro plan, staging DB, protected deploy, scheduled functions |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Dedicated worker/cloud service plus managed DB/queue; $250–2,000+/month estimate excluding labor; 20–60 days; gain independent scaling/region controls. Lose cost and ops simplicity.| Worker cluster, private networking, managed queue/DB |

**Recommendation:** MEDIUM — use current Vercel app and Neon, but first separate preview DB, create staging branch, gate migrations and prove async job limits. No production changes in this spec.

**Tier-change trigger:** Move to Pro or separate worker when quotas/cron/availability require it; move to dedicated container platform only with evidence.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. Next.js/Vercel/Neon/Prisma are current stack. 2. Vercel build automatically runs Prisma migrations per production DB guide. 3. Preview env currently has production DB URLs per deployment gap.
  - Evidence checked: `docs/enterprise-gaps/11-vercel-deployment.md`; `docs/PRODUCTION_DATABASE.md`; `apps/web/vercel.json`; Vercel pricing page checked 2026-12-09.
- **Weaknesses (internal):** 1. Hobby plans have no SLA; scheduler is 15-min beta. 2. Background runner is not established for generation. 3. Cold-start p95 may miss initial target.
  - Evidence checked: `docs/enterprise-gaps/11-vercel-deployment.md`; `docs/PRODUCTION_DATABASE.md`; `apps/web/vercel.json`; Vercel pricing page checked 2026-12-09.
- **Opportunities (external):** 1. Pro adds deployment/tooling capacity. 2. Separate Neon branch can protect real learner data. 3. An isolated worker can be added only if needed.
  - Evidence checked: `docs/enterprise-gaps/11-vercel-deployment.md`; `docs/PRODUCTION_DATABASE.md`; `apps/web/vercel.json`; Vercel pricing page checked 2026-12-09.
- **Threats (external):** 1. Preview migration can damage production. 2. Platform limit can strand graphs. 3. More services increase incident burden.
  - Evidence checked: `docs/enterprise-gaps/11-vercel-deployment.md`; `docs/PRODUCTION_DATABASE.md`; `apps/web/vercel.json`; Vercel pricing page checked 2026-12-09.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 4 | Team already operates Vercel and Neon. (Repo docs.) |
| Good at | 5 | Stack maps directly to team skills. (Shared team brief.) |
| World needs | 4 | Reliable deployment protects learner progress. (Need.) |
| Paid for | 3 | Pro costs known; capacity benefits must be measured. |

Overlaps: **Passion** = Love + Good at (4.5/5); **Mission** = Love + World needs (4.0/5); **Vocation** = World needs + Paid for (3.5/5); **Profession** = Good at + Paid for (4.0/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Source commit → build → environment selection → database endpoint → migration gate → web/job runtime → backup/restore.`

**A — Audit assumptions, load-bearing first:**

1. **Vercel + Neon are current production stack** — tag: **fact**. Evidence: opened production database and deployment gap docs. Eliminate it: new hosting ADR; invert it: preserve stack but isolate environments.
2. **Preview environments currently share Production DB URLs** — tag: **fact**. Evidence: `11-vercel-deployment.md` says preview shares Neon production URLs; Prisma migration runs on build. Eliminate the shared URL: create a staging branch; invert current deployment behavior: block schema work until staging branch and env guard exist.
3. **Current plan can execute long asynchronous jobs with SLA** — tag: **unknown**. Evidence: Reviewer says no background runner established; plan/SLA not queried. Eliminate it: Phase 1 manual; invert it: select managed queue/worker.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Existing deployment and DB`; rejects convention: `Convention that current deployment is production-grade for async workloads`; biggest failure: `Environment separation and platform quotas`.
2. **MEDIUM:** use `Pro plan, staging DB, protected deploy, scheduled functions`; rejects convention: `Convention that every worker needs separate cloud`; biggest failure: `SLA/limits and deploy isolation`.
3. **LARGE:** use `Worker cluster, private networking, managed queue/DB`; rejects convention: `Convention that all components should share Vercel`; biggest failure: `Regional consistency, on-call burden and deployment automation`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Preview deploy with synthetic DB credentials; rule out if it can connect to prod; keep alive if separate and no migration side effects; learn deployment boundary; revisit plan tier if fail.
- Medium: Measure p95/cold start and run duration with staging; rule out if queue work exceeds limits; keep alive if load target met; learn platform cap; revisit worker block if fail.
- Large: Chaos/load test and restore; rule out if operations require unsupported on-call; keep alive if SLO and data locality verified; learn total cost; revisit hosting boundary if fail.
- If all fail, revisit `Pro plan, staging DB, protected deploy, scheduled functions` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move to Pro or separate worker when quotas/cron/availability require it; move to dedicated container platform only with evidence. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 11. Email and notifications

### Why it exists and why this choice

Invites and weekly reminders need delivery, but invites create user-facing side effects. Existing `sendMail` is best-effort; publication truth cannot depend on email delivery.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). Existing Hub mail abstraction/manual invite link; $0 incremental in app, one-off 1–3 days; gain no new vendor, lose delivery analytics/reliability.| Current `sendMail`, existing tenant mail setup |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Resend/SES transactional provider; $0–50/month estimate at pilot volume, 3–7 days; gain templates, delivery metrics, retries. Lose vendor data transfer and unsubscribe/consent setup.| Idempotent notification outbox and approved provider |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Dedicated multi-region messaging service with SMS/WhatsApp fallback; $200–2,000+/month estimate, 15–40 days; gain channel reach. Lose cost, consent complexity and per-channel privacy.| Provider router, channel consent, templates, event telemetry |

**Recommendation:** CHEAPEST — current Hub mail abstraction, manual/share link for pilot; do not bulk send until provider/config and consent are confirmed. Notifications are informational only.

**Tier-change trigger:** Move to managed transactional service if delivery/volume tracking needs exceed current mail adapter; move to dedicated high-volume pipeline only at measured scale.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. `invitations.ts` uses existing `sendMail` and mail abstraction. 2. Mail send is best-effort; returned link behavior exists. 3. Current invitation links reveal plaintext tokens in legacy flow.
  - Evidence checked: `apps/web/lib/server/mail.ts`; `apps/web/lib/domain/invitations.ts`; `docs/PLATFORM_ORCHESTRATION_SPEC.md` D4; Resend/AWS SES prices not queried in this pass.
- **Weaknesses (internal):** 1. Provider/domain config and delivery guarantees are not established here. 2. No consent schedule for reminders selected. 3. Bulk sending can amplify mistakes.
  - Evidence checked: `apps/web/lib/server/mail.ts`; `apps/web/lib/domain/invitations.ts`; `docs/PLATFORM_ORCHESTRATION_SPEC.md` D4; Resend/AWS SES prices not queried in this pass.
- **Opportunities (external):** 1. Outbox can make notices retry-safe. 2. Localized reviewed templates improve clarity. 3. Manual invite link is enough for adult pilot.
  - Evidence checked: `apps/web/lib/server/mail.ts`; `apps/web/lib/domain/invitations.ts`; `docs/PLATFORM_ORCHESTRATION_SPEC.md` D4; Resend/AWS SES prices not queried in this pass.
- **Threats (external):** 1. Token leakage via email/logs. 2. Spam/complaints harm domain reputation. 3. Email provider is a processor and region boundary.
  - Evidence checked: `apps/web/lib/server/mail.ts`; `apps/web/lib/domain/invitations.ts`; `docs/PLATFORM_ORCHESTRATION_SPEC.md` D4; Resend/AWS SES prices not queried in this pass.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | Existing mail abstraction is maintainable, new provider ops less certain. (Repo.) |
| Good at | 4 | App has notification and mail code. (Repo.) |
| World needs | 4 | Global participants need reliable schedule information. (Need.) |
| Paid for | 2 | No conversion/delivery economics verified. |

Overlaps: **Passion** = Love + Good at (3.5/5); **Mission** = Love + World needs (3.5/5); **Vocation** = World needs + Paid for (3.0/5); **Profession** = Good at + Paid for (3.0/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Approved recipient → event/outbox → consent/template → provider delivery → idempotency/bounce → token-safe logs.`

**A — Audit assumptions, load-bearing first:**

1. **Email is informational, not event-state authority** — tag: **convention**. Evidence: D4 time schedule is authoritative; mail adapter is best effort. Eliminate it: event remains accessible via Hub; invert it: no link delivery dependency.
2. **Current mail delivery is reliable enough for bulk invites** — tag: **unknown**. Evidence: `invitations.ts` catches send failure and returns false; delivery SLA not measured. Eliminate it: manual link for pilot; invert it: provision/test transactional provider.
3. **Legacy invite notifications can expose raw tokens** — tag: **fact**. Evidence: legacy `Invitation` list exposes links. Eliminate this path: use an event-specific hashed token; invert it: never log or persist raw token.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Current `sendMail`, existing tenant mail setup`; rejects convention: `Convention that published event must be announced by automated email`; biggest failure: `Provider configuration and failure path`.
2. **MEDIUM:** use `Idempotent notification outbox and approved provider`; rejects convention: `Convention that email is the sole invitation channel`; biggest failure: `Deliverability, recipient consent, token leakage`.
3. **LARGE:** use `Provider router, channel consent, templates, event telemetry`; rejects convention: `Convention that more channels always improve reach`; biggest failure: `Regional sender registration and abuse prevention`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Test success, bounce, timeout and duplicate send; rule out if any state changes depend on delivery; keep alive if event remains accessible and failed mail visible; learn support burden; revisit channel if fail.
- Medium: Send to 100 controlled addresses incl bounce; rule out if links leak tokens or delivery < target; keep alive if duplicate-safe and unsubscribe honored; learn deliverability; revisit provider block if fail.
- Large: Pilot with opted-in users; rule out if complaints/consent failures exceed zero tolerance; keep alive if delivery uplift justifies cost; learn preferred channel; revisit consent block if fail.
- If all fail, revisit `Idempotent notification outbox and approved provider` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move to managed transactional service if delivery/volume tracking needs exceed current mail adapter; move to dedicated high-volume pipeline only at measured scale. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## 12. Internationalization and time zones

### Why it exists and why this choice

Learners join from different regions and need understandable schedules. The Hub already has six languages and platform D7 says per-language speaker review with English fallback. Existing hackathon season spec uses IST cohort time.

### Three tiers

| Tier | Cost, effort, gains and losses | Building blocks |
|---|---|---|
| **CHEAPEST** | **One-off setup cash:** $0 estimate (labor excluded). English UI + canonical IST, display UTC offset; $0/month incremental, 1–3 days; gain low support, lose local language comfort.| Existing English strings and schedule fields |
| **MEDIUM** | **One-off setup cash:** $0 estimate (labor excluded). Use existing six-language Hub i18n and local-time display; $0–50/month estimate, 5–12 days; gain accessible local display. Lose speaker review workload and risk cron-generated unreviewed strings.| Existing locales, speaker approval flags, timezone libraries |
| **LARGE** | **One-off setup cash:** $0 estimate (labor excluded). Managed translation workflow + native reviewers and localized support; $500–5,000+/month estimate, 20–60 days; gain quality at scale. Lose cost and vendor/data flow.| Translation management, human linguistic review, support |

**Recommendation:** MEDIUM — canonical schedule in cohort IST (existing product contract), render equivalent local time for participant with explicit timezone; enable only approved language packs and exclude engine content from auto-fill.

**Tier-change trigger:** Move to full localization vendor/workflow when volume justifies translation ops; keep English fallback.

### SWOT (evidence-backed)

- **Strengths (internal):** 1. Hub supports English, Hindi, Telugu, Tamil, Kannada, Malayalam per platform D7. 2. Existing season dates display IST. 3. `/api/cron/i18n-fill` auto-fills translations daily.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` D7; `apps/web/vercel.json`; `docs/specs/HACKATHON_MODULES_SPEC.md`; Hub locale settings not exhaustively inventoried.
- **Weaknesses (internal):** 1. Event timezone canonical source and local display are not specified in old spec. 2. Automated fill can bypass human review unless engine strings excluded. 3. Time zone conversion library/config not inspected in this task.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` D7; `apps/web/vercel.json`; `docs/specs/HACKATHON_MODULES_SPEC.md`; Hub locale settings not exhaustively inventoried.
- **Opportunities (external):** 1. Intl dates can serve global learners without new competition rules. 2. Speaker review can incrementally enable locales. 3. English fallback prevents broken event flow.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` D7; `apps/web/vercel.json`; `docs/specs/HACKATHON_MODULES_SPEC.md`; Hub locale settings not exhaustively inventoried.
- **Threats (external):** 1. DST errors cause unfair unlocks. 2. Machine translation can alter rubric meaning. 3. New translation strings may leak in automated jobs.
  - Evidence checked: `docs/PLATFORM_ORCHESTRATION_SPEC.md` D7; `apps/web/vercel.json`; `docs/specs/HACKATHON_MODULES_SPEC.md`; Hub locale settings not exhaustively inventoried.
- **So what:** Choose the recommendation only after its listed failure mode is tested; a SWOT strength is not proof of production readiness.

### Ikigai fit

| Dimension | Score / 5 | Evidence |
|---|---:|---|
| Love | 3 | Existing language workflows add review burden. (Platform spec.) |
| Good at | 4 | Hub already has i18n infrastructure. (Repo.) |
| World needs | 5 | Global learners need local times/language. (Request.) |
| Paid for | 3 | Localization may improve participation; uplift unmeasured. |

Overlaps: **Passion** = Love + Good at (3.5/5); **Mission** = Love + World needs (4.0/5); **Vocation** = World needs + Paid for (4.0/5); **Profession** = Good at + Paid for (3.5/5).

**Verdict:** Fit with mitigation — keep scope to the recommended tier and close its experiment before production.

### DARE record

**D — Decompose (no evaluation):** `Canonical instant → cohort timezone (IST) → participant timezone display → locale strings → reviewed language pack → fallback.`

**A — Audit assumptions, load-bearing first:**

1. **Cohort schedule remains canonical in IST** — tag: **fact**. Evidence: `HACKATHON_MODULES_SPEC.md` and verified cohort schedule. Eliminate it: requires owner decision; invert it: persist one event timezone and convert consistently.
2. **All six Hub locales are approved for this event** — tag: **unknown**. Evidence: platform D7 requires speaker review and English fallback; no engine pack approved. Eliminate it: English-only pilot; invert it: locale not enabled until review.
3. **Daily i18n cron excludes unpublished engine text** — tag: **unknown**. Evidence: `vercel.json` runs `/api/cron/i18n-fill`; no exemption verified. Eliminate it: no generated strings; invert it: implement exclusion before engine UI.

**R — Recombine only surviving blocks:**

1. **CHEAPEST:** use `Existing English strings and schedule fields`; rejects convention: `Convention global product must launch with translated content`; biggest failure: `Comprehension and time-zone errors`.
2. **MEDIUM:** use `Existing locales, speaker approval flags, timezone libraries`; rejects convention: `Convention every locale can be auto-translated`; biggest failure: `Translation quality and cron exclusion`.
3. **LARGE:** use `Translation management, human linguistic review, support`; rejects convention: `Convention raw model translation is sufficient`; biggest failure: `Term consistency, data sharing and accessibility`.

**E — Cheapest, fastest experiment for each option:**

- Cheapest: Test five zones incl DST/date-line using 20 testers; rule out if any release instant differs; keep alive if all display same instant and English clear; learn region needs; revisit locale block if fail.
- Medium: Test each locale against approved strings and time conversion; rule out if unreviewed translation appears; keep alive if six language packs pass; learn reviewer load; revisit translation gate if fail.
- Large: Review 100 domain strings/language with native speakers; rule out if critical ambiguity remains; keep alive if QA threshold met; learn cost/language; revisit language scope if fail.
- If all fail, revisit `Existing locales, speaker approval flags, timezone libraries` and re-run D/A without assuming the usual architecture.

**Reversibility:** Move to full localization vendor/workflow when volume justifies translation ops; keep English fallback. Reversal effort is estimated at 1–5 days for small tiers, 5–15 days for medium, and 15–40 days for large because of data contracts, migrations and operational dependencies; verify before committing data formats.

---

## Portfolio-level decision status

The recommendations above are architecture proposals, not production approval. Existing platform decisions D1–D8 and RT-1..18 remain controlling. The cheapest safe course is a manual/template six-week pilot, existing same-tenant verified adults, no AI grading, no server-side file upload, existing ranks, and read-time schedule eligibility. Phase 2 adds generation only after shared orchestration, P0 gateway, source publication, budget enforcement, AV sandbox and Reviewer gates pass. Phase 3 AI grading remains separately disabled pending provider, data-use and fairness decisions.

## Diagram: Recommended component dependency map

### Mermaid

```mermaid
flowchart LR
  UI[Hub UI] --> Domain[Hub domain layer]
  Domain --> Store[(Neon Postgres)]
  Domain --> Orchestrator[Shared LangGraph - gated]
  Orchestrator --> Policy[AI governance + gateway]
  Policy --> Provider[Approved provider]
  Domain --> Redis[Invite limiter]
  Domain --> Mail[Notification adapter]
  Parser[Isolated parser - gated] --> Orchestrator
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" version="24.7.17" type="device"><diagram id="hce-components" name="Recommended component dependency map"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="u" value="Hub UI" vertex="1" parent="1"><mxGeometry x="20" y="20" width="120" height="50" as="geometry"/></mxCell><mxCell id="d" value="Domain layer" vertex="1" parent="1"><mxGeometry x="180" y="20" width="140" height="50" as="geometry"/></mxCell><mxCell id="db" value="Neon Postgres" vertex="1" parent="1"><mxGeometry x="370" y="20" width="150" height="50" as="geometry"/></mxCell><mxCell id="o" value="Shared LangGraph (gated)" vertex="1" parent="1"><mxGeometry x="180" y="130" width="180" height="50" as="geometry"/></mxCell><mxCell id="p" value="Governance + gateway" vertex="1" parent="1"><mxGeometry x="400" y="130" width="160" height="50" as="geometry"/></mxCell><mxCell id="m" value="Approved provider" vertex="1" parent="1"><mxGeometry x="600" y="130" width="150" height="50" as="geometry"/></mxCell><mxCell id="r" value="Redis limiter" vertex="1" parent="1"><mxGeometry x="20" y="240" width="140" height="50" as="geometry"/></mxCell><mxCell id="e1" edge="1" parent="1" source="u" target="d"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="e2" edge="1" parent="1" source="d" target="db"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="e3" edge="1" parent="1" source="d" target="o"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="e4" edge="1" parent="1" source="o" target="p"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="e5" edge="1" parent="1" source="p" target="m"><mxGeometry relative="1" as="geometry"/></mxCell><mxCell id="e6" edge="1" parent="1" source="d" target="r"><mxGeometry relative="1" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>
```

## 10/10 checklist

- Checked: all requested component families have three tiers, cost/effort/gains/losses, SWOT, Ikigai, DARE experiments and reversibility.
- Checked: DARE is the verified Sandeep Swadia framework; repository source and prior learner DARE mnemonic distinguished.
- Not checked: vendor quotes beyond extracted Vercel/Upstash figures; live Hub plan limits; actual user volume, conversion, provider token mix; experiments listed have not been run.
- Open questions: participant cap, target regions, model/provider, actual monthly budget and runtime spike results.
- Decisions asked: select pilot outcome, language/region and price cap; accept shared LangGraph platform decision after P0 evidence; approve or defer later federation and AI grading.

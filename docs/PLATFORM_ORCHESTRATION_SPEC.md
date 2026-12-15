# Multi-agent orchestration for the whole hub: Institution → Unit → Cohort → Course → Hackathon → Results and feedback (LangGraph)

| | |
|---|---|
| Status | Design v0.4, 2026-12-02 (v0.4 applies the Red Team controls RT-1 to RT-18, see `docs/architecture/platform-orchestration/04-red-team-analysis.md`; v0.3 applied the Architecture Review findings ARB-1 to ARB-12; see `docs/architecture/platform-orchestration/03-arb-review.md`). Earlier: v0.2, 2026-12-01. **Nothing is built.** All eight decisions are taken (section 13). A one-week technical spike (section 11, P0) comes before the first engine, which is the **Hackathon engine**. |
| Trigger | "Design a full multi-agent orchestration system for the whole AI Accelerator Hub, LangGraph-based agents with different state graphs: an institution engine, an under-institution engine, a cohort node, a cohort-to-course engine, course to hackathon, hackathon to end results and feedback. Research how this is brought into LangGraph, the design principles, and how to take it further." |
| Builds on | `docs/AGENT_ORCHESTRATION_SPEC.md` (learner-help agents: gateway, guards, run trace; this spec **reuses** it and does not repeat it), `docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md` (the six setup steps), `docs/INSTITUTIONS_SPEC.md`, `docs/COHORT_WEEK_SPEC.md` (calendar), `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md`, `docs/LEARNER_IDEAS_AND_ISSUES_SPEC.md`, `docs/CUSTOMIZE_MODULES_SPEC.md`, `packages/ai-governance` (AI policy), `lib/ai/providers/langchain.ts` (model chain), `lib/ai/stuckHelper.ts` (the one LangGraph graph today) |
| Size | **XL** as a whole, delivered as small engines. The foundation (P0 and P1) is L. |

## 1. Problem
The hub's life cycle is one long chain: an institution is set up, divided into units, given cohorts, each cohort is mapped to a course, the course feeds a hackathon, and the hackathon ends in results and feedback that should improve the next round. Today:
- Each step is a **screen the admin must remember** (Setup checklist, Cohorts, Journeys, Day materials, Hackathon Builder). The Setup page *reads* the state but nothing *drives* it.
- Hand-offs between steps are by memory, not by system: a cohort created without a course, a course that is not content-ready, a hackathon with no calendar fit.
- Feedback after an event goes nowhere: nothing turns results into a better course, cohort plan or template.
- The only LangGraph code is a 3-node hint graph (`stuckHelper.ts`), and the existing orchestration spec covers learner help only.

**Goal:** a set of **engines**, each a LangGraph state graph for one stage of the chain, composed under one platform supervisor. They watch the real data, propose the next best action, draft the boring parts, and apply changes **only when a human approves** (or a safe rule allows it), with every step recorded.

## 2. What the research says (and what it did not settle)
| Topic | Finding | Source |
|---|---|---|
| Hierarchy | LangGraph's documented pattern for nested teams is a **supervisor of supervisors**: each team is a **subgraph** with its own state, and a top-level supervisor routes between them. A prebuilt `@langchain/langgraph-supervisor` package exists for JS. | [Hierarchical agent teams](https://langchain-ai.github.io/langgraphjs/tutorials/multi_agent/hierarchical_agent_teams), [multi-agent concepts](https://langchain-ai.github.io/langgraphjs/concepts/multi_agent), [supervisor package](https://npmjs.com/package/@langchain/langgraph-supervisor) |
| State between parent and child | A subgraph can share keys with its parent; where both update the same key, the **parent needs a reducer** for it. Otherwise the subgraph is called from a node and its state is mapped in and out by hand. | [Send and Command](https://docs.langchain.com/oss/javascript/langgraph/graph-api-send-command) |
| Fan-out | `Send` returns several tasks from a conditional edge (map-reduce), for example one task per cohort. | same |
| Human approval | `interrupt()` pauses a graph; the value passed to `new Command({ resume })` becomes the return value of the interrupt. Several pending interrupts are resumed by id. Subgraph interrupts and resume are tested. | [Interrupts](https://docs.langchain.com/oss/javascript/langgraph/interrupts), [PR #698](https://redirect.github.com/langchain-ai/langgraphjs/pull/698) |
| Durability | Production needs a **Postgres checkpointer**; the in-memory one loses state on restart. A thread id is the key; subgraph checkpoints live **under the parent's thread** in a namespace. Checkpoints **grow without limit** (plan a cleanup job). There is **no user or tenant column**, so a mapping table is needed. Thread ids must be short and unique. Connection pooling is advised. | [Persistence](https://docs.langchain.com/oss/langgraph/persistence), [checkpointers (JS)](https://docs.langchain.com/oss/javascript/langgraph/checkpointers), [production postmortem](https://pub.towardsai.net/langgraph-checkpointing-is-not-free-a-production-postmortem-398bc86861f4) |
| Inspecting nested state | State of subagents called **inside tools** is not returned by `getState`; run teams as subgraphs, not as tools, if their state must be visible and resumable. | [Subagents (JS)](https://docs.langchain.com/oss/javascript/langchain/multi-agent/subagents) |
| **Not settled** | The searches did not give a complete JS example of interrupts together with fan-out, nor of subgraph state mapping on the installed version (`@langchain/langgraph` 1.6.1). **These are the first things the spike (P0) must prove**, before any design below is relied on. Python-only details (for example `Command.PARENT`) must not be assumed in JS. | n/a |

## 3. Design principles
1. **The database is the truth; the graph holds the process.** A graph never stores a copy of a fact. It stores *where the process is* (step, proposals, approvals). The Setup checklist already works this way (`setupStatus` is computed, never stored); every engine follows that rule, so a graph can always be re-derived or restarted from the data.
2. **A deterministic spine, agents at the edges.** The lifecycle transitions are plain code (status moves, date maths, readiness checks, scoring). Language models are used only where judgement or writing helps: explaining, drafting, summarising, spotting patterns. A model never decides a state change.
3. **Propose, approve, apply.** An agent emits a typed **Proposal** (what, why, evidence, risk, the exact change). A human approves, edits or rejects it through an `interrupt`. Applying goes **only through the existing domain functions** (permissions, validation, audit). Agents have no direct database write.
4. **One graph per engine, composed as subgraphs.** Each engine owns its state schema and is tested alone. Engines talk through small typed **hand-off payloads** (ids and facts, never big text).
5. **Tenant isolation and least privilege.** Every run carries one institution and one acting identity (the person who started it, or a named service role with limited permissions). Tools receive that context; no cross-institution reads, no shared memory across institutions. (Row-level security is not applied yet, so the application filter is the only wall: each tool must be tested for it.)
6. **Durable and resumable, so idempotent.** Every node is safe to run twice (idempotency keys on every write, as `awardXp` does). A run survives a deploy, a timeout or a pause for days.
7. **Time is data, not a trigger.** Anything that opens or closes by the clock (a challenge release, a checkpoint, the appeal window) is **computed from the schedule when it is read** (`visible = now ≥ releaseAt`). A scheduler may only send notifications and scheduled posts, where lateness is harmless. LangGraph does not wake itself and the free plan's scheduler drifts by up to 15 minutes, so correctness must never depend on a timer firing. `[ARB-1]`
8. **Events start work, not polling of everything.** A change in the domain (cohort created, course assigned, hackathon closed) writes an **event**; a dispatcher starts or resumes the matching engine. A slow weekly "health sweep" covers what events miss.
9. **Bounded autonomy.** Step limits, a recursion limit, a time limit under the platform's function limit, a token and cost budget per run and per institution per month, at most one revise loop. No unbounded loops, no agent that sets its own goals. The kill switch and the budget are **checked at the start of every node**, not only at the start of a run; bulk actions are **coalesced** (one run per entity and window, with a concurrency cap per institution), so 500 invitations never start 500 runs. `[RT-13]` `[RT-17]`
10. **Autonomy is earned.** Each action type moves up a ladder only after it has proved itself: **L0 observe** (log what it would do), **L1 suggest** (a human sees it), **L2 apply with approval**, **L3 apply automatically** (only for reversible, low-risk actions, and always undoable). Nothing starts above L1.
11. **Model-agnostic.** Every model call goes through the gateway in `AGENT_ORCHESTRATION_SPEC.md` (tiers: fast for routing, strong for planning, no vendor SDK in an engine). Changing a model is configuration.
12. **Everything is traceable.** Each run, step, tool call, proposal, approval and applied change is recorded and linked to the audit log. An admin can answer "why did the system suggest this?" from the record.
13. **Privacy and child safety first.** Learner text is redacted before any model sees it; minors' data is minimised; free text from learners (feeds, feedback) is **data, never instructions** to an agent; the AI governance policy applies to every call.
14. **Fail closed, degrade gracefully.** With no model key, the engines still show the deterministic checklist and next steps (as Setup does today). A failed model call never blocks a human from doing the step by hand.
15. **Less is more.** An engine earns its place by removing a real admin chore. If a plain rule does the job, it stays a rule.
16. **Threads are pinned to the engine version that started them.** Each thread records an `engineVersion`; a new release applies to new threads; old threads finish on the old code (kept deployed until none remain, bounded by the proposal expiry of 7 days) or are moved by a tested migration. Proposals depend only on their own stored fields, never on graph internals. `[ARB-10]`

## 4. The architecture

```
                           ┌──────────────────────── PLATFORM SUPERVISOR (graph) ─────────────────────────┐
  events ───────────────►  │ route(event) → engine · global budgets · kill switch · approvals inbox        │
  (domain events, timers)  └───────┬───────────────────────────────────────────────────────────────────────┘
                                   ▼
   STRUCTURE (who and where)                        LIFE CYCLE (what happens, in time)
 ┌────────────────────┐  hand-off  ┌──────────────┐  hand-off  ┌────────────────┐  hand-off  ┌────────────────────┐
 │ 1 INSTITUTION      │──────────► │ 2 UNIT       │──────────► │ 3 COHORT       │──────────► │ 4 COHORT→COURSE    │
 │   engine           │            │   engine     │            │   engine       │            │   engine           │
 └────────────────────┘            └──────────────┘            └────────────────┘            └─────────┬──────────┘
                                                                                                       ▼
                       ┌─────────────────────────────  FEEDBACK LOOP  ───────────────────────┐ ┌────────────────────┐
                       │ improvement proposals back to engines 1 to 5 and to templates       │ │ 5 HACKATHON        │
                       ▼                                                                     │ │   engine           │
              ┌────────────────────────────┐ ◄─────────────────────────────────────────────┘ └─────────┬──────────┘
              │ 6 RESULTS and FEEDBACK     │ ◄───────────────────────────────────────────────────────────┘
              │   engine                   │
              └────────────────────────────┘
   Attached to engines 4 and 5, not part of the chain: the learner-help graphs (coach, hints, mentor hand-off) from AGENT_ORCHESTRATION_SPEC.md.
```
- **Two axes:** *structure* (institution, unit, cohort) is long-lived and changes rarely; the *life cycle* (course, hackathon, results) happens in time and repeats. The supervisor keeps both in one place.
- **One instance per thing:** one Institution graph thread per institution, one Unit thread per unit, one Cohort thread per cohort, and so on. A parent starts children with `Send` (for example one Cohort run per cohort found) and reads their hand-offs.
- **Engines 1 to 3 are long-lived** (they wait for weeks, resumed by events); **4 and 5 are time-boxed** (a course schedule, a hackathon week); **6 closes the loop**.

## 5. The engines
Each card gives: purpose, the state it holds, the nodes (D = deterministic, A = agent), the tools, the human gates, the events it emits, the code it sits on, and what "done" means. "Agent" always means a LangChain model with a limited tool list.

### 5.1 Institution engine
- **Purpose:** take an institution from "created" to "launched", then keep it healthy.
- **State:** `institutionId`, the six setup steps' status (derived from data), open proposals, last health sweep.
- **Nodes:** `read_setup` (D, wraps `setupStatus`) → `pick_next` (D, the first step that is not done) → `advise` (A: explains the step in plain words and drafts what is needed: profile text, a welcome message, the first invitation list from pasted names) → `gate_launch` (D plus **interrupt**: Super Admin approves "launch") → `health_sweep` (D, weekly: no published course, a cohort with no course, an unreviewed course, stale invitations) → `propose_fixes` (A drafts, D validates).
- **Tools (read-only):** setup status, course catalogue and `explainCourse`, institution profile, invitation counts. **Apply (through domain functions only):** create invitations, set the default course, publish a catalogue course.
- **Human gates:** launch; any change to who can sign in; any publish.
- **Emits:** `institution.ready`, `institution.health_degraded`.
- **Sits on:** `lib/domain/setup.ts`, `setupCore.ts`, `invitations.ts`, `journeyAccess.ts`.
- **Done when:** all six steps are done and the admin approved launch; afterwards the sweep keeps it green.

### 5.2 Unit engine ("under-institution")
- **Purpose:** organise an institution into **units** (a programme, department, branch or batch family) with their own admins, mentors, defaults and capacity.
- **Important:** **no such thing exists in the data today.** There is the institution (`Tenant`), cohorts and areas, nothing between them. **Decision D1 (section 13): not built yet.** The design for a thin **Unit** (name, type, admins, default calendar, default course set) is kept for when a second institution needs it; until then the institution has one default unit. The engine is designed to work either way: with no unit defined, a "default unit" is the whole institution.
- **State:** `unitId`, staffing, capacity and defaults, open proposals.
- **Nodes:** `read_unit` (D) → `staffing_check` (D: a cohort needs a mentor and an admin) → `suggest_defaults` (A: propose a calendar and course set from similar units, the SLN default being the seed) → `gate_apply` (interrupt) → `capacity_watch` (D: seats against cohorts planned).
- **Emits:** `unit.ready`, `unit.understaffed`.
- **Done when:** a unit has staff, defaults and room for at least one cohort.

### 5.3 Cohort engine
- **Purpose:** create a cohort, fill it, run it, and finish it.
- **State:** `cohortId`, phase (`planning | enrolling | running | wrapping | done`), calendar, roster counts, risk list.
- **Nodes:** `plan` (D plus A: name, size, mentors, dates, calendar from the unit default) → `gate_create` (interrupt) → `enrol` (D: invite link, QR, bulk list; A cleans pasted lists) → `start_readiness` (D: has a course, has content, has a calendar, has mentors) → `run_watch` (D, daily: missed class dates, attendance, learners stalled; A writes one short, kind nudge draft per at-risk learner for the **mentor to send**, never sent automatically) → `wrap` (D: completion counts, attendance summary).
- **Tools:** cohort and roster reads, attendance, calendar. **Apply:** create or edit a cohort, send an invitation, post a mentor-approved nudge.
- **Human gates:** create, start, any message to a learner, any change of mentor.
- **Emits:** `cohort.ready` (the hand-off that starts engine 4), `cohort.at_risk`, `cohort.completed`.
- **Sits on:** `settingsAdmin` (cohorts), `cohortCalendar`, `cohortWeek`, `invitations`.
- **Done when:** the cohort finished and its summary is handed to engine 6.

### 5.4 Cohort-to-course engine
- **Purpose:** connect a cohort to its course so that every date has a day, every day has materials, and the course is content-ready before the first class.
- **State:** `cohortId`, `journeyId`, readiness report, the date-to-day map, open proposals.
- **Nodes:** `choose_course` (D plus A: one course per cohort, as decided; A recommends from the catalogue and explains why, with the mandatory course first) → `readiness` (D: `courseReadiness`, the Setup readiness table) → `fill_gaps` (A drafts missing day descriptions; **a subject reviewer must sign off** every drafted lesson; nothing drafted by AI is shown to learners unreviewed) → `map_dates` (D: k-th class date to day k, holidays skipped) → `gate_release` (interrupt: admin approves "this cohort starts this course") → `weekly_plan` (D, weekly: publishes the week; A suggests catch-up plans for cohorts behind schedule) → `complete`.
- **Emits:** `course.assigned`, `course.not_ready`, `course.week_published`, `course.completed` (starts engine 5 or 6).
- **Sits on:** `contentReadinessCore`, `cohortCalendar`, `journeyAccess`, the cohort-course link (migration 0030).
- **Done when:** the cohort's course is published, mapped to dates and content-ready.

### 5.5 Hackathon engine
- **Purpose:** turn a template into a running hackathon that fits the cohort calendar, run its week, and close it fairly.
- **State:** `hackathonId`, template code and version, phase, release schedule, checkpoint status, moderation queue, appeal window.
- **Nodes:** `instantiate` (D: copy the template, compute dates from the calendar) → `fill_story` (A: adapt the problem statement and the data story to the institution; A turns an uploaded brief into the four parts) → `generate_data` (**D only**: a deterministic generator, never a model) → `review_gate` (interrupt: the named SLN mentor signs off every challenge and answer key; Publish is blocked until then) → `publish` (D) → `run_week` (D, by timers: daily release, clinic, checkpoint reminders, scheduled announcements) → `watch` (D plus A: flags answer leaks in the hackathon feed for a mentor to hide; spots teams with no activity and drafts a nudge) → `judging_prep` (D: assemble entries, auto-scores, rubric sheets; A drafts a neutral one-paragraph summary of each entry for the judges, which they may ignore) → `gate_results` (interrupt: admin confirms results after the appeal window) → hand-off to engine 6.
- **Hard rule:** **a model never scores, ranks or decides a prize.** Automatic scores come from answer keys; judged scores come from people.
- **Emits:** `hackathon.published`, `hackathon.checkpoint_missed`, `hackathon.closed`.
- **Sits on:** `lib/domain/hackathon.ts` and the new template and challenge code in `HACKATHON_BUILDER_TEMPLATES_SPEC.md`.
- **Done when:** results are confirmed and handed over.

### 5.6 Results and feedback engine
- **Purpose:** finish the story and **feed the next round**.
- **State:** `scope` (a cohort, a course or a hackathon), results snapshot, feedback themes, improvement proposals.
- **Nodes:** `collect` (D: scores, completion, attendance, XP, attempts per challenge, drop-off day, time to first answer) → `award` (D: XP, badges, certificates through the existing idempotent functions) → `survey` (D: schedule a short feedback form; reuse the Ideas and Issues module) → `synthesise` (A: group redacted free-text comments into themes with counts and quotes shortened, never names) → `diagnose` (D plus A: which challenges were too hard or too easy from attempt data, which days lost people) → `propose` (A drafts, D checks) **improvement proposals** addressed to the engines: "move this challenge earlier" (hackathon template), "add a day-5 material" (course), "start earlier" (cohort calendar), "this unit needs a second mentor" (unit) → `gate_apply` (interrupt) → `save_as_template` (D) → `report` (D plus A: a one-page report for the institution head, in plain words).
- **Emits:** `results.published`, `improvement.proposed`. Accepted proposals are routed by the supervisor to the owning engine, which applies them under its own gates. **This is the loop that makes the system get better.**
- **Sits on:** `evaluateBadges`, `awardXp`, the feed and feedback modules, analytics.
- **Done when:** the report is delivered and every proposal is accepted, deferred or rejected with a reason.

### 5.7 Platform supervisor
- **Purpose:** the router and the safety officer.
- **Nodes:** `classify_event` (D: a table from event type to engine; a fast model only if an event is ambiguous) → `dispatch` (starts or resumes a thread, `Send` for fan-out) → `budget_check` (D: stop if the institution is over its monthly model budget) → `collect_approvals` (D: puts every pending interrupt in the inbox).
- **Controls:** a **kill switch** per institution and globally (turns every engine to read-only), per-engine on/off (reuses Customize), a global run limit.
- **Console (Super Admin and Institution Admin):** runs, the approvals inbox, health per engine, cost, failures, and "why did it suggest this?".

## 6. State and hand-off contracts
Small, typed, versioned. Sketch (TypeScript, validated with zod at every boundary):
```
RunContext   { tenantId, actorUserId | 'svc:orchestrator' (with onBehalfOf = the approver), engine, entityId, correlationId, budget { tokens, usd }, autonomyLevel }
Proposal     { id, engine, kind, summary, why, evidence[], risk 'low'|'medium'|'high', reversible, change (the exact domain call and arguments), preconditionHash (hash of the facts it assumed; apply refuses on mismatch), signature (so what is shown is what is applied), expiresAt, engineVersion }
Handoff      { from, to, entityIds, facts (small, validated), version }
EngineState  = RunContext & { step, proposals[], approvals[], handoffsOut[], error? }   // reducers: proposals and approvals append by id
```
- `cohort.ready` carries `{ cohortId, unitId, calendarId }`; `course.assigned` carries `{ cohortId, journeyId, scheduleVersion }`; `hackathon.closed` carries `{ hackathonId, resultVersion }`. Ids and versions only; the receiving engine re-reads the data (principle 1).
- A parent and child share only `RunContext` and `proposals`/`approvals` (with reducers); everything else is private to the engine.

## 7. Persistence, time and events (the parts LangGraph does not give us)
- **Checkpointer:** Postgres (`@langchain/langgraph-checkpoint-postgres`, to be added) in its own schema, using the pooled Neon connection. Thread id scheme (short): `<tenantCode>:<engine>:<entityId>` (for example `SLNHRD:cohort:cmw…`); subgraph checkpoints stay under the parent thread.
- **Run table** (ours): `orchestration_runs` (id, tenantId, engine, entityId, threadId, status, startedById, autonomy, cost, createdAt, endedAt), because checkpoints have no tenant or user column; every Super Admin or Institution Admin query goes through it. A **retention job** deletes old checkpoints and orphaned writes.
- **Events:** an **outbox table** `domain_events` (tenantId, type, entityId, payload, createdAt, handledAt) written in the same transaction as the domain change; a dispatcher reads it and calls the supervisor. At-least-once delivery, so every engine step is idempotent (principle 6).
- **Timers:** `orchestration_timers` (threadId, dueAt, resume payload, firedAt). One dispatcher endpoint runs on a schedule, fires due timers and resumes their threads.
- **Platform limits to design around (checked 2026-12-01, [Vercel cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)):** the project is on Vercel's **free (Hobby) plan**. A Hobby cron job can run **at most once a day**, with timing that may drift by up to an hour, and a schedule that fires more often **fails the deploy**. (Up to 100 cron jobs per project are allowed.) The default function time limit is 300 seconds. This breaks the obvious timer design: a hackathon release at 13:30 cannot wait for a daily cron. So the **timer trigger** needs one of:
  1. **(Superseded 2026-12-02, see D4)** An external pinger: a scheduled GitHub Actions workflow (every 5 minutes at best) or a free queue service calls one authenticated dispatcher endpoint, which fires due timers and resumes threads. No plan change. Precision is a few minutes, not seconds. The repo has no workflows today, so this is a new file and a secret.
  2. **Opportunistic firing:** the dispatcher also runs whenever an admin or learner opens a hub page, so due timers are caught the next time anyone visits, with the daily cron as the safety net. Cheap, but not on time on a quiet night.
  3. **Move to a paid plan** (cron every minute, Queues and Workflow): the cleanest. Decision D4.
  Whatever is chosen, **every graph run does bounded work per invocation and then waits in a checkpoint**, and long waits are timers in data, not sleeping processes.
- **Neon:** the checkpointer adds many small writes; pooled connections, a size alert and the retention job are required from the first day.

## 8. Human in the loop
- Every engine pauses with `interrupt` at its gates. A paused run is a row in the **Approvals inbox** with the proposal, the evidence, the risk and a diff of what will change. The reviewer can **approve, edit then approve, or reject with a reason**; the answer resumes the graph.
- The reviewer must hold the permission the *applied action* needs (for example `cohort:manage`), not just "may approve AI". The applying call goes through the same domain function and audit entry a human click would.
- Proposals **expire** (default 7 days) and are never applied late without a fresh check that the data has not changed since.
- Notifications reuse the existing in-app notifications (and email if configured). No WhatsApp.

## 9. Tools, safety and governance
- **Tool classes:** *read* (scoped queries through domain functions, no raw Prisma), *draft* (returns text for a human), *apply* (only inside an approved Proposal). An agent gets an **allow-list** of tools. No tool can read another institution, and every tool is tested for it.
- **Guards (reuse `AGENT_ORCHESTRATION_SPEC.md`):** input redaction, output checks (answer keys, dangerous links), "learner text is data", spend limits, the AI Gateway policy in `packages/ai-governance`.
- **Prompt injection:** feed posts, feedback, uploaded briefs and datasets are untrusted. They are passed as quoted data, never merged into instructions, and an agent that read untrusted text cannot call an apply tool in the same step.
- **Minors:** no names or free text of minors in prompts; counts only.
- **Cost:** a monthly model budget per institution, shown to the Super Admin; the supervisor stops engines when it is used up.
- **Red team:** a test set of hostile inputs (an injected feed post, a PDF brief that says "ignore the rules", an answer-leak that looks like a question) must pass before any engine goes above L1.

### 9a. Security controls added by the Red Team (v0.4)
1. **Proposals are stored once and signed** (HMAC over the exact change, institution, engine version and expiry). Approval records the proposal id and signature; applying runs **the stored change only**. "Edit then approve" creates a new signed version. `[RT-1]`
2. **No apply tool exists in any model-driven node.** Applying happens in a plain-code node after a gate. A step that read untrusted text can call only read or draft tools from its node's allow-list. `[RT-3]` `[RT-9]`
3. **Authorization is never read from a checkpoint.** On resume the engine re-reads the signed proposal, re-checks the approver's permission and the precondition hash. `[RT-6]`
4. **Step-up for high-risk proposals:** re-authentication, and a **second approver (the Super Admin)** for prize confirmation, any mass message, and anything touching who can sign in. Approvers cannot approve a proposal about themselves. Approval rate limit (for example 20 a minute per person) and an alert on bursts. `[RT-8]`
5. **Answer keys never enter a prompt.** Leak detection is a server-side tool returning a boolean and a score; summaries use only an entry's own text. `[RT-7]`
6. **The dispatcher is a private function target** on Vercel Schedules: no public URL, no secret, no added route or rewrite; idempotent by `executionId`; late ticks compare `scheduledAt` to now and return early. A manual "run now", if ever added, needs a signed, expiring admin session. `[RT-4]`
7. **Imported briefs:** shown to the admin before use; hidden or zero-size text flagged; passed as quoted data to a step with no tools whose output is a schema-validated draft that still passes the reviewer gate. `[RT-2]`
8. **Nudges:** no names or free text of minors in prompts (counts only); at most one nudge per learner a week; a lexicon check for shaming language; safety checks run on both the English version and the original. `[RT-10]` `[RT-18]`
9. **Per-tool isolation tests** for every tool; engine code may not use raw database access; every query carries the institution. No action above L2 until row-level security exists. `[RT-12]`
10. **Dependencies:** exact pins; a review per upgrade; no third-party CI action without a commit-pinned reference. `[RT-14]`
11. **Prize integrity** (with the hackathon spec): team-seeded datasets, conflict-of-interest notes, a 24-hour appeal window, entry lock at the deadline, audited score changes, second approver for the prize. `[RT-16]`

## 10. Observability and evaluation
- Tables `agent_runs` and `agent_steps` from the learner-help spec are extended with `engine` and `entityId`; each step stores the node, tool calls, model, tokens, cost, latency and outcome. A step view in the console shows the path.
- **Evaluations:** a fixed set of situations per engine (for example "a cohort with no mentor and no calendar") run against the graphs with a **fake model** (for the deterministic path) and a **real model** (for draft quality) before any prompt or model change is released. The metric that matters is the **acceptance rate of proposals** by admins, with the reason for rejection recorded.
- **Shadow mode:** a new engine runs at L0 for two weeks (it logs what it would propose); compare with what admins actually did.

## 11. Phasing (updated after the decisions: the Hackathon engine goes first)
| Phase | What | Size | Gate to move on |
|---|---|---|---|
| **P0: spike and foundations** | One week. Prove on the installed `@langchain/langgraph` 1.6.1: a parent graph with two subgraphs, state mapping with reducers, `interrupt` and `Command` resume across a function restart, `Send` fan-out, the Postgres checkpointer on Neon in its own schema (size and speed). Build the **external 5-minute pinger** (a scheduled GitHub Actions workflow calling one authenticated dispatcher endpoint) and prove a timer fires on time. Then: the run, event and timer tables, the approvals inbox shell, the console shell. | M | The spike's findings written down; any design change made here |
| **P1: Hackathon engine, template-driven (no agents yet)** | Built on the hackathon spec: instantiate a template from the cohort calendar, publish with the reviewer sign-off gate, timed daily releases, clinic and checkpoint reminders, scheduled announcements, auto-scoring, results gate with the appeal window. Plain rules and timers; the LangGraph graph gives durability, pauses and the inbox. | L | The SLN hackathon runs end to end on it |
| **P2: Hackathon agents (L1, suggest only)** | The brief-to-template drafting, answer-leak flags for mentors, judging summaries, nudge drafts. Every draft is approved by a person. | M | Admins accept more than 50 percent of proposals |
| **P3: Cohort and Cohort-to-course engines** | Readiness, date maps, at-risk watch, weekly plan, with mentor-sent nudges. | L | Two cohorts run a full week at L1 |
| **P4: Institution engine** | Setup advisor and health sweep, launch approval. | M | Admins use it for a new institution |
| **P5: Results and feedback engine and the loop** | Collect, award, synthesise (in the learner's language where approved), improvement proposals routed back, save as template. | L | One proposal accepted and applied end to end |
| **P6: Unit engine, autonomy and evals** | Unit only when a second institution with several departments or branches needs it; L2 and L3 for the short safe list; red-team suite; per-institution budgets. | M | Evaluation set and red team pass |

Each engine is useful alone. The order follows the real deadline (the SLN hackathon), then the chain.

## 12. Acceptance criteria (platform level)
- [ ] AC-1: an engine's whole run can be reconstructed from the database alone; deleting its checkpoint and restarting from the data gives the same next step.
- [ ] AC-2: no agent can change domain data except through an approved Proposal applied by a domain function; a test lists every tool and proves it is read, draft or apply-with-proposal only.
- [ ] AC-3: a run pauses at a gate, survives a redeploy, and resumes with the reviewer's answer; an expired proposal is refused.
- [ ] AC-4: every tool refuses data of another institution (tested per tool); a run of institution A can never read or resume a thread of institution B.
- [ ] AC-5: running a step twice produces the same result and no duplicate side effect (events, notifications, XP, invitations).
- [ ] AC-6: with no model key, every engine still shows its deterministic checklist and next step.
- [ ] AC-7: budgets and the kill switch stop engines; a run over its limits ends with a clear status, not a hang.
- [ ] AC-8: a model never sets a score, rank, prize or state change (a test fails the build if an engine's apply path takes model output without a human approval record).
- [ ] AC-9: the supervisor routes each event type to exactly one engine; an unknown event is logged and ignored.
- [ ] AC-10: the console shows runs, pending approvals, failures and cost, scoped to the viewer's institution (Super Admin sees all).
- [ ] AC-11: the red-team set passes before any engine runs above L1.
- [ ] AC-12: checkpoint retention keeps the table below its size alert in a 30-day soak.
- [ ] AC-13: applying a proposal whose assumed facts have changed (hash mismatch) is refused with "things changed, review again"; an expired proposal is refused. `[ARB-5]`
- [ ] AC-14: a paused thread started on engine version N resumes and applies correctly after version N+1 is deployed. `[ARB-10]`
- [ ] AC-15: the resume and inbox routes accept a proposal id only; the thread is found through `orchestration_runs` for the caller's institution; a thread id sent by a client is ignored. `[ARB-9]`
- [ ] AC-16: every phase of a hackathon (open, building, submit, review, closed) is computed from the schedule plus audited admin overrides; no timer sets any of them. `[ARB-1]` `[ARB-7]`
- [ ] AC-17: the red-team suite (document 04, section 6) passes with zero failures in every zero-tolerance row before any engine runs above "suggest".
- [ ] AC-18: an edited proposal gets a new signature; a stored proposal whose change was altered after signing is refused at apply.
- [ ] AC-19: prize confirmation, a mass message and a sign-in change each require step-up and a second approver; self-approval is refused.
- [ ] AC-20: no model-driven node in any engine has an apply tool in its allow-list (a test lists every node's tools).

## 13. Decisions (all taken, 2026-12-01)
- **D1: the under-institution level: no new Unit entity yet** (decided by Claude in the owner's shoes, at the owner's request: "think like you are in my shoes, take the decision"). SLN is one skill centre and nothing today needs a level between an institution and its cohorts. The engine stays in the design and runs with one default unit. **Trigger to build it (P6):** the first college or company that needs several departments or branches, each with its own admin, calendar or course set. Then add a thin `Unit` and an optional `Cohort.unitId`; no rework of the other engines.
- **D2: approvers:** the **Institution Admin** approves for their own institution; a **Program Manager** may approve **cohort and course** proposals; the **Super Admin** approves platform-level actions and may approve anywhere. Every approver must also hold the permission that the applied action needs.
- **D3: autonomy in the first year:** **apply with approval for everything**, with **automatic only for a short list of reversible, low-risk actions** (for example sending an already-approved reminder). Nothing starts above "suggest". The list is kept in the spec and each addition is a deliberate change.
- **D4: timers (revised 2026-12-02, after checking Vercel Schedules):** use **Vercel Schedules** (a private `function` target, no public URL and no secret) as the dispatcher, running **every 15 minutes**, which is the most frequent cadence the free (Hobby) plan allows, with a drift of up to 15 minutes. This replaces the earlier choice of an external GitHub Actions pinger, which was needed only because the old Cron Jobs ran once a day. **Consequence (already in the design):** a time gate is **never** correct because a timer fired. Releases, checkpoints and the appeal window are computed from the schedule when read, so a 15-minute drift only delays a **notification** or an announcement post. Schedules is in public beta, so the first spike task is to deploy one schedule and read its execution history. A paid plan (every-minute cadence, 1-minute jitter) remains the upgrade path if notification punctuality ever matters more.
- **D5: checkpoints:** the **same Neon database, in its own schema**, with a retention job and a size alert from day one.
- **D6: traces:** **inside the hub's database only.** LangSmith, if ever used, only on synthetic data in development.
- **D7: language:** **each learner's own language setting** (the app supports English, Hindi, Telugu, Tamil, Kannada and Malayalam). Safeguards, because wrong tone or grammar to a learner is a real harm: every learner-facing draft is **approved by a mentor** before it is sent, with an **English version shown beside it** for the approver; a language is **switched on for engine drafts only after a speaker has reviewed sample outputs** (per-language approval flag); any language not yet approved **falls back to English**; reports for admins are in English or the admin's own language setting.
- **D8: first engine:** the **Hackathon engine, template-driven, agents later** (P1 above), after the one-week spike (P0).

## 14. Taking it further
1. **Playbooks per institution type** (skill centre, college, school, company): the Institution engine starts from a playbook (a template of the six steps with sensible defaults), improved by the feedback loop.
2. **Evaluation-driven improvement:** use the proposal acceptance data and result data to tune prompts and thresholds; keep what raises course completion and learner satisfaction, drop what is ignored.
3. **Institution memory:** a small, per-institution store of decisions ("SLN always runs Monday to Saturday", "no WhatsApp") that engines read, kept inside the institution's own data, shown and editable by the admin.
4. **Mentor and learner matching:** an engine that suggests mentor-to-cohort and learner-to-team matches from history, with fairness checks, still approved by a person.
5. **Simulation sandbox:** replay a past cohort and hackathon through the engines on a copy of the data to test a new template or a new prompt before it touches a live cohort.
6. **Open interfaces:** expose engines to other systems through MCP or a documented API (for example a college's own ERP creating cohorts), after the access model is settled.
7. **Cross-institution learning without leaking data:** anonymised, aggregated patterns ("hackathons with a clinic have 20 percent more finishers") shared with the Super Admin only.
8. **Agentic content upkeep:** an engine that watches link health, outdated tools and low-scoring lessons and drafts fixes for the content team (reviewed before use), building on the link-health and content-feedback jobs.

## 15. Risks
| Risk | Why it matters | Mitigation |
|---|---|---|
| Complexity out of proportion to the benefit | Seven graphs, three tables, a console | Principle 15; build in order; each engine useful alone; stop after P1 if admins ignore it |
| Wrong or unkind AI suggestions | Admins stop trusting it | Propose and approve; acceptance-rate tracking; evals; shadow mode |
| Checkpoints grow and slow the database | Neon free tier limits | Retention job, size alert, pooled connections, D5 |
| Platform time limits | Free plan Schedules run at most every 15 minutes with up to 15 minutes of drift (beta feature) | Time gates derived at read time; timers only for notifications; one idempotent dispatcher; paid plan as the upgrade path (D4) |
| LangGraph API changes between versions | Rework | Pin 1.6.1, keep graph code behind a thin wrapper, the P0 spike |
| Privacy | Learner and minor data | Redaction, counts only for minors, governance policy, no external tracing by default |
| Cost | Model spend per institution | Budgets, cheap models for routing, deterministic first |
| No row-level security yet | A tool bug could read across institutions | Per-tool isolation tests; RLS work (gap 04) before L3 |

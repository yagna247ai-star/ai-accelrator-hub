# Build plan: the orchestration spike (P0)

| | |
|---|---|
| Spec | `docs/PLATFORM_ORCHESTRATION_SPEC.md` v0.4 (section 11, P0) and `docs/architecture/platform-orchestration/` (ADR-001, 006, 007; conditions C-2 and C-5 in `03-arb-review.md`) |
| Purpose | **Replace assumptions with measurements** before any engine is built. The spike answers five questions and produces a written findings report. It writes **no production code** and ships **nothing**. |
| Time box | 5 working days, one person. If a question is not answered by the end of day 5, the answer is "unproven" and the design treats it as a risk. |
| Where the work lives | A branch `spike/orchestration`, folder `apps/web/spikes/orchestration/` (never imported by the app, never deployed from this branch). The only thing that merges is the findings report under `docs/architecture/platform-orchestration/`. |
| Rules | Branch from `enterprise-prod-readiness`. **No production database, no production data, no production secrets.** Never run `prisma db push`, `migrate reset`, `migrate dev` or a seed against production. Never deploy to production from the spike branch. |
| Marker | ⛔ means the step needs the owner's explicit OK (creating a paid or shared resource, a deploy, anything touching production). |

## 1. The five questions (the spike's exit criteria)
| # | Question | Pass means | Why it matters |
|---|---|---|---|
| Q1 | Does a parent graph with two child graphs, shared state keys and reducers work as designed on `@langchain/langgraph` 1.6.1? | State maps in and out correctly; a child update to a shared key merges through the parent's reducer | The whole supervisor-and-engines shape (ADR-002) |
| Q2 | Does `interrupt()` then `Command({ resume })` survive a **process restart**, including from inside a child graph, and with several pending interrupts? | A paused run resumes in a new process with the approver's answer; each pending interrupt resumes by its id | The approvals inbox (ADR-004, NFR-7) |
| Q3 | What does the Postgres checkpointer cost on **our** Neon setup: bytes per checkpoint, write latency from the Vercel region, connections used, growth per run? | Numbers that fit the budget in `05-nfr-analysis.md` §2.1 (about 20 KB per checkpoint, 8 per gated run, 3 connections) | ADR-007, NFR-12 |
| Q4 | Does **one Vercel Schedule** run on the free plan, at what cadence and drift, and does its history show every run? | A private function target runs every 15 minutes and `vercel schedules executions list` shows each run with its scheduled time | ADR-006, NFR-4, NFR-27 |
| Q5 | Is **Vercel Workflow** a better home for the durable pause-and-timer part than LangGraph plus a checkpointer? | A written comparison on one scenario with a clear recommendation | ADR-001 (the strongest rival, scored 390 against 430) |

Three extra checks run alongside (they are cheap and each has already bitten this project once):
- **Q6** The graph code **works when deployed**, not only locally (the Resources PDF bug on 2026-12-01 was a library file that file tracing missed).
- **Q7** A thread started on graph version 1 resumes after the graph is changed to version 2 (confirms ARB-10).
- **Q8** A model node using tool calling and structured output works through the existing provider chain with this graph version.

## 2. Preparation (day 0, before the clock starts)
| # | Task | Files or tools | Check |
|---|---|---|---|
| 0.1 | Create the branch and folder | `git switch -c spike/orchestration`; `apps/web/spikes/orchestration/` with its own `README.md` | the folder is excluded from the production build: add it to `exclude` in `tsconfig.json` on the spike branch only, so type checks and builds of the app are unaffected |
| 0.2 | A **disposable Postgres** for local work | `docker-compose.yml` already exists at the repo root: use its Postgres service; database name `spike` | `psql` connects; nothing points at production |
| 0.3 | ⛔ A **separate Neon project or branch with no learner data** for Q3 and Q6 | Neon console; copy its pooled and direct URLs into a local `.env.spike` (never committed, never the production URL) | the URL host differs from production; a query for `users` returns no rows |
| 0.4 | ⛔ Preview environment variables | In Vercel, set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` **for Preview only** to the spike database | **Important:** the project documentation says preview currently shares the production database (`docs/CI_CD_DEVSECOPS_SPEC.md` §4). Until these Preview-only variables are set, a preview deploy would read production. Do not deploy a preview before this is done and checked with `vercel env ls` |
| 0.5 | Pin and install | `@langchain/langgraph-checkpoint-postgres` at an exact version compatible with `@langchain/langgraph` 1.6.1; read its release notes first | `npm ls` shows one version of `@langchain/core` |
| 0.6 | Read | LangGraph JS docs on subgraphs, `Command`, `Send`, interrupts, persistence and checkpointers; `lib/ai/stuckHelper.ts` (the existing graph); `docs/AGENT_ORCHESTRATION_SPEC.md` §3.3, §3.7 | notes in the report's "reading" section |

## 3. Tasks by day
Each task has a **file**, a **check** (pass or fail, written down) and what it feeds in the report.

### Day 1: shapes and state (Q1, Q7 setup)
| # | Task | File | Check |
|---|---|---|---|
| 1.1 | A parent graph with a router node and two child graphs (a "cohort" stub and a "course" stub), each with its own state type | `spikes/orchestration/q1-hierarchy.ts` | a test sends an event and the right child runs |
| 1.2 | Shared keys and **reducers**: both parent and child append to `proposals` and `approvals` | same | the parent's merged state contains both lists, no overwrite, no duplicates |
| 1.3 | Map non-shared keys in and out by hand (call the child from a node) and compare with the shared-key approach | same | a short note: which is simpler and which is safer; **record the exact API that works on 1.6.1** |
| 1.4 | A hand-off payload (`Handoff`) from one child to another through the parent | same | the receiving child reads only ids and a version; it re-reads the data |
| 1.5 | Write the Q1 result | `spikes/orchestration/REPORT.md` | pass or fail with the API snippet that works |

### Day 2: pause and resume (Q2)
| # | Task | File | Check |
|---|---|---|---|
| 2.1 | Wire the Postgres checkpointer to the **local** disposable database | `q2-interrupt.ts` | the checkpoint tables are created in a separate schema (record how) |
| 2.2 | A graph with one gate: node A, `interrupt({ proposal })`, node B applies | same | running it returns an interrupt; the proposal is visible |
| 2.3 | **Restart test:** run to the interrupt, kill the process, start a new process, resume with `Command({ resume: { approve: true } })` | same | node B runs once with the approver's answer; the first process is gone |
| 2.4 | The same gate **inside a child graph** under the parent | same | resume from the parent thread reaches the child's interrupt |
| 2.5 | **Two pending interrupts** (two proposals at once), resumed by id in reverse order | same | each answer reaches the right interrupt |
| 2.6 | **Fan-out with `Send`:** one child run per cohort id (3 cohorts), each with a gate | same | three pending interrupts; resumed independently; results merge through the reducer |
| 2.7 | **Idempotency:** replay node B after a simulated crash between apply and checkpoint | same | with an idempotency key, the effect happens once |
| 2.8 | Write the Q2 result | `REPORT.md` | pass or fail for each of 2.3 to 2.7 |

### Day 3: the checkpointer on Neon and the model path (Q3, Q8)
| # | Task | File | Check |
|---|---|---|---|
| 3.1 | Repeat 2.3 against the ⛔ **spike Neon database** (pooled URL) | `q3-neon.ts` | works; record any pooler-specific problem (for example session features) |
| 3.2 | **Size:** 100 gated runs, then measure bytes per checkpoint, checkpoints per run, total table size | same | a table: median and largest checkpoint size; compare with the 20 KB assumption |
| 3.3 | **Durability modes:** find out whether the installed version lets a run checkpoint only at an interrupt (or at exit) instead of every step; measure size with and without | same | a yes or no with the option name, and the size reduction |
| 3.4 | **Speed:** time the write and read of a checkpoint from a function in the Vercel region used by the app (run inside a preview function in task 4.5, or measure from a laptop and mark that clearly) | same | p50 and p95 write time |
| 3.5 | **Connections:** cap the checkpointer's pool at 3, run 20 concurrent runs, watch connections used on Neon | same | no connection errors; record the number used |
| 3.6 | **Retention:** a delete job for threads older than N days, including orphaned writes; check the table shrinks | `q3-retention.ts` | rows and bytes before and after |
| 3.7 | **Q8:** a model node with a tool (a fake tool returning a fact) and a structured-output schema, through the existing provider chain in `lib/ai/providers/langchain.ts`; first with the scripted fake model, then one real call with a cheap model and a synthetic prompt | `q8-model-node.ts` | schema output parsed; tool call made once; fake-model test runs with no network |
| 3.8 | Write the Q3 and Q8 results | `REPORT.md` | numbers, not adjectives |

### Day 4: the platform (Q4, Q6, Q7)
| # | Task | File | Check |
|---|---|---|---|
| 4.1 | A **private function** that logs its `scheduledAt` and `executionId` using the Schedules library, wrapped as the skill describes | `spikes/orchestration/app/…` on the spike branch, plus a `schedules` entry in a spike-only `vercel.json` | `vercel build` shows the function under `.vercel/output/functions` and the schedule is accepted |
| 4.2 | ⛔ **Deploy a Preview** of the spike branch (after 0.4 is verified). Static schedules are **inactive in Preview** until enabled | `vercel deploy` (preview only) | the deployment is not production |
| 4.3 | ⛔ Enable the schedule for that branch for two hours: `vercel schedules enable <name> --git-branch spike/orchestration --for 2h` | CLI | the schedule shows as enabled |
| 4.4 | Watch the executions: `vercel schedules executions list <name> --since 3h` | CLI | record every run's scheduled time and actual time; compute the drift; confirm the cadence rule for the free plan (every 15 minutes at best, 15 minutes of jitter) and whether a missed tick is delivered later |
| 4.5 | Run the **graph from Q2 inside a route on the preview** (resume over HTTP) | `app/api/spike/resume/route.ts` | resume works on Vercel, not only locally; note any "module not found" (Q6) |
| 4.6 | **Q6:** read the traced files for that route (`.next/server/app/.../route.js.nft.json`) and the deployment's function files; confirm the LangGraph and checkpointer packages and any data files they load at run time are present | build output | no missing module in the preview logs: `vercel logs --since 30m --query "level:error"` |
| 4.7 | **Q7:** start a thread on graph v1 (gate paused); change the graph (add a node, rename a state key); resume on v2 | `q7-version.ts` | record what breaks and whether the "pin the thread to its version" approach in ARB-10 is feasible (how does a thread select its graph code?) |
| 4.8 | Write the Q4, Q6 and Q7 results | `REPORT.md` | pass or fail with evidence (log lines, command output) |

### Day 5: Vercel Workflow comparison and the report (Q5)
| # | Task | File | Check |
|---|---|---|---|
| 5.1 | Read the Vercel Workflow documentation (pause, sleep, hooks or webhooks for human approval, step retries, versioning, local testing, observability) and note its limits on the free plan | notes | a list of facts with links |
| 5.2 | Implement **the same scenario** in Workflow: "wait for a person's approval for up to 7 days, with a reminder after 1 day, then apply once" | `spikes/orchestration/q5-workflow.ts` | runs locally and on the preview; survives a restart |
| 5.3 | Score both options on the same scenario | `REPORT.md` | a table: effort in hours, lines of code, durability, testability with a fake, observability, how versioning of in-flight runs works, cost on the free plan, lock-in |
| 5.4 | **Recommendation:** LangGraph for everything, Workflow for the durable layer with LangGraph for agent logic, or Workflow for everything | `REPORT.md` | one paragraph with the deciding facts |
| 5.5 | Fill in the **findings report** (template in section 5) and update the ADR statuses | `docs/architecture/platform-orchestration/08-spike-findings.md` | every question has a verdict |
| 5.6 | Clean up | Neon spike branch or project deleted or paused; Preview-only variables removed; the schedule disabled; the spike preview deployment removed | ⛔ the owner confirms deletion of shared resources |

## 4. Exit criteria and decisions it unlocks
| Outcome | Then |
|---|---|
| Q1, Q2, Q3, Q4 pass | ADR-001, 006 and 007 become **Accepted**; engine P1 starts; the NFR numbers in `05-nfr-analysis.md` are replaced with measured ones |
| Q2 fails or is shaky (resume across restart or from a child) | Stop. Redesign the gate layer on Vercel Workflow (Q5) or on plain database proposals with no graph pause; the graphs keep only the model nodes |
| Q3 shows checkpoints much larger than 20 KB or the pooler breaks | Use the second Neon project (ADR-007 fallback) or checkpoint only at gates with trimmed state; re-run Q3 |
| Q4 shows no usable Schedule on the free plan | Notifications fall back to the daily legacy cron plus opportunistic dispatch on page reads; correctness is unaffected (ADR-005); revisit a paid plan |
| Q5 recommends Workflow | Write ADR-019 and update documents 01 and 02 before engine work; the engines' state graphs remain for agent logic |
| Q6 fails | Fix the tracing (for example list the packages' data files explicitly) and add a deployed smoke test for the route, as was done for the PDF routes |
| Q7 shows no workable pinning | Shorten proposal expiry to 24 hours and require "drain before deploy" for engine changes (a documented release step) |

## 5. Findings report template (`08-spike-findings.md`)
1. Summary: five verdicts in a table (pass, fail, partial), and the recommendation from Q5.
2. For each question: what was tried, the exact result (numbers, log lines, API snippets), what surprised us.
3. The measured numbers that replace assumptions (checkpoint size, write latency, connections, drift, cost).
4. Design changes required (each with the document and section to edit).
5. Risks that remain.
6. What the engine P1 plan should now look like.

## 6. After the spike: foundation tasks (planned only if the spike passes)
Not part of the five days. Each needs its own failing tests first, in the house process.
| # | Task | Notes |
|---|---|---|
| F1 | Migration `0032_orchestration` (additive): `domain_events`, `orchestration_runs`, `proposals`, `orchestration_timers`, `agent_runs`, `agent_steps`, `eval_runs` | ⛔ applied only by a deploy, which needs the owner's explicit OK; the number may change if the other branch's migrations land first |
| F2 | `lib/orchestration/` : the supervisor, `emit(tx, event)`, the dispatcher (a private Schedule), proposal signing and hash, the approvals routes (proposal id only) | pure parts first (signing, hash, routing table) with tests |
| F3 | Approvals inbox and console shells | reuse existing cards and notifications; minimal UI rule |
| F4 | Per-tool isolation test helper | needed before any tool is written (C-3) |
| F5 | `npm run eval` skeleton and the first dataset files | per document 06 |
| F6 | Hackathon engine P1 plan | written separately, after the hackathon spec's build plan |

## 7. Risks to the spike itself
| Risk | Handling |
|---|---|
| A preview deploy reads production data | Task 0.4 is a hard precondition; check `vercel env ls`; use an empty spike database |
| The free plan's schedule cannot be enabled for a preview branch | Fall back to testing with `vercel schedules invoke` and record that cadence is unverified |
| The spike grows into the product | The folder is never imported; only the report merges |
| Version drift in LangChain packages | Exact pins; one `@langchain/core` in `npm ls` |
| Time overrun | Q1 to Q4 take priority; Q5 can be reduced to a reading-based comparison with the gap stated |

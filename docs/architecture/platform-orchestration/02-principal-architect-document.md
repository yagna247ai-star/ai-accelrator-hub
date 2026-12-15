# Principal Architect Document: the orchestration platform for the AI Accelerator Hub

| | |
|---|---|
| Document | 02 of 7 in `docs/architecture/platform-orchestration/` (see the index at the end) |
| Version | 1.0, 2026-12-02 |
| Status | Baseline architecture with the Architecture Review Board and Red Team amendments already applied (each is tagged `[ARB-n]` or `[RT-n]` and explained in documents 03 and 04). The requirements-level spec is `docs/PLATFORM_ORCHESTRATION_SPEC.md`; this document explains **why** it is shaped the way it is. |
| Audience | The owner, the engineers who will build it, the reviewers who will approve it |
| Drawings | `hub-orchestration-architecture.html` (five figures). Figure numbers are cited as F1 to F5. |

## 1. Executive summary
The hub's life runs in one chain: an institution is set up, divided into units, given cohorts, each cohort is mapped to a course, the course feeds a hackathon, and the hackathon ends in results and feedback that should improve the next round. Today every link is a screen an administrator must remember; nothing drives the chain, nothing carries feedback back, and the only agent code is one three-step hint graph.

**The decision:** build **six lifecycle engines** (institution, unit, cohort, cohort-to-course, hackathon, results and feedback) as LangGraph state graphs under one **platform supervisor**, on the existing Next.js, Neon and Vercel stack, with **no new servers**. The design rests on five commitments:
1. **The database is the truth; a graph holds only the process** (F1, F4). Anything that opens or closes by the clock is computed when read, never set by a timer.
2. **A deterministic spine with agents at the edges.** Models draft, explain and flag. They never decide a state change, a score, a rank or a prize (F5).
3. **Propose, approve, apply.** Every change an engine wants is a typed proposal that a person approves; the write goes through the same domain function a click would call (F3).
4. **Autonomy is earned.** Everything starts at "suggest"; only a short list of reversible actions may ever apply without a click.
5. **Build in the order of the real deadline.** The Hackathon engine goes first, after a one-week spike that proves the riskiest mechanisms on the installed version.

**What it costs and what it risks:** no new infrastructure, one new schema in the existing database, a handful of new tables, and model spend capped per institution. The largest risks are the maturity of the pause-and-resume path in the installed LangGraph version (mitigated by the spike), checkpoint growth on a free-tier database (mitigated by retention and a size alert), and the absence of row-level security (mitigated by per-tool isolation tests and a rule that nothing runs above "suggest" until that gap is closed).

## 2. Context and drivers

### 2.1 What the business needs
| Need | Evidence |
|---|---|
| Institutions can be launched without an expert | The Setup page shows six steps but cannot act; an institution launched "empty" in 2026-11 until the setup workflow was redesigned |
| Cohorts reach their course, with materials, on the right dates | Cohort, calendar and course readiness exist as separate screens (`COHORT_WEEK_SPEC`, `INSTITUTION_SETUP_WORKFLOW_SPEC`) |
| A week-long SLN hackathon with a real prize | `HACKATHON_BUILDER_TEMPLATES_SPEC` |
| Results improve the next round | Nothing carries feedback back today |
| Admin time is the scarce resource | A one-person product team; SLN staff are mentors, not engineers |

### 2.2 Constraints (facts checked in the repo or on the platform)
| Constraint | Source | Consequence |
|---|---|---|
| Next.js on Vercel's free (Hobby) plan, Node runtime, 300 s per call | project settings; Vercel docs | Bounded work per call; durable state outside the function |
| Scheduled jobs on the free plan: at most every 15 minutes, up to 15 minutes of drift, beta feature | Vercel Schedules documentation (2026-12-02) | Time gates cannot depend on a timer [ARB-1] |
| Neon Postgres, one database, pooled connection, free-tier limits to be confirmed | existing setup | Checkpoints must be pruned and measured |
| **No row-level security**; isolation is an application filter only | gap 04 | Every tool needs its own isolation test; high autonomy is blocked |
| `@langchain/langgraph` 1.6.1 is installed and pinned; one 3-node graph exists | `package.json`, `stuckHelper.ts` | The pause-and-resume path is unproven here |
| A governed model gateway and AI policy package are already specified | `AGENT_ORCHESTRATION_SPEC` §3.12, `packages/ai-governance` | Engines reuse them; no second path to a model |
| Minors and DPDP | `CHILD_SAFETY_POLICY` | Counts only for minors; redaction before any model call |
| Six interface languages | `lib/i18n/core.ts` | Learner-facing drafts must handle them |
| Small team, one deploy script with strict gates | `scripts/deploy-prod.sh` | Fewer moving parts beat clever parts |

### 2.3 Quality-attribute priorities (agreed order, used to break ties)
1. **Safety and correctness** (no wrong score, no cross-institution read, no learner harm)
2. **Auditability** (why did it do that?)
3. **Operability for a one-person team** (few parts, clear failure modes)
4. **Cost control**
5. **Time-to-first-value** (the SLN hackathon)
6. **Performance** (humans wait for approvals, not for milliseconds)
7. **Extensibility** (a seventh engine should be cheap)

## 3. How the conclusions were reached
| Step | What was done | Output |
|---|---|---|
| 1. Audit | Read the code for setup, cohorts, calendar, hackathon, feed, XP, badges, files, notifications, the existing agent spec and governance package | Constraints in 2.2; reuse list |
| 2. Research | LangGraph JS documentation and community material on hierarchical teams, state mapping, interrupts, persistence; Vercel platform limits | `PLATFORM_ORCHESTRATION_SPEC` §2, including what the research **did not** settle |
| 3. Owner decisions | Nine questions on the hackathon and eight on the platform, asked one at a time | Decisions D1 to D8 (section 6) |
| 4. Options analysis | Scored alternatives against the priorities in 2.3 | Section 5 |
| 5. Architecture Review Board | Independent review of the baseline for weaknesses | Document 03; 12 findings, all dispositioned |
| 6. Red Team | Attack scenarios against the design | Document 04; 18 scenarios, controls added |
| 7. NFR and evaluation | Measurable targets, evaluation harness and metrics | Documents 05 and 06 |

**Honest limits of the method:** the options scores in section 5 are judgement, not measurement; the LangGraph findings come from documentation and community write-ups, not from running the installed version; capacity numbers are assumptions until the spike measures them. These are listed again as risks (section 10).

## 4. Architecture views
The drawings carry the detail; this section says what each view is for.
- **F1 Layers and trust boundaries:** the browser calls route handlers; engines run inside Next.js; **only domain functions write**; all state lives in Postgres; models are reached only through the gateway; the scheduler only wakes the dispatcher.
- **F2 The chain:** six engines, named hand-off events, and the improvement loop. Unit is drawn but deferred.
- **F3 One change, event to applied:** the eight steps, with the safety steps being the state check and the domain-function write.
- **F4 Time-gated state:** why a release is derived at read time (the timer-fired design is rejected).
- **F5 The Hackathon engine:** three human gates, two model steps, no model anywhere near a score.

### 4.1 Logical components
| Component | Responsibility | Reuses |
|---|---|---|
| Platform supervisor | Classify an event, pick one engine, check budget and kill switch, start or resume a thread, collect approvals | gateway, audit |
| Engine graphs (6) | One lifecycle stage each: nodes (plain code or model-assisted), gates, hand-offs | domain functions |
| Domain functions | The only writers; permission and audit on every call | existing (`setup`, `settingsAdmin`, `hackathon`, `feed`, ...) |
| Dispatcher | Drain events, fire due timers, resume threads; idempotent | Vercel Schedules |
| Approvals inbox and console | Show proposals with evidence and risk; approve, edit or reject; show runs, cost, failures | notifications, Customize |
| Model gateway and policy | The only path to a model; policy, redaction, budgets | `AGENT_ORCHESTRATION_SPEC` §3.12 |
| Evaluation harness | Fixtures, graders, thresholds, shadow mode | `vitest` |

### 4.2 Data architecture (new, additive)
| Table | Purpose | Key facts |
|---|---|---|
| `domain_events` | Outbox: a fact that happened, written **in the same transaction** as the change | tenant, type, entity, payload (small), handledAt |
| `orchestration_runs` | One row per engine thread; the mapping the checkpointer lacks (tenant, entity, actor) | tenant, engine, entity, threadId, status, autonomy, cost |
| `proposals` | A typed change an engine asks a person to approve | change (exact domain call), why, evidence, risk, **precondition hash** `[ARB-5]`, expiresAt, decision, decidedBy |
| `orchestration_timers` | Due-at actions that **only** send notifications or posts | threadId, dueAt, payload, firedAt (never a state change) `[ARB-1]` |
| `agent_runs`, `agent_steps` | The trace: node, tools, model, tokens, cost, latency, verdict | extends the existing agent spec |
| `eval_runs` | Evaluation results per release | see document 06 |
| checkpoints | LangGraph's own tables | own Postgres schema, retention job, size alert |
| Additive columns | `Hackathon` schedule and template fields; `Post.hackathonId` | see the hackathon spec |

All rows carry `tenantId`; every query filters on it.

### 4.3 Integration contracts
- **Events in:** `institution.ready`, `cohort.ready`, `course.assigned`, `course.completed`, `hackathon.published`, `hackathon.closed`, `results.published`, `improvement.proposed`. Payloads are ids and versions only; the receiver re-reads the data.
- **Proposals out:** a typed `Proposal` (spec section 6) shown in the inbox; applying means one named domain call.
- **Hand-offs between engines:** a small validated `Handoff { from, to, entityIds, facts, version }`.
- **Service identity** `[ARB-8]`: anything an engine does without a person present runs as `svc:orchestrator`, with an allow-list of actions, and the audit entry names the approver on whose behalf it ran.

### 4.4 Security architecture (summary)
Identity on every run; least-privilege tool allow-lists; read, draft and apply-only-from-proposal tool classes; untrusted text (feeds, feedback, uploaded briefs, datasets) passed as quoted data and never merged into instructions; a step that has read untrusted text cannot call an apply tool; signed proposals so what is shown is what is applied `[RT-1]`; step-up approval for high-risk proposals `[RT-8]`; a signed, replay-safe dispatcher entry `[RT-4]`. Detail in document 04.

## 5. Options analysis
Scores are 1 (poor) to 5 (strong). Weights follow the priorities in 2.3. The scores are judgement and are shown so that the reasoning can be challenged, not as proof.

### 5.1 Orchestration approach (the central decision)
| Criterion (weight) | A. Plain state machines in domain code | **B. LangGraph JS in the app (hybrid)** | C. LangGraph Python service | D. Vercel Workflow | E. Temporal or Inngest | F. CrewAI, AutoGen or an agents SDK |
|---|---|---|---|---|---|---|
| Human pause and resume as a first-class step (20) | 2 | 5 | 5 | 4 | 5 | 2 |
| Fits current stack, no new infrastructure (20) | 5 | 5 | 1 | 4 | 1 | 3 |
| Durable state and replay (15) | 3 | 4 | 4 | 5 | 5 | 2 |
| Operable by a one-person team (15) | 4 | 4 | 1 | 4 | 2 | 3 |
| Testable with fakes, no network (10) | 5 | 4 | 4 | 3 | 3 | 2 |
| Maturity and lock-in risk (10) | 5 | 3 | 3 | 3 | 4 | 2 |
| Model neutrality (5) | 5 | 4 | 4 | 4 | 4 | 2 |
| Cost (5) | 5 | 4 | 2 | 3 | 2 | 4 |
| **Weighted total (max 500)** | **395** | **430** | **295** | **390** | **325** | **245** |

- **A** (395) is the safest and simplest, and loses on pause-and-resume and on the owner's stated direction (LangGraph, different state graphs). B leads it by 35 points, so the margin is real but not large; the spike exists to confirm it.
- **C** doubles the runtime (a second service, second deploy, network hop, shared auth) for no gain on this stack.
- **D** (390) is the strongest rival: durable steps, sleep and hooks on the same platform. It was **not evaluated in depth** here (it is newer to this project). **Decision:** B is chosen, and the spike compares the pause-resume-and-timer path of B against D on one scenario before engine code is written. If D is clearly better for the durable layer, the graphs stay (they hold the agent and approval logic) and D carries the durability.
- **E** is excellent but a new platform to run; it fails the one-person-team test.
- **F** frameworks hide control flow behind agent conversation, which fights principles 2 and 3.

**Conclusion: ADR-001, a hybrid.** The lifecycle transitions are plain code in domain services (option A's strength); LangGraph graphs carry the approval gates, the proposals and the model-assisted nodes (option B's strength). `[ARB-4]` narrowed the first release to use graphs only where a gate or a model node exists.

### 5.2 Where time-based state is decided
| Option | Correctness depends on the scheduler? | Verdict |
|---|---|---|
| Timer sets the status (release at 13:30) | **Yes**: a 15-minute drift is a 15-minute late event; a missed run is a missed event | Rejected `[ARB-1]` |
| **Page computes visibility from the schedule when read; timers only notify** | **No** | **Chosen** (F4) |

### 5.3 Persistence of graph state
| Option | For | Against | Verdict |
|---|---|---|---|
| In memory | zero setup | lost on every restart; useless on serverless | Spike only |
| **Postgres checkpointer, own schema, same Neon database** | no new vendor; backups shared | writes and size on a free tier; second connection pool | **Chosen**, with measures `[ARB-3]` |
| Second Neon project | isolation | second bill and secret | Fallback if size or load bites |
| Redis | fast | new store and not durable by default | Rejected |

### 5.4 How engines are started
| Option | Verdict |
|---|---|
| Poll everything on a schedule | Wasteful, slow, and hides causes |
| **Domain events (outbox) plus a slow reconciliation sweep** | **Chosen** `[ARB-6]`; the outbox is added first for the hackathon events only, then widened |

### 5.5 Autonomy
| Level | Meaning | Decision |
|---|---|---|
| L0 observe | log what it would do | where every new engine starts |
| L1 suggest | a person sees a proposal | first release |
| **L2 apply with approval** | a person approves; the engine applies | **default for every action** |
| L3 apply automatically | only reversible, low risk, undoable | **a short named list only**, blocked until row-level security exists `[RT-12]` |

### 5.6 Two smaller decisions
- **Model access:** through the existing gateway and policy package, never a vendor library in an engine (D6 keeps traces inside the hub).
- **The "under-institution" level:** **not built yet** (D1). The design keeps a default unit so the engines are unchanged when a Unit is added.

## 6. Architecture Decision Records
Status values: **Accepted**, **Accepted with spike** (to be confirmed by the spike), **Deferred**.

| ADR | Decision | Why (one line) | Status |
|---|---|---|---|
| 001 | Hybrid orchestration: lifecycle in domain code; LangGraph for gates, proposals and model nodes | Best score; keeps the owner's direction; keeps the spine testable | Accepted with spike (compare with Vercel Workflow) |
| 002 | Six engines plus a supervisor, composed as subgraphs | Matches the documented supervisor-of-supervisors pattern; each engine testable alone | Accepted |
| 003 | The database is the truth; graph state holds only the process | A graph can always be restarted from the data; same rule as the Setup checklist | Accepted |
| 004 | Propose, approve, apply; writes only through domain functions | One audited write path; a model cannot change data | Accepted |
| 005 | Time gates are derived at read time; timers only notify | The scheduler (15-minute drift, beta) must not be part of correctness | Accepted `[ARB-1]` |
| 006 | Vercel Schedules (private function target, 15-minute cadence) is the dispatcher | No public endpoint, no secret, free plan allows it | Accepted with spike (beta) |
| 007 | Postgres checkpointer in its own schema in the same Neon database | No new vendor; measured and pruned | Accepted with spike `[ARB-3]` |
| 008 | Domain events through an outbox written in the same transaction; reconciliation sweep as a net | Starts work on facts, not guesses; survives missed events | Accepted `[ARB-6]` |
| 009 | Autonomy ladder; L2 default; L3 only a named safe list, not before row-level security | Trust is earned; the isolation wall is thin today | Accepted `[RT-12]` |
| 010 | Approvers: Institution Admin; Program Manager for cohort and course proposals; Super Admin anywhere; each also needs the permission of the applied action | Matches the existing role model | Accepted (D2) |
| 011 | Service identity `svc:orchestrator` for unattended actions, audit names the approver | Clear accountability | Accepted `[ARB-8]` |
| 012 | Proposals carry a precondition hash and are signed; applying re-checks | Stale or tampered proposals cannot apply | Accepted `[ARB-5]` `[RT-1]` |
| 013 | A model never scores, ranks or awards a prize; keys never enter prompts | Fairness with a real prize | Accepted |
| 014 | Learner-facing drafts follow the learner's language; mentor approves; English shown beside it; per-language approval flag; English fallback | Reach without unreviewed machine text | Accepted (D7) |
| 015 | Traces stay in the hub's database | Privacy | Accepted (D6) |
| 016 | No Unit entity yet | Nothing needs it today; add on first demand | Deferred (D1) |
| 017 | First engine: Hackathon, template-driven, agents later | Real deadline | Accepted (D8) |
| 018 | Judges see AI summaries only after scoring | Avoid anchoring bias | Accepted `[ARB-12]` |

## 7. Evolution
| Phase | Engine and scope | Gate |
|---|---|---|
| P0 | Spike: parent and child graphs, state mapping, interrupt and resume across a restart, fan-out, checkpointer on Neon (size, speed), one Schedule with run history; compare with Vercel Workflow; build the inbox and console shells | Findings written; ADR-001, 006, 007 confirmed or changed |
| P1 | Hackathon engine, template-driven | The SLN hackathon runs on it |
| P2 | Hackathon agents at L1 | Acceptance rate above 50 percent |
| P3 | Cohort and cohort-to-course engines | Two cohorts run a week |
| P4 | Institution engine | Used for a new institution |
| P5 | Results and feedback and the loop | One proposal applied end to end |
| P6 | Unit engine on demand; L3 list; evaluation suite hardening | Evaluation and red team pass |

## 8. Risks, assumptions and open points
| # | Risk or assumption | Effect | Handling |
|---|---|---|---|
| 1 | Interrupt and resume plus fan-out is unproven on 1.6.1 | Rework of the engine design | P0 spike before any engine |
| 2 | Checkpoint growth on a free-tier database | Outage or cost | Retention, size alert, second project as fallback, measured in P0 |
| 3 | Vercel Schedules is beta | Timer behaviour could change | Time gates never depend on it; paid plan as fallback |
| 4 | Row-level security is absent | A tool bug reads across institutions | Per-tool isolation tests; no L3 until closed |
| 5 | Model quality varies, especially in Indian languages | Poor drafts | Mentor approval, language approval flag, evaluation set |
| 6 | Over-engineering for a one-person team | Never finished | Build in order, each engine useful alone; stop after P1 if unused |
| 7 | Scores in 5.1 are judgement | Wrong pick | Spike compares the top two options on one scenario |
| 8 | Cost per institution is an estimate | Budget overrun | Budgets, tier mix, measured in P2 (document 05) |

## 9. Traceability: owner question to decision
| Owner direction | Where it landed |
|---|---|
| "LangGraph agents with different state graphs" | ADR-001, 002 |
| "Institution, under-institution, cohort, cohort-to-course, hackathon, results and feedback" | Six engines (F2); Unit deferred (ADR-016) |
| "Take the decision in my shoes" (Unit) | ADR-016 |
| Approval, autonomy, timers, storage, tracing, language, first engine | ADR-010, 009, 006, 007, 015, 014, 017 |
| "Feeds separately for the hackathon" | Hackathon spec section 5d |
| "Hackathon fits flexible hours and the calendar" | Hackathon spec section 3a; ADR-005 |

## 10. The document set
| # | Document | Question it answers |
|---|---|---|
| 01 | Architecture drawings (`hub-orchestration-architecture.html`, and the Markdown copy) | What does it look like? |
| **02** | **This document** | What did we decide, why, and how did we get there? |
| 03 | Architecture Review Board analysis | What is weak, and what changed because of it? |
| 04 | Red Team analysis | How can it be attacked, and what stops it? |
| 05 | Non-functional requirements | How good must it be, measurably? |
| 06 | Agent evaluation and metrics | How do we know the agents are good enough, and stay so? |
| 07 | Index and traceability | Where is everything? |

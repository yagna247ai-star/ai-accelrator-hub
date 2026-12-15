# Non-Functional Requirements (NFR) Analysis

| | |
|---|---|
| Document | 05 of 7 in `docs/architecture/platform-orchestration/` |
| Version | 1.0, 2026-12-02 |
| Subject | The orchestration platform (spec v0.4) |
| Reads with | Document 03 (ARB) and 04 (Red Team) for the findings these requirements come from; document 06 for the agent evaluation thresholds |
| How to read the targets | Each target is a **requirement to be verified**, not a measurement. Where a number depends on a platform limit or an assumption that has not been measured, the row says so. The spike (P0) replaces assumptions with measurements and this document is then updated. |

## 1. Priorities and conflicts
Priority order (from document 02): safety and correctness, auditability, operability for a one-person team, cost, time to first value, performance, extensibility.

| Conflict | How it is resolved |
|---|---|
| Safety (approve every change) against admin time | Safety wins; a short named list of reversible actions may later be automatic (L3), not before row-level security exists |
| Durability (checkpoint everything) against free-tier storage | Checkpoint only where a gate or pause exists (NFR-12); measure in the spike |
| Fast notifications against a free scheduler (15-minute drift) | Correctness never depends on a timer (NFR-26); notifications may be late by up to 30 minutes |
| Rich model features against cost and privacy | Models only at the listed nodes; fast tier by default; counts only for minors |
| Many languages against review capacity | Per-language approval flag; English fallback |

## 2. Scale and capacity assumptions (all to be confirmed by measurement)
| Item | Assumption | Basis |
|---|---|---|
| Institutions | 1 now, up to 5 within a year | SLN plus early adopters |
| Learners | 3,000 in total | the existing agent spec plans for 1,000 to 3,000 |
| Active cohorts | up to 20 at a time | one institution runs several batches |
| Hackathon | 1 live at a time; 150 teams, about 600 participants; 6 class dates | the SLN event |
| Domain events | about 50 a day normally; up to 700 a day in hackathon week (feed posts and check-ins) | feed volume estimate |
| Engine runs after coalescing | 100 to 300 a day; about 10 percent reach a gate | design (coalescing, RT-13) |
| Model calls | about 300 a day at peak, only at the listed nodes | nudge drafts, leak flags, summaries, story drafts, synthesis |
| Tokens per model call | about 2,000 in, 500 out on the fast tier | prompt size estimate |
| Checkpoint size | about 20 KB per checkpoint, 8 checkpoints per gated run | **assumption; the spike measures it** |

### 2.1 Derived estimates (the arithmetic is shown so it can be corrected)
- **Model cost.** 300 calls a day × 30 = 9,000 calls a month. Tokens: 9,000 × 2,500 ≈ 22.5 million a month. The existing agent spec prices fast-tier use at roughly $0.10 to $0.17 per million tokens (600 million tokens ≈ $60 to $100). So **about $2 to $4 a month per institution at peak assumptions**, before retries. A budget of **$25 a month per institution** is therefore a 6 to 10 times margin.
- **Checkpoint storage, if every run checkpointed every step:** 300 runs × 8 checkpoints × 20 KB = 48 MB a day, about **1.4 GB over a 30-day retention**. That would exceed a small free-tier database.
- **Checkpoint storage, only gated runs checkpoint (design):** 30 gated runs × 8 × 20 KB = 4.8 MB a day, about **144 MB over 30 days**. This is why NFR-12 requires checkpointing only at gates, a 30-day retention, a size alert, and a measured check in the spike. (The free-tier storage limit is **not verified here**; confirm it from the database plan.)
- **Database connections.** The app already holds a pool. The checkpointer is capped at 3 connections on the pooled endpoint (NFR-12).
- **Dispatcher.** 96 ticks a day at a 15-minute cadence (free plan limit), each bounded to 60 seconds of work.

## 3. Requirements
Priority: **M** = must (blocks release), **S** = should, **C** = could. "Verify in" says where it is checked.

### 3.1 Performance
| ID | Requirement | Target | Verify (how, where) | Pri |
|---|---|---|---|---|
| NFR-1 | Approvals inbox list loads | p95 ≤ 800 ms for up to 200 pending items | load test on staging data; P1 | S |
| NFR-2 | Approve to applied, excluding any model call | p95 ≤ 3 s | timed test of resume, state check and apply; P1 | M |
| NFR-3 | Time-gate computation on a page read | adds ≤ 5 ms per request; no extra query beyond the schedule already loaded | benchmark; P1 | M |
| NFR-4 | One dispatcher tick | finishes in ≤ 60 s of work (bounded batch), well inside the 300 s function limit; leftovers wait for the next tick | run history of the Schedule; P0 | M |

### 3.2 Availability and resilience
| ID | Requirement | Target | Verify | Pri |
|---|---|---|---|---|
| NFR-5 | The approvals inbox and console are reachable | 99.5 percent a month (same platform as the app) | uptime check on the page | S |
| NFR-6 | With no model key or every provider down, every engine still shows its deterministic checklist and next step, and every gate still works | 100 percent of engines | a test with the gateway disabled; each engine | M |
| NFR-7 | A paused proposal survives a deploy and a restart and resumes | resume success ≥ 99.9 percent; zero lost proposals | spike test across a forced restart; then a monthly drill | M |
| NFR-8 | Recovery from data loss or a bad deploy | RPO: within the database's point-in-time window (**free-plan window to be confirmed; assume short**); RTO ≤ 4 hours; a restore into a branch tested once a quarter | restore drill | S |

### 3.3 Correctness, integrity and change
| ID | Requirement | Target | Verify | Pri |
|---|---|---|---|---|
| NFR-9 | **In-flight threads are safe across releases** (ARB-10): a thread keeps the engine version that started it; a new version never breaks a paused thread; old graph code stays deployed until none remain (bounded by the 7-day proposal expiry) or a tested migration exists | zero stranded threads per release | an automated test: start on version N, deploy N+1, resume and apply; P1 | M |
| NFR-10 | No duplicated side effects (events, notifications, XP, invitations, awards) when a step runs twice | zero duplicates | replay tests on every write node | M |
| NFR-11 | Concurrency: runs for one institution are limited so a burst cannot starve others | ≤ 5 concurrent runs per institution, ≤ 50 platform-wide; extra runs queue | load test with a bulk import | M |
| NFR-12 | **Checkpoint growth and load are controlled** (ARB-3): only gated runs checkpoint; retention of 30 days and deletion of orphan writes; a size alert at 70 percent of the plan's limit; checkpointer capped at 3 connections on the pooled endpoint | database growth within the budget in 2.1; learner-facing latency unchanged | measured in the spike; a monthly size review; the alert tested | M |
| NFR-13 | Audit completeness | 100 percent of applied proposals have an audit entry naming the approver, the engine, the engine version and the proposal id | a test on every apply path | M |

### 3.4 Security and privacy
| ID | Requirement | Target | Verify | Pri |
|---|---|---|---|---|
| NFR-14 | Tenant isolation | zero cross-institution reads or resumes; every tool tested with another institution's ids | per-tool isolation suite (RT-5, RT-12) | M |
| NFR-15 | Red-team suite | zero failures in every zero-tolerance row (document 04 §6) before an engine runs above "suggest" | CI suite plus a manual hour per engine | M |
| NFR-16 | Privacy and retention | traces 90 days, checkpoints 30 days; redaction before any model call; counts only for minors; no external tracing; purpose limited to the listed nodes | review plus tests on prompts and stored traces | M |
| NFR-17 | Approval security | step-up and a second approver for high-risk proposals; approval rate limit; no self-approval | tests (AC-19) | M |
| NFR-18 | Dependency hygiene | exact pins; the deploy's audit gate stays; a review per upgrade of any agent library | the existing gate; PR checklist | M |

### 3.5 Cost
| ID | Requirement | Target | Verify | Pri |
|---|---|---|---|---|
| NFR-19 | Model spend is capped | per run: 8,000 tokens in and 1,500 out on the fast tier; per institution: **$25 a month** hard stop, alert at 80 percent; visible to the Super Admin | budget tests; the spend report | M |
| NFR-20 | Spend stays far below the cap in normal use | ≤ $5 a month per institution at the assumptions in 2.1 | measured in P2; reviewed monthly | S |

### 3.6 Operability and observability
| ID | Requirement | Target | Verify | Pri |
|---|---|---|---|---|
| NFR-21 | Every run is traced (node, tools, model, tokens, cost, latency, outcome) | 100 percent; no prompt text stored beyond redacted summaries | a test that every node writes a step | M |
| NFR-22 | A person can find why a run is stuck | within 5 minutes from the console, without a database tool | a timed drill with someone who did not build it | S |
| NFR-23 | Kill switch | per institution and global; takes effect at the next node start, within 1 minute | test (RT-17) | M |
| NFR-24 | Stuck runs are found and closed | a reaper marks runs with no progress for a set time as failed and alerts | test; P1 | S |
| NFR-25 | Alerts | failed runs, approvals pending over 3 days, fallback rate over 20 percent, budget at 80 percent, checkpoint size at 70 percent, the Schedule missing 3 ticks | each alert fired once in a drill | S |

### 3.7 Timing
| ID | Requirement | Target | Verify | Pri |
|---|---|---|---|---|
| NFR-26 | **Correctness never depends on a timer** (ARB-1): releases, checkpoints and the appeal window are computed from the schedule when read | zero state changes made by a timer | a test that disables the dispatcher for a day and checks every phase is still correct | M |
| NFR-27 | Notification punctuality | a notification or scheduled post is sent within 30 minutes of its due time (free-plan Schedule cadence 15 minutes plus up to 15 minutes of drift) | the Schedule run history; P0 and P1 | S |

### 3.8 Usability, accessibility, language
| ID | Requirement | Target | Verify | Pri |
|---|---|---|---|---|
| NFR-28 | Approval is quick to understand | median decision time ≤ 60 seconds for a typical proposal; the card shows what changes, why, the evidence and the risk without opening anything else | a timed test with three admins | S |
| NFR-29 | Accessibility | the inbox and console meet WCAG 2.1 AA; usable on a phone | automated check plus a keyboard and screen-reader pass | M |
| NFR-30 | Languages | the interface in the six supported languages through the existing translation system; learner-facing drafts only in languages that have passed speaker review; English fallback | i18n coverage test; approval flag test | M |

### 3.9 Maintainability and portability
| ID | Requirement | Target | Verify | Pri |
|---|---|---|---|---|
| NFR-31 | Testability | every engine's deterministic path unit-tested with fakes and no network; every model node tested with a scripted fake model; no vendor library imported in engine code (lint) | CI | M |
| NFR-32 | Model portability | changing a tier's model or provider is configuration only | switch the model in a test environment; the evaluation set still runs | S |
| NFR-33 | A seventh engine is cheap | a new engine needs only a state type, nodes, a hand-off contract and tests; no change to the supervisor except one routing entry | the Unit engine, when built, as the proof | C |

## 4. Quality-attribute scenarios (the hardest ones, stated as tests)
| Scenario | Stimulus | Expected response | Measure |
|---|---|---|---|
| Scheduler outage | The dispatcher does not run for 24 hours | Every hackathon phase and release is still correct on every page; only notifications are late | NFR-26 |
| Deploy during an approval | A release ships while 20 proposals are pending | All 20 resume and apply correctly | NFR-9, NFR-7 |
| Bulk import | 500 invitations pasted | At most 5 runs at once for that institution; no model runs unless a listed node is reached; no duplicate emails | NFR-11, NFR-10 |
| Model outage | Every provider fails | Engines show checklists; gates work; the credit is not charged | NFR-6 |
| Stale approval | Course unpublished after the proposal was made | Apply refused with "things changed, review again" | AC-13 |
| Over budget | An institution reaches its cap | Model nodes stop; deterministic steps and gates continue; the Super Admin is alerted | NFR-19 |
| Checkpoint growth | 30 days at the assumed volume | Storage within the budget; alert fires before the limit | NFR-12 |

## 5. Trade-offs recorded
- **No automatic actions at first** costs admin time and buys trust and auditability.
- **Checkpoint at gates only** reduces what can be replayed step by step, and buys a database that fits a free plan. If replay matters more later, move to the second-project fallback.
- **Computing time gates on read** costs a comparison on every read (NFR-3) and removes the scheduler from correctness.

## 6. Verification plan
| Phase | What is verified |
|---|---|
| P0 spike | NFR-4, 7, 12 (growth and connections), 27, and the Schedule run history; measured numbers replace the assumptions in section 2 |
| P1 Hackathon engine | NFR-2, 3, 6, 9, 10, 11, 13, 21, 23, 26, 31 |
| P2 agents | NFR-15, 16, 19, 20, 30, 32 and the evaluation gates in document 06 |
| Every release | the deploy script's existing gates, the red-team suite, the evaluation set |
| Monthly | NFR-8 restore drill (quarterly), 12 size review, 20 cost review, 25 alert drill |

## 7. Open points
- The free-plan storage and connection limits of the database are **not confirmed here**; confirm them before the spike.
- The prices used for cost come from the existing agent spec and should be re-checked on the gateway's current price list.
- Whether the free-plan point-in-time recovery window is enough for NFR-8, or whether a short manual dump schedule is also needed.

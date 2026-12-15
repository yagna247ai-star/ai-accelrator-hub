# Index and Traceability

| | |
|---|---|
| Document | 07 of 7 in `docs/architecture/platform-orchestration/` |
| Version | 1.0, 2026-12-02 |
| Purpose | Where everything is, and how a requirement, a decision, a risk, a target and a test connect |

## 1. Document set
| # | Document | Answers |
|---|---|---|
| 01 | `01-architecture-drawings.md` and `hub-orchestration-architecture.html` | What does it look like? |
| 02 | `02-principal-architect-document.md` | What did we decide, why, and how did we reach it? |
| 03 | `03-arb-review.md` | What was weak, and what changed (ARB-1 to ARB-12)? |
| 04 | `04-red-team-analysis.md` | How can it be attacked, and what stops it (RT-1 to RT-18)? |
| 05 | `05-nfr-analysis.md` | How good must it be, measurably (NFR-1 to NFR-33)? |
| 06 | `06-agent-evaluation-and-metrics.md` | How do we know the agents are good, and stay so? |
| 07 | this index | Where is everything? |
| Spec | `docs/PLATFORM_ORCHESTRATION_SPEC.md` (v0.4) | The requirements, with ARB and RT amendments applied |
| Related | `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md`, `docs/AGENT_ORCHESTRATION_SPEC.md`, `docs/CUSTOMIZE_MODULES_SPEC.md`, `docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md`, `docs/COHORT_WEEK_SPEC.md` | The pieces this builds on |

Suggested reading order: 02 (the whole story), 01 (the pictures), 03 and 04 (the challenges), 05 and 06 (the measures).

## 2. Traceability: decision to risk to target to test
| Decision (document 02) | Main risks it answers | Targets (05) | Evaluation or test (06, 04) | Spec acceptance |
|---|---|---|---|---|
| ADR-001 hybrid orchestration | over-engineering (ARB-4) | NFR-31 | engine unit and graph tests | AC-1, AC-2 |
| ADR-003 database is the truth | duplicate truth (ARB-7) | NFR-10, NFR-26 | replay tests | AC-1, AC-16 |
| ADR-004 propose, approve, apply | model changes data (RT-9) | NFR-13, NFR-17 | red-team suite: approval abuse; "no apply tool in model nodes" test | AC-2, AC-8, AC-20 |
| ADR-005 time gates derived on read | scheduler drift (ARB-1) | NFR-26, NFR-27 | "dispatcher off for a day" test | AC-16 |
| ADR-006 Vercel Schedules dispatcher | public endpoint abuse (RT-4) | NFR-4, NFR-27 | spike run history | n/a |
| ADR-007 Postgres checkpointer | growth and load (ARB-3) | NFR-7, NFR-12 | spike measurements; size alert drill | AC-3, AC-12 |
| ADR-008 outbox plus reconciliation | missed events (ARB-6) | NFR-10 | event replay test | AC-9 |
| ADR-009 autonomy ladder | trust, isolation (RT-12) | NFR-14, NFR-15 | promotion criteria (06 §11) | AC-11 |
| ADR-010 approvers | wrong person approves | NFR-17 | permission tests | AC-2 |
| ADR-011 service identity | accountability (ARB-8) | NFR-13 | audit completeness test | AC-10 |
| ADR-012 signed proposals and precondition hash | tampering, staleness (RT-1, ARB-5) | NFR-13 | proposal integrity suite | AC-13, AC-18 |
| ADR-013 model never scores | prize fairness (RT-16) | NFR-15 | key protection suite; prize fairness suite | AC-8 |
| ADR-014 per-learner language with approval | wrong tone or language (RT-10, RT-18) | NFR-30 | language quality metric (06 §6) | n/a |
| ADR-015 traces in the hub | privacy (RT-15) | NFR-16 | stored-trace PII scan | n/a |
| ADR-018 judges score before summaries | anchoring bias (ARB-12) | NFR-28 | parity metric (06 §6) | n/a |
| Thread pinning (spec principle 16) | in-flight breakage (ARB-10) | NFR-9 | version-N-to-N+1 resume test | AC-14 |

## 3. Findings ledger
| Source | Count | Status |
|---|---|---|
| ARB findings (03) | 12 (5 High, 7 Medium) | 11 applied; ARB-3 applied as measures plus a spike task |
| Red Team scenarios (04) | 18 | all with controls; 2 residual Medium (RT-8, RT-12) |
| NFRs (05) | 33 | 22 must, 10 should, 1 could (see priority column) |
| Evaluation metrics (06) | per node, plus system, safety and business sets | thresholds are starting values |

## 4. Conditions before engine code (from 03)
| # | Condition | Status |
|---|---|---|
| C-1 | A second person repeats the ARB review | open |
| C-2 | The P0 spike answers the five questions (pause and resume across a restart; fan-out with interrupts; checkpointer size and speed on Neon; one Schedule run history; comparison with Vercel Workflow) | open |
| C-3 | Per-tool isolation tests for every tool | open (written with each engine) |
| C-4 | Row-level security closed, or a written risk acceptance, before any automatic action | open |
| C-5 | Red-team findings applied | **done** (spec v0.4) |

## 5. Known limits of this document set
- The ARB and the Red Team were run by the architect against a written design. They are not independent and no code exists to attack yet.
- The options scores, the capacity estimates and the evaluation thresholds are judgement and assumption until the spike and the first baseline replace them.
- LangGraph behaviour on the installed version (1.6.1) is taken from documentation and community reports, not from running it here.
- Vercel Schedules is a beta feature; its free-plan limits were read from the platform documentation on 2026-12-02.
- Several free-tier limits (database storage, connections, point-in-time recovery window) are **not confirmed**; they are listed as open points in document 05.

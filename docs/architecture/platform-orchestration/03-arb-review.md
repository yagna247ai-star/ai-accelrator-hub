# Architecture Review Board (ARB) Analysis

| | |
|---|---|
| Document | 03 of 7 in `docs/architecture/platform-orchestration/` |
| Version | 1.0, 2026-12-02 |
| Subject | `docs/PLATFORM_ORCHESTRATION_SPEC.md` v0.2 (the **baseline** reviewed here) and the drawings |
| Outcome | **Approved with conditions.** 12 findings: 5 High, 7 Medium. All dispositioned; 11 applied to the design, 1 (ARB-3) turned into a spike task plus applied measures. Applied changes are listed in section 6 and are already reflected in document 02 and the spec (v0.3). |
| Reviewer note | This is a self-review by the architect, run against a fixed checklist so that it is repeatable. It is **not** independent. It should be repeated by a second person before P1 (condition C-1). |

## 1. Method
A scenario-based review in the style of ATAM, scaled to a small team:
1. **Utility tree:** the quality attributes that matter, each with concrete scenarios (section 2).
2. **Walk-through:** each scenario is traced through the design to find where it breaks.
3. **Lenses:** correctness, security, operability, data and state, cost, change (how it evolves), dependencies and platform limits.
4. **Classification:** each finding is a **risk** (could hurt), a **sensitivity point** (a parameter that strongly affects a quality), a **trade-off** (one quality bought with another) or a **non-risk** (looked at, fine).
5. **Disposition:** apply, spike (measure first), accept (with reason), or reject (with reason).

Severity: **High** = would cause a wrong outcome, an outage or a breach if shipped; **Medium** = would cause rework, cost or confusion; **Low** = polish (none found).

## 2. Utility tree and scenarios
| Quality | Scenario | Importance | Difficulty |
|---|---|---|---|
| Correctness | At 13:30 on Day 2 the challenges appear for every team, whatever the scheduler does | High | Medium |
| Correctness | A hackathon prize is paid only to the confirmed winner | High | Medium |
| Safety | An admin approves a proposal that was made against data that has since changed | High | Medium |
| Security | A request for institution A's thread cannot touch institution B | High | Medium |
| Durability | A paused approval survives a deploy and resumes days later | High | High |
| Operability | One person can find why a run is stuck within 5 minutes | Medium | Medium |
| Change | A new release of an engine does not break threads already in flight | Medium | High |
| Cost | A bulk import of 500 invitations does not start 500 model runs | Medium | Medium |
| Fairness | A judge's score is not shaped by a machine summary | Medium | Low |

## 3. Findings

### ARB-1 (High, risk): Time gates depended on a timer
- **Where:** spec principle 7 and the Hackathon engine's `run_week` node ("daily release, by timers").
- **Evidence:** on the free plan a scheduled job runs at most every 15 minutes with up to 15 minutes of drift, and Schedules is a beta feature (Vercel documentation, 2026-12-02). The earlier design fired "release at 13:30" from a timer that set a status.
- **Impact:** every team starts up to 15 minutes late, or a missed run means the release does not happen until someone notices. With a real prize, an unfair start is a dispute.
- **Recommendation:** derive time-gated state when it is read: `visible = now ≥ releaseAt`, computed from the schedule data. Timers may only send **notifications** and scheduled announcement posts, where lateness is harmless.
- **Disposition:** **Applied.** Principle 7 rewritten; `run_week` rewritten; drawing F4 added; ADR-005.

### ARB-2 (High, risk): The proposed external timer (GitHub Actions) was fragile
- **Where:** decision D4 as first taken.
- **Evidence:** scheduled workflows are best-effort and can run late; on a private repository the free minute allowance would be consumed by a 5-minute schedule (about 8,600 runs a month against a monthly allowance of 2,000 minutes, to be verified for this repository's plan); it adds a secret and a public endpoint.
- **Recommendation:** use the platform's own scheduler, which has a private function target and no secret.
- **Disposition:** **Applied.** D4 revised on 2026-12-02 to Vercel Schedules (15-minute cadence). The first spike task is to deploy one schedule and read its history (it is a beta feature). ADR-006.

### ARB-3 (High, risk and sensitivity point): The checkpointer's load on a free-tier database
- **Where:** decision D5 (same Neon database, own schema).
- **Evidence:** documentation and a production write-up report that checkpoints grow without bound, that thread lists need a mapping table, and that connection pooling matters. The app already uses a Prisma pool; the checkpointer adds a second pool against a small connection limit.
- **Impact:** slow requests or connection exhaustion on the same database that serves learners.
- **Recommendation:** measure before relying on it; cap the checkpointer's connections (for example 3) on the pooled endpoint; checkpoint only at gates where the engine has no gate (durability mode to be confirmed on the installed version); a retention job deleting old checkpoints and orphan writes; a size alert; a second Neon project as the fallback.
- **Disposition:** **Spike task + applied measures.** Retention job and alert are now requirements (NFR-12 in document 05). ADR-007 "accepted with spike".

### ARB-4 (Medium, trade-off): LangGraph where plain code would do
- **Where:** engines as graphs for everything, including the Hackathon engine's date and status logic.
- **Evidence:** the options analysis scores plain state machines at 395 against 430 for the hybrid; most of the Hackathon engine is deterministic.
- **Impact:** extra moving parts, harder debugging, for no benefit on steps that never pause and never call a model.
- **Recommendation:** keep lifecycle transitions as plain domain code; use a LangGraph graph **only** for a gate (interrupt), a proposal flow, or a model-assisted node.
- **Disposition:** **Applied.** ADR-001 stated as a hybrid; P1 uses graphs only for the two gates.

### ARB-5 (High, risk): A proposal can go stale before it is applied
- **Where:** "Human in the loop", section 8 of the spec ("a fresh check" was one sentence).
- **Impact:** an admin approves "assign course X to cohort Y", but between proposal and approval the cohort was deleted or the course unpublished; the apply either fails oddly or does the wrong thing.
- **Recommendation:** every proposal stores a **precondition hash** of the facts it assumed; applying recomputes it and refuses on mismatch ("things changed, review again"); proposals expire (7 days).
- **Disposition:** **Applied.** `Proposal.preconditionHash`; ADR-012; acceptance AC-13 added.

### ARB-6 (Medium, risk): The outbox retrofit touches every domain function
- **Where:** "Events start work", principle 8.
- **Impact:** a large, risky change to code that works today; any function that forgets to emit leaves an engine blind.
- **Recommendation:** add `emit(tx, event)` only where an engine consumes the event, starting with the hackathon events; add a slow **reconciliation sweep** that compares data with engine state and emits the missing events.
- **Disposition:** **Applied.** ADR-008.

### ARB-7 (High, risk): Two sources of truth for hackathon status
- **Where:** the existing `Hackathon.status` column (a stored, hand-moved value) against the new calendar-derived phases.
- **Impact:** the page says "building" while the engine thinks "submit"; admins and learners see different realities.
- **Recommendation:** the phase is **derived** from schedule plus a small set of admin **overrides** (extend, pause, close early, each audited). The stored status becomes a cache or is replaced by an `override` field; the engine writes only overrides.
- **Disposition:** **Applied** in the hackathon spec (section 5a, item 4) and the orchestration spec (5.5).

### ARB-8 (Medium, risk): Who is the actor for an unattended action?
- **Where:** timer-fired posts and notifications.
- **Impact:** audit entries with no accountable person, or an engine borrowing a human's permissions.
- **Recommendation:** a named **service identity** `svc:orchestrator` with an allow-list of actions (post an announcement, send a notification), and an audit record that names the approver on whose behalf it ran.
- **Disposition:** **Applied.** ADR-011.

### ARB-9 (Medium, risk): Thread ids must never be trusted from the client
- **Where:** resume and inbox routes.
- **Impact:** a guessed or leaked thread id resumes another institution's run.
- **Recommendation:** the client sends a **proposal id**; the server looks up the thread through `orchestration_runs` where `tenantId = ctx.tenantId`, and never accepts a thread id. Also unify the trace tables: `agent_runs` (one per model run) links to `orchestration_runs` (one per engine thread) so there is one naming scheme.
- **Disposition:** **Applied.** Acceptance AC-4 extended; data model 4.2 in document 02.

### ARB-10 (Medium, risk): In-flight threads when the engine code changes
- **Where:** not covered in the baseline.
- **Evidence:** checkpoints store state shaped by the graph version that wrote them; a changed state schema can break a thread paused for days.
- **Impact:** a deploy strands or corrupts paused approvals.
- **Recommendation:** each thread records an `engineVersion`; a new version applies to new threads; old threads finish on their old version (the old graph code stays deployed until none are left) or are migrated by a written, tested migration; proposals never depend on graph internals, only on their own stored fields.
- **Disposition:** **Applied** as principle 16 and NFR-9 (document 05). Cost noted: old graph code must be kept for the life of the longest gate (default expiry of 7 days bounds it).

### ARB-11 (Medium, risk): Feedback synthesis on small samples, and gaming
- **Where:** Results and feedback engine, `synthesise` and `propose`.
- **Impact:** a cohort of 30 gives a handful of comments; themes are noise; a group of learners can write feedback to push a change.
- **Recommendation:** minimum sample before a theme is reported; show counts and distinct authors; every quoted line must exist verbatim in the source; deterministic grouping (keywords, ratings) first and the model only for wording; a proposal needs several distinct authors and always needs approval.
- **Disposition:** **Applied.** Evaluation metrics in document 06 (faithfulness, quote verbatim rate, minimum n).

### ARB-12 (Medium, risk): Machine summaries can anchor judges
- **Where:** `judging_prep` (summaries of entries).
- **Impact:** a judge reads a fluent summary first and scores to it; teams with polished prose are favoured.
- **Recommendation:** judges **score first**, then may open the summary; the summary is generated only from the entry's own text and never includes ranks, auto-scores or team history; a parity check across teams in evaluation.
- **Disposition:** **Applied.** ADR-018.


## 4. Trade-offs, sensitivity points and non-risks

### Trade-offs accepted
| Trade-off | We gain | We pay | Why accepted |
|---|---|---|---|
| Approval on every change | Safety, audit, trust | Admin time | Priority order puts safety first; a short L3 list recovers time later |
| Hybrid (plain code plus graphs) | Testable spine, LangGraph where it counts | Two styles in one codebase | ARB-4 |
| Same database for checkpoints | One backup, no new bill | Shared load | ARB-3; fallback defined |
| Time gates derived at read | Correctness independent of the scheduler | Every read computes a comparison (negligible) | ARB-1 |
| Keep old graph versions deployed | In-flight safety | Code kept longer | ARB-10; bounded by proposal expiry |

### Sensitivity points (parameters that move a quality a lot)
- Proposal expiry (7 days): longer means more old graph versions alive; shorter means more expired approvals.
- Dispatcher cadence (15 minutes): affects only notification punctuality.
- Checkpointer connection cap: too low slows approvals; too high starves learners.
- Model tier per node: drives most of the cost.

### Non-risks (looked at and found fine)
- Model neutrality: everything goes through the existing gateway; no vendor library in an engine.
- Tenant data model: every new table carries the tenant and is filtered by it, as elsewhere.
- Deployment: no new runtime or server; the existing deploy script and gates apply.
- Reuse: approvals, notifications, audit, XP and badges are reused, not rebuilt.

## 5. Conditions of approval
| # | Condition | Before |
|---|---|---|
| C-1 | A second person repeats this review | P1 starts |
| C-2 | The P0 spike answers: pause and resume across a restart; fan-out with interrupts; checkpointer size and speed on Neon; one Schedule run history; the comparison with Vercel Workflow | any engine code |
| C-3 | Per-tool tenant-isolation tests exist for every tool an engine can call | P2 (first model use) |
| C-4 | Row-level security (gap 04) closed, or an explicit written risk acceptance | any L3 action |
| C-5 | The red-team findings in document 04 are applied | P1 starts |

## 6. Applied changes (what moved because of this review)
| Change | Where |
|---|---|
| Principle 7 rewritten (time is data; timers notify only); new principle 16 (version-pinned threads) | `PLATFORM_ORCHESTRATION_SPEC` §3 |
| `run_week` and results gates computed from the schedule; admin overrides audited | spec §5.5; hackathon spec §5a |
| Dispatcher moved to Vercel Schedules; the external pinger superseded | spec §7, D4 |
| `Proposal.preconditionHash`, expiry, signed proposals | spec §6, §8 |
| `svc:orchestrator` identity | spec §9; document 02 §4.3 |
| Proposal-id based resume; thread-tenant mapping; one trace naming | spec §6, §7 |
| Hybrid rule: graphs only for gates, proposals, model nodes | document 02 ADR-001 |
| Outbox phased, reconciliation sweep | document 02 ADR-008 |
| Feedback minimum n and verbatim quotes; judges score before summaries | document 06 |
| New acceptance criteria AC-13 (stale proposal refused), AC-14 (in-flight version safe) | spec §12 |

## 7. Verdict
The design is sound on direction and sequencing. The baseline's two weakest points were relying on a scheduler for correctness (ARB-1, ARB-2) and treating a pause-and-resume mechanism as proven when it is not yet proven on the installed version (ARB-3, C-2). Both are now handled by design (read-time gating) and by a spike (measure first). Proceed to the spike; do not start engine code before C-1, C-2 and C-5 are met.

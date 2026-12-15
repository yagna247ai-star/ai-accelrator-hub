# Hackathon Engine — Architecture Review Board pack

| | |
|---|---|
| Version | 1.1, 2026-12-09 |
| Status | Proposed; Reviewer 08 findings incorporated, remaining build gates are NO-GO |
| Scope | Course-based six-week hackathon season for AI-Powered Data Analytics; first pilot one tenant/adult users |
| Evidence | Hub source files listed in `00_README.md`; Reviewer audit `08_REVIEWS.md`; platform orchestration spec v0.4 |

## 1. Decision summary

Use the Hub's existing six-week + Week 0 Hackathon Season model, map the 45-day course modules into six weekend milestones, keep the cohort calendar in IST, and use existing course/review/XP/rank/hackathon domains wherever their current schema supports them. Reuse the shared orchestration architecture in `docs/PLATFORM_ORCHESTRATION_SPEC.md` v0.4 (D1–D8, RT-1..18); do not add a second LangGraph design or competing run/proposal system. Start with manual template authoring, same-tenant verified adult participants, human review, no server-side file uploads, no AI grading and no cross-tenant rankings.

**Phase 1 remains NO-GO for code/migrations** until the Phase 0 gates in `07_BUILD_PLAN.md` close. The design narrows product risk but does not claim that current platform controls already satisfy release requirements.

## 2. Decision comparison — fair alternatives

| Concern | Cheapest viable | Medium / recommended | Large | Decision / reason |
|---|---|---|---|---|
| Orchestration | Plain Postgres state machine; lowest incremental cost and sufficient for this linear workflow | Shared LangGraph JS architecture already recorded in platform spec D8; gates, versioned runs and one common operations model | Separate Python worker/graph and queue, more isolation and runtime control | Reuse platform decision after its required P0 spike. Cheapest is a fair fallback, not dismissed as incapable. A change requires formal superseding ADR because D8 already exists. |
| Cadence | Existing six-week + Week 0 template | Six weekend milestones mapped across the 45-day course, cohort calendar/IST | Custom per-learner cadence | Use six-week baseline; avoid nine conflicting levels and preserve the existing calendar model. |
| Participant scope | One tenant, existing adult accounts | Same-tenant event invitations with Redis and atomic token redemption | Federated guests after RLS and child-safety | Phase 1 uses cheapest safe scope. Phase 2/3 only after security gates. |
| Upload/generation | Browser extraction/manual template | Isolated scanner/parser and agent proposal using shared orchestration | Dedicated regional parser/model service | Phase 1 no server storage; later ingestion after ClamAV and sandbox. |
| Review/rank | Human review and existing `/ranks` | AI-suggested feedback with human decision | Automated execution and federated scoreboard | Human review first; no AI final grades or duplicate leaderboard. |

## 3. Existing decision records and missing ADR work

The platform orchestration design already decided D1–D8 (2026-12-01/02), including approver roles, approval-first autonomy, Vercel Schedules notification cadence, Neon checkpoint schema, DB-only traces, reviewed language packs and Hackathon as first engine. Follow those records. Required new formal ADRs are only for choices the platform spec does not settle: (a) server-side isolated document parser/storage, (b) same-tenant event-invite record and Redis dependency, (c) multi-judge score aggregation if adopted, (d) regional expansion/guest identity, and (e) any proposal to supersede D5/D8. Pricing options and reversibility are in `09_COMPONENT_DECISIONS.md`.

## 4. Reviewer finding disposition

| Finding | Design disposition | Closure evidence required before relevant phase |
|---|---|---|
| RT-01 cross-tenant/RLS critical | Phase 1 single tenant, existing tenant members only; no relaxed tenant predicates or federation | Tenant-IDOR tests; RLS/staging/non-owner role before any federation. |
| RT-02 minors/PII critical | Adult-only Phase 1, server-side `childStatus` fail-closed; never rely on invitation schema defaults | Tests for missing setting/minor/consent; privacy and residency approval before minors/regions. |
| RT-03 invites/rate limits | Do not reuse plaintext legacy `Invitation`; event token hash, atomic CAS and Redis required before invite endpoint | Redis `/api/health` configured; race/enum tests. |
| RT-04 upload/parser/answer keys | Phase 1 browser extraction only; later AV + isolated parser; strip answer-key fields; no model security-policy authoring | ClamAV, sandbox escape tests, allowlist-stripping tests. |
| RT-05 RBAC/model apply | Permission matrix in `03_DATA_AND_API.md`; signed proposal, dual control; models have no apply tools | Role matrix tests; self-approval denied; signature/hash tests. |
| RT-06 checkpoint trust | Checkpoint is pointer only; server reloads authoritative approvals/expiry/budget; atomic publish CAS; own schema/retention | Tamper/replay tests and retention alert. |
| RT-07 budget bypass | One repair pass total; calls/tokens/concurrency capped; reserve atomically; content hard-stop 100% | Shared `policy.ts` R6 gap must be corrected and tested before any content model call. |
| RT-08 supply chain/env | Preview must not use Production Neon; staging branch and dependency/CI gate before migration | Preview connection test; deploy pipeline proof. |
| RT-09 scoring | No single judge directly publishes awards; define independent score aggregation, tie-break and appeal before Phase 1 judging | Human score workflow tests and published rule. |
| RT-10 audit | Audit/outbox and privileged mutation commit transactionally | Fail audit store test rolls back state. |
| C-01/C-09 cadence/draft | Six existing weekly levels + Week 0; nine modules are source references; Modules 2–9 unpublished | Course owner publishes/approves source before using it. |
| C-02 orchestration duplication | Shared platform tables and graph only; no competing engine run/proposal stack | Schema design review against platform contracts. |
| C-03 leaderboard | `/ranks` remains sole learner leaderboard; placements are event results only | No cross-tenant learner aggregation. |
| C-04 schema limits | Current one final HackathonEntry and Submission→Progress do not implement multi-week/guest submissions | Additive task-evidence/scoring schema reviewed before claiming multi-stage functionality. |
| C-05/C-06 tools/retries | No model apply tools; one total repair pass | Graph tool inventory and retry-count test. |
| C-07 budget | Hard stop at 100% including content purpose | Policy unit and gateway contract tests. |
| C-08 invites | Existing legacy Invitation is explicitly excluded | Event-specific API and schema review. |
| C-10/C-11/C-12 upload/i18n/path | Browser-only Phase 1; exclude engine strings from auto-fill; use absolute research brief path | Verify cron exclusion, file locations and parser gate. |

## 5. Risks and decision owners

Critical risks: cross-tenant isolation, child safety/data transfers, production DB exposure, and malicious document parsing. High risks: invite abuse, model tool privilege, stale checkpoint replay, budget exhaustion, unfair judging, and unaudited mutations. Owners: Builder for implementation; Reviewer for independent tests; Vishal/product/privacy for policy and phase authorization. Do not describe a risk as mitigated until evidence is linked in a later build review.

## 6. DARE provenance and assumption

The earlier guessed expansion “Decision, Alternatives, Risks, Evidence” was wrong and is removed. Per the corrected brief, this pack uses Sandeep Swadia’s **D.A.R.E. First Principles Framework**: Decompose, Audit assumptions, Recombine facts, Experiment against reality. The source file `research/sandeep_swadia_dare_framework.md` says it was verified directly against the video transcript and official companion prompt pack on 2026-12-09. The Hub's Builder template also uses DARE for its learner worksheet (“Decompose, Assumptions, Reassemble, Experiments”); that separate mnemonic is not used for these architecture decision records. Full per-component DARE appears in `09_COMPONENT_DECISIONS.md`.

## 7. Decisions Vishal must make

1. Select the pilot final outcome, dataset and cohort; recommend synthetic/public data and one existing adult cohort.
2. Confirm six weekend milestone mapping and whether the full season/Demo Day fits inside the 45-day course calendar.
3. Set event participant cap and decide whether any region outside current tenant membership is in pilot (recommend no).
4. Choose event rubric, independent judge count, tie-break, appeal duration and placement visibility.
5. Confirm approved language packs and English fallback.
6. Set provider/data-use and cost cap only after P0 T2–T4 and policy R6 correction; learner AI grading remains off.
7. Decide whether to supersede shared platform LangGraph D8 only after a fair DB-state-machine vs LangGraph P0 experiment.

## 8. 10/10 checklist

- Checked: reviewer findings are dispositioned; six-week cadence, shared orchestration and same-tenant adult scope are explicit.
- Checked: guessed DARE expansion removed and source provenance recorded.
- Not checked: no implementation, migration, deployment, performance or security test run as part of this design revision.
- Open questions: final dataset, schedule fit, judge/tie/appeal rules, cap, provider, region/language decisions.
- Decisions asked: see §7; Phase 1 remains NO-GO until §4/07 gates have evidence.


## Diagram: Container architecture

### Mermaid

```mermaid
flowchart LR
  Browser[Browser UI] --> Web[Next.js and route wrappers]
  Web --> Domain[Hackathon and review domains]
  Domain --> DB[(Neon Postgres / Prisma)]
  Web --> Orch[Shared orchestration runtime]
  Orch --> CP[(Checkpoint schema)]
  Orch --> Gateway[AI Gateway - Phase 2 only]
  Gateway --> Provider[Approved model provider]
  Web --> Redis[(Redis invite limiter)]
  Web --> Mail[Mail abstraction]
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-22-38890" name="Container architecture"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Browser" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Next.js web/API" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="Hackathon/review domains" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Neon Postgres" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="Shared orchestrator" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n5" value="Checkpoint schema" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n6" value="AI Gateway phase 2" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n7" value="Model provider" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n8" value="Redis" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n9" value="Mail" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n5"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n6"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e6" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n6" target="n7"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e7" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n8"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e8" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n9"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```


## Diagram: Component architecture and security boundary

### Mermaid

```mermaid
flowchart TB
  subgraph Human
    Org[Organizer]
    Rev[Reviewer or judge]
    Learner[Learner]
  end
  subgraph TrustedHub[Hub application boundary]
    UI[Web UI and API auth]
    Dom[Domain services]
    Proposal[Signed proposal controller]
    Audit[Transactional audit and outbox]
  end
  subgraph Restricted[Restricted services]
    Parse[Isolated AV parser - Phase 2]
    Graph[Shared LangGraph runtime]
    GW[Governed gateway]
  end
  DB[(Tenant-scoped Postgres)]
  Org --> UI
  Learner --> UI
  Rev --> UI
  UI --> Dom --> DB
  Dom --> Audit --> DB
  UI --> Proposal --> DB
  Graph --> Dom
  Graph --> GW
  Parse --> Graph
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-44-64138" name="Component architecture and security boundary"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Organizer" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Reviewer/judge" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="Learner" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Web/API auth" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="Domain services" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n5" value="Signed proposal controller" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n6" value="Transactional audit/outbox" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n7" value="Isolated AV parser" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n8" value="Shared LangGraph" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n9" value="AI gateway" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n10" value="Tenant-scoped Postgres" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n10"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n6"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e6" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n6" target="n10"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e7" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n5"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e8" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n5" target="n10"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e9" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n8" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e10" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n8" target="n9"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e11" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n7" target="n8"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```



## 10/10 checklist

- Checked: required sections, paired diagrams, source constraints and Reviewer disposition are present in this document.
- Not checked: application behavior, migrations, production capacity, account-plan limits or legal compliance.
- Open questions: remaining findings, assumptions and policy choices documented above and in `08_REVIEWS.md`.
- Decisions asked: see `04_ARB_PACK.md`; this document does not authorize build, migration or deployment.

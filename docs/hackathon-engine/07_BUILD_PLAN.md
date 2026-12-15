# Hackathon Engine — phased build plan

| | |
|---|---|
| Spec | `docs/hackathon-engine/01_SDD.md` |
| Size | L overall; each phase sized below |
| Owners | Builder implements; Architect maintains specs/ADRs; Reviewer independently verifies/red-teams; Vishal/product/privacy owners decide policy gates |
| Constraint | No implementation, migration, deployment or push to `main` is authorized by this plan |

## Phases

### Phase 0 — Close review blockers and architecture spikes (L; required before code)

**No-go gate:** close Reviewer `08_REVIEWS.md` RT-01..RT-10 and C-01..C-12. Phase 1 narrows to same-tenant existing adults, so RLS is not prerequisite for that narrow pilot; preview/production DB separation, Redis distributed limiting, child-safety, route authorization, audit transactionality and tenant tests remain blockers before invite routes. No engine migration until a Neon staging branch exists.

| Task | Files/areas | Owner | Done when | Checks / dependencies |
|---|---|---|---|---|
| Confirm course content publication state and mapping | `seed-data-analytics.ts`, `data-analytics-activities.ts`, course docs and DB | Architect + course owner | Every module/task source is marked published/draft with source IDs; draft content blocks use | Current nine-module map reconciled; no fabricated prompts. |
| Inventory invite, file, background-job and global membership capabilities | Prisma schema, API routes, storage/deploy docs | Builder + Reviewer | Reuse/extension choice recorded; data-flow diagram and limits documented | No invented routes/models; tenant boundary review. |
| Shared orchestration durability/runtime spike | `PLATFORM_ORCHESTRATION_SPEC.md` P0; staging only | Builder; Reviewer | Demonstrates interrupt/resume after restart, version pin, retry/idempotency and checkpoint size/connection behavior | No learner data/model call; compare DB state machine fairly; no new LangGraph/Python architecture. |
| Complete ADR and policy decisions | this pack; future ADR files | Vishal + Architect + privacy/legal | Hosting/runtime, global eligibility, retention, budget, provider, languages and score policy decided | Quotes and measured latency/cost required; no assumptions passed as decisions. |

### Phase 1 — Manual-first global event foundation (L; shippable alone)

No AI grading, server-side uploads, agent generation, cross-tenant access or second global rank. Admin selects/edits a template and manually approves six weekend milestones plus Week 0. Pilot is existing adult learners in one tenant. Phase can ship alone only after Phase 0 security/operations gates.

| Task | Files/areas | Owner | Done when | Tests/checks |
|---|---|---|---|---|
| Event-level schedule and module mapping | additive Prisma only after review; existing Hackathon domain | Builder; Reviewer | Event can link approved module milestones, timezone and weekend releases without breaking existing hackathons | Schema contract, DST/date-line and legacy compatibility tests. |
| Same-tenant adult event invite | auth/event join routes and UI | Builder; Reviewer | Existing verified adult tenant member redeems event-scoped invite; no cross-tenant record exposure | Redis health, expiry, replay, cap, age/missing-setting, IDOR and atomic race tests. |
| Organizer and learner event screens | admin hackathon page, learner hackathon pages | Builder; Accessibility Reviewer | Create/edit draft, preview, publish manually approved event; learner sees localized schedule and consent state | Keyboard/screen-reader checks, tenant isolation, timezone cases. |
| Reuse submission/review/ranks/Demo Day | `Submission`, `Review`, `Rubric`, `XpLedger`, `HackathonEntry`, `/ranks` | Builder | Final artifact and human scoring use canonical Hub modules; no duplicate leaderboard or XP rules | Review/appeal/idempotency tests; judge authorization. |
| Audit, operations and budget scaffolding | audit/telemetry and event settings | Builder; Ops | Human actions and invitation events are auditable; hard caps exist even with model use disabled | Audit-failure blocks mutation; cap and alert tests. |
| Phase 1 release gate | staging configuration | Reviewer; product owner | Red-team high findings closed; NFR tests measured; pilot scope and consent approved | No migration/deploy to production absent separate authorization. |

### Phase 2 — Course ingestion and proposal generation (L; gated)

Dependencies: Phase 1, source sign-off, shared platform P0 spike, isolated parser, P0 T2–T4 and approved content-profile/provider policy. Reuse shared orchestration records and RT-1..18. Python worker requires a formal superseding ADR. Modules 2–9 must be published or supplied as reviewed source.

| Task | Files/areas | Owner | Done when | Tests/checks |
|---|---|---|---|---|
| Quarantine/parser/source manifest | file storage/parser service | Builder; Security Reviewer | Safe files produce bounded, hashed, cited sections; malicious files fail closed | Malware/parser limits, injection fixtures, deletion tests. |
| Versioned LangGraph workflow and checkpoints | graph service, state schema, persistence | Builder; Reviewer | Proposal survives restart, pins engine version, resumes by server-owned run ID | Restart, duplicate, stale-version, tenant-scope and checkpoint-retention tests. |
| Course mapper/generator | published Journey/Level/Content reader and draft proposal UI | Builder; course owner | Six milestone drafts map to nine source modules/day ranges; unpublished content blocks use; unsupported claims are rejected; draft remains learner-invisible | Citation precision/validity gates; draft content blocking; human review. |
| Human approval and publish gates | proposal/approval domain and UI | Builder; product owner | Hash-bound approval required for content, rubric, global policy and publish | Stale approval and permission tests. |
| Provider gateway and budget | P0 gateway/policy/telemetry | Builder; Vishal decides provider | All calls are policy-checked, atomically budget-reserved and traced; content hard-stops at 100%; denial leaves draft intact | P0 T2 redaction, T3 gateway, T4 decoupling complete; no direct SDK. |

### Phase 3 — AI-assisted review (L; separately gated)

Dependencies: Phase 2; P0 T2–T4 complete and verified; coach/provider decision; explicit tenant learner-data approval; labeled fairness/evaluation set; Reviewer red-team sign-off.

- AI returns evidence-linked rubric suggestions and feedback only; humans retain final score/award decisions.
- Reuse existing `Review`, appeal and deterministic/manual fallback paths.
- Done when policy denial sends no learner text, score quality meets a pre-agreed metric, subgroup evaluation is reviewed, cost cap stops calls, and appeal/resubmission/idempotency tests pass.
- Owner: Builder; approval: Vishal/privacy owner; verification: Reviewer.

### Phase 4 — Expansion and global scale (L)

Dependencies: successful limited pilot, legal/privacy review for target regions, load and recovery verification.

- Add human-reviewed languages, more tenants/regions, organizer analytics and optional season templates.
- Done when each new region/language has eligibility, retention, accessibility and support sign-off plus NFR and red-team retest.
- Owner: Builder + product/privacy; Reviewer verifies; Vishal approves scope.

## Dependencies and gates

- Existing six-week Hackathon Modules plan is the reuse baseline; this plan adds global event setup and course-grounded generation.
- Phase 1 can ship by itself with manual authored content, human grading and no learner model calls.
- Any model-assisted review depends on P0 T2 (redaction/normalization), T3 (gateway), T4 (vendor decoupling), plus policy T1 and explicit coach/provider/learner-data decision. P0 T2–T4 completion is not presumed.
- No phase runs migration, deployment or pushes to `main` as part of design approval. Those require implementation plan and separate gates.

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Course modules still draft | High | High | Phase 0 sign-off; Phase 1 manual tasks; block generation/publish for draft sources. |
| Shared LangGraph persistence unsuitable for measured Vercel/Neon limits | Medium | High | Spike before runtime commitment; manual fallback; formal superseding ADR required for runtime change. |
| Global expansion/consent unresolved | High | Critical | Restrict pilot to approved existing adults/tenants; no open invitations. |
| AI provider/model spend unknown | High | High | No AI grading initially; price quote and hard caps before enablement. |
| Reuse changes break existing hackathons | Medium | High | Additive design, legacy compatibility tests, separate event feature flag. |
| Generated rubric bias or low quality | Medium | High | Human approval, labeled evaluation, fairness review and appeal. |

## Open questions for Vishal

Pilot outcome/data, audience, event calendar fit, approved locale and participant cap; age/consent/residency; provider/learner-data approval after P0 T2–T4 and R6 fix; judge count/ties/appeals; public showcase policy; shared runtime spike evidence.


## Diagram: Demo Day and result confirmation

### Mermaid

```mermaid
sequenceDiagram
  actor T as Team
  participant E as Hackathon entry
  participant J as Independent judges
  participant C as Conflict and appeal controls
  participant A as Authorized approver
  participant R as Existing ranks
  T->>E: Submit final artifact by deadline
  E->>J: Freeze entry snapshot and rubric
  J->>C: Declare conflict and enter independent scores
  C->>A: Apply approved conflict and tie rules
  C-->>A: Proposed placements
  A->>E: Confirm after appeal window
  E->>R: Award existing XP idempotently if approved
  E-->>T: Publish event placements only
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-32-52592" name="Demo Day and result confirmation"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Team" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Hackathon entry" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="Judges" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Conflict and appeal" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="Approver" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n5" value="Existing rank domain" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n5"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e6" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n0"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```



## 10/10 checklist

- Checked: required sections, paired diagrams, source constraints and Reviewer disposition are present in this document.
- Not checked: application behavior, migrations, production capacity, account-plan limits or legal compliance.
- Open questions: remaining findings, assumptions and policy choices documented above and in `08_REVIEWS.md`.
- Decisions asked: see `04_ARB_PACK.md`; this document does not authorize build, migration or deployment.

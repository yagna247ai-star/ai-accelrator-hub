# Global Data Analytics Hackathon Engine — Specification

| | |
|---|---|
| Version | 1.0, 2026-12-09 |
| Trigger | Configure the existing Hackathon Season experience for the 45-day AI-Powered Data Analytics journey and a human-approved final outcome. |
| Size | L — learner data, event scoring, external invitations and later AI workflow. |
| Builds on | `docs/specs/HACKATHON_MODULES_SPEC.md`; `docs/plans/HACKATHON_MODULES_PLAN.md`; `docs/AGENT_P0_BUILD_PLAN.md`; this pack's course evidence. |
| Code | Existing `packages/db/prisma/schema.prisma`, `apps/web/lib/domain/hackathon.ts`, `review.ts`, `ranks.ts`, `coach.ts`; additive proposals in `03_DATA_AND_API.md`. |
| Tests | New domain and graph tests; reuse existing review, rank, hackathon and AI governance tests. Exact paths confirmed at implementation planning. |

---

## 1. Problem

The Hub course spans 45 days across nine modules; the existing Hackathon Season is six weeks plus Week 0. The feature must connect them without creating nine extra course levels or replacing Hub learning, review, ranks or hackathon records. Modules 2–9 are currently unpublished, which blocks using their content for published tasks until course-owner sign-off.

## 2. Solution

Create the Hackathon Engine as the course-specific configuration of the existing Hub Hackathon Season and shared orchestration platform, not a second engine stack. Phase 1 uses a reviewed template/manual authoring and the current six-week + Week 0 design. The requested course upload and agent-generated proposal are later phases. Humans approve content and publish. Existing Hub course, review, rank and hackathon records remain canonical.

Cadence reconciliation: retain the existing six weekly levels plus unranked Week 0 from `HACKATHON_MODULES_SPEC.md`; the 45-day journey remains the learning course. Map course content into six weekend hackathon milestones, not nine additional course levels: M1–M2 (Days 1–11), M3–M4 (Days 12–22), M5–M6 (Days 23–31), M7 (Days 32–36), M8 (Days 37–41), M9 (Days 42–45). These are source groupings, not authored prompts. Use the existing cohort schedule in IST. A cohort owner must ensure six releases and Demo Day fit inside 45 days; reject impossible calendars instead of silently extending the course.

### Evidence-based 45-day course map

| Course module reference | Course module | Days | Source topics (summary) |
|---|---|---:|---|
| 1 | Data Analytics Fundamentals | 1–4 | data types, lifecycle, domains, Excel/CSV |
| 2 | SQL for Data Analytics | 5–11 | keys, queries, aggregates, joins, CTEs, windows |
| 3 | Python Fundamentals | 12–16 | variables, control flow, structures, functions/files |
| 4 | Python for Data Analytics | 17–22 | NumPy, pandas, inspection, cleaning, EDA |
| 5 | Power BI | 23–27 | Power Query, star schema, DAX, dashboards |
| 6 | AI for Data Analytics | 28–31 | AI prompting/assisted analysis, hallucinations, privacy |
| 7 | Machine Learning | 32–36 | features, splits, regression, classification, clustering |
| 8 | ETL and Data Quality | 37–41 | extraction, transformation, loading, reconciliation |
| 9 | Capstone and Industry Readiness | 42–45 | problem, preparation, analysis/dashboard, presentation/viva |

This is a module map, not generated task content. Exact challenge instructions must derive from approved course content and final outcome. No answer keys are sent to grading models.

## 3. Behaviour

1. Phase 1 organizer selects the course/cohort and final outcome, chooses an approved template, configures six weekend milestones and Week 0, and previews before publish. Invite scope is existing adult users in the same tenant only. Participants may live globally; this does not enable cross-tenant federation.
2. Phase 1 uses existing browser-only PDF text extraction; no upload is persisted. Server-side ingestion is blocked until ClamAV is provisioned and parsing runs in an isolated zero-secret/no-network worker. Existing `files.ts` refuses production PDFs without scanner configuration. Extracted text is untrusted data.
3. The later generator can propose six tasks mapped to the six grouped module ranges, only from published course sources and the approved outcome. It cannot author access/privacy policy or answer keys. Course Levels 2–9 are unpublished today, so use is blocked until the course owner publishes approved material or provides reviewed human-authored source.
4. The generator proposes six milestone tasks, each mapped to one or more course modules, one scoped build task and proof requirements per level, dependencies, localized schedule display, rubric dimensions and final Demo Day format. Each generated statement carries source references or a `human-authored` label.
5. If source coverage is incomplete, course content is draft, rubric dimensions are unsupported, or generated output fails validation, workflow pauses for human editing or returns a structured error; it cannot publish.
6. Humans approve (a) source map and level/task proposals, (b) rubric and grading mode, (c) global invitation/data handling settings, and (d) final schedule and publish. Each approval binds to a proposal version/hash; stale approvals are rejected.
7. Level unlocks are computed from stored schedule and current time in the configured IANA timezone; scheduler jobs may send notifications only. Weekend releases follow the existing cohort schedule in IST; any different event calendar requires an explicit product decision and cannot change the course calendar.
8. Phase 1 invite redemption requires an already registered adult member of the same tenant and an event-scoped invite; never reuse legacy `Invitation` or create broad tenant memberships. Call `childSafety.childStatus`; fail closed if age/consent is missing. Minors and external/non-member guests are excluded until child-safety, identity, residency and federation gates pass. Public showcase is opt-in.
9. Submission and review follow existing Hub flows. AI grading is disabled until P0 T2–T4, policy/provider approval, rubric validation, and a human-review fallback are demonstrated. AI proposes rubric evidence and feedback; it never decides final awards, changes XP, or publishes leaderboard results.
10. Points, if enabled, are awarded through `XpLedger` idempotently and displayed through existing course/institution ranks. Do not create a second learner leaderboard. Reuse `/ranks` only for course/institution XP semantics. Hackathon placements are event results, not a ranked learner feed, and are published by authorized staff after the existing results/appeal gate; no cross-tenant rank is permitted.
11. Demo Day requires human judges, published criteria, conflict disclosure, and human-confirmed results. The organizer may make projects private; public showcase requires separate opt-in.
12. Every run, proposal, approval, publish, invitation batch and score decision is tenant-scoped, permission checked, auditable, resumable, and associated with an engine/prompt/rubric version.
13. Retryable transient failures use bounded exponential retry and idempotency. Invalid input, policy denial, stale proposal, budget exhaustion or exhausted retry enters a visible paused/failed state with a human action; no silent partial publish.
14. Learner locale/timezone are preferences for display, not authority for event ordering. Store canonical timestamps in UTC plus declared IANA timezone; render locale-aware date/time and currency. Do not assume a single global currency or promise translations before review.

## 4. Data and API

See `03_DATA_AND_API.md`. Reuse existing Hub identity, course, submission/review, rubric, XP, ranks and hackathon models. Proposed engine-specific run/proposal/level/invite/audit records are additive and require schema review. Course content stays in `Journey`, `Level`, `Activity`, and `Content`; generated challenge drafts do not overwrite it. Do not create a second learner, review, points, or ranking system.

## 5. UI

- **Organizer setup:** course selector, final outcome, target learner/audience, weekend schedule/timezone, language and global-invite controls, privacy/consent options, spend ceiling.
- **Source review:** upload manifest, course map, source citations, draft/unpublished warnings, editable gaps.
- **Level studio:** six-week rail with Week 0, each milestone mapped to source module/day ranges, task/evidence, rubric, source references, validation state and approval controls.
- **Season operations:** draft/approved/published/paused states; invitation count/status; upcoming unlocks and failures; spend and audit trail.
- **Learner event area:** eligibility and consent, timezone-aware schedule, level progress, task submission, existing review/appeal, event standings and Demo Day.
- **Judge workspace:** rubric and conflict declaration; independent score entry; final results require explicit human confirmation.
- **Localization:** locale-aware strings and dates. Initial language list must be explicitly configured; English is the safe pilot default.

## 6. Acceptance criteria

- [ ] Given the AI-Powered Data Analytics journey is selected, when the course map is shown, then it lists all nine source modules with exact day ranges and groups them into the six mappings defined above without claiming nine hackathon levels.
- [ ] Given Modules 2–9 are unpublished, when a pilot is configured, then those modules are not used as published task source; manual reviewed content or course-owner publication is required before corresponding challenges can publish.
- [ ] Given a brief is extracted in the browser during Phase 1, when the organizer reviews it, then no server-side file copy is created; given a future isolated parser processes a file, when it contains injected instructions, then those instructions cannot alter policy or invoke tools.
- [ ] Given a later generation run receives an approved final outcome, when it completes, then it proposes six milestone task drafts with evidence, rubric mapping, source citations or human-authored labels and validation status; no draft becomes learner-visible before approval.
- [ ] Given any proposal changes after approval, when publish is requested, then hash mismatch blocks publication and requires re-approval.
- [ ] Given the cohort calendar sets a Sunday unlock at 7:00 pm IST, when any learner timezone is displayed, then the instant is unchanged and the rendered local time includes its zone; cache behavior cannot serve pre-unlock content after release.
- [ ] Given an invite is revoked, expired, already used, over its limit, or presented by a nonmember/minor, when redeemed, then no event enrollment occurs and the same generic rejection is returned without identity metadata.
- [ ] Given AI policy/provider prerequisites are off or unavailable, when a submission arrives, then it is saved and uses deterministic/human review without sending learner text to an LLM.
- [ ] Given AI review is permitted, when it produces a result, then the existing Review is marked AI-assisted, rubric evidence is cited to submission locations, human confirmation rules apply, and appeal remains available.
- [ ] Given a retry occurs after an XP or invitation write, when the same idempotency key is replayed, then no duplicate award or invite is created.
- [ ] Given a judge submits a score, when results are requested, then only authorized, non-conflicted human-confirmed results contribute; the event records placement without creating a second learner leaderboard.
- [ ] Given a participant opts out of public sharing, when Demo Day or showcase renders, then their identity and submission are absent from public views.
- [ ] Given a configured run/season/tenant budget is reached, when another content model call is requested, then atomic reservation denies it at 100%, the reason is visible, and deterministic/manual work remains available.

## 7. Out of scope

Replacing the existing Hub course or the Hackathon Season modules; automatic rewriting/publishing of course lessons; arbitrary SQL/code execution; AI-only grading or awards; guaranteed cross-border legal compliance; real-time translation without review; payment/prize disbursement; global public ranking; production data migration, deployment or main-branch push.

## 8. Open questions

- Which cohort in the single pilot tenant will join? Recommend one cohort of existing verified adult members. No cross-tenant or guest access until RLS, identity and privacy gates pass; Vishal decides.
- Which final outcome and dataset may be used for the pilot? Recommend synthetic/public data only, with no regulated or identifiable records; Vishal/course owner decides.
- Which final outcome and approved dataset should the pilot use, and can six weekend releases plus Demo Day fit in 45 days? Recommend cohort calendar in IST and synthetic/public data; Vishal/course owner decides.
- Should the six milestone groupings remain M1–M2, M3–M4, M5–M6, M7, M8, M9? Recommend this mapping as a planning scaffold; course owner approves actual tasks.
- Which locales should be enabled? Recommend approved Hub language packs only; exclude hackathon strings from auto-fill until speaker review; Vishal decides.
- Who approves final event scores and tie-breaks? Recommend named human judges, conflict declarations and appeal window; Vishal decides.
- When may minor learners or participants outside the host tenant join? Recommend keep both excluded until child-safety, RLS, identity and privacy/legal reviews pass; Vishal and privacy/legal owner decide.
- What AI provider and learner-data mode may be used? Recommend no learner submission LLM calls until P0 T2–T4, policy R6 budget hard-stop, privacy and evaluation gates pass; Vishal decides.
- Maximum per-season AI spend and participant cap? Recommend hard caps configured before publish; Finance/product owner decides.
- Freedom With AI remaining unknowns (locked Levels 2–6 exact prompts/deadlines, downloadable JSON bodies, attached PDFs) are listed in `research/freedomwithai_hackathon_s11.md`; use none as requirements until verified.


## Diagram: Course input to approved hackathon proposal

### Mermaid

```mermaid
sequenceDiagram
  actor O as Organizer
  participant B as Builder (browser)
  participant C as Published Course
  participant G as Shared Orchestrator
  participant H as Human Reviewer
  participant D as Hackathon domain
  O->>B: Select course + final outcome
  B->>B: Extract brief locally (Phase 1, ephemeral)
  B->>C: Resolve published module references
  C-->>B: Source IDs and draft/publication status
  B->>O: Show six milestone map + warnings
  O->>G: Save manually authored proposal
  G->>H: Request review (agent drafting is gated)
  H->>G: Approve exact proposal hash
  G->>D: Controller publishes after recheck
  D-->>O: Published season ID
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-43-30062" name="Course input to approved hackathon proposal"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Organizer" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Browser Builder" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="Published Course" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Orchestrator" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="Reviewer" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n5" value="Hackathon domain" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n0"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e6" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e7" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n5"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e8" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n5" target="n0"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```


## Diagram: Weekend level unlock

### Mermaid

```mermaid
sequenceDiagram
  actor L as Learner
  participant P as Hub page/API
  participant S as Cohort schedule
  participant DB as Postgres
  participant T as Scheduler
  L->>P: Open level URL
  P->>S: Read releaseAt and timezone
  P->>DB: Verify tenant, membership, published season
  P->>P: Compare nowUTC >= releaseAtUTC
  alt release reached
    P-->>L: Show task with local time and zone
  else before release
    P-->>L: Keep task locked
  end
  T-->>L: Best-effort reminder, schedule still controls unlock
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-20-51764" name="Weekend level unlock"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Learner" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Hub page/API" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="Schedule" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Postgres" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="Scheduler - notification only" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n0"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```



## 10/10 checklist

- Checked: required sections, paired diagrams, source constraints and Reviewer disposition are present in this document.
- Not checked: application behavior, migrations, production capacity, account-plan limits or legal compliance.
- Open questions: remaining findings, assumptions and policy choices documented above and in `08_REVIEWS.md`.
- Decisions asked: see `04_ARB_PACK.md`; this document does not authorize build, migration or deployment.

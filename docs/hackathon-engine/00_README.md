# Hackathon Engine — design pack

Version: 1.0 · 2026-12-09 · Size L · Status: Proposed design, not approved for build

This folder specifies a course-grounded Hackathon Engine for the AI-Powered Data Analytics 45-day journey. It extends the existing six-week + Week 0 season design and uses the shared platform orchestration architecture in `docs/PLATFORM_ORCHESTRATION_SPEC.md` v0.4; it does not create a second orchestrator. The first pilot is one tenant, existing registered adult learners only. Cross-tenant federation and unregistered global guests are blocked until RLS, identity, child-safety and privacy gates pass.

## Documents

1. [01_SDD.md](01_SDD.md) — product specification and acceptance criteria.
2. [02_DESIGN_LANGGRAPH.md](02_DESIGN_LANGGRAPH.md) — graph, agent boundaries, approvals, reliability and evaluation.
3. [03_DATA_AND_API.md](03_DATA_AND_API.md) — current model reuse and proposed additive records/API.
4. [04_ARB_PACK.md](04_ARB_PACK.md) — review context, decisions, options and risks.
5. [05_NFR.md](05_NFR.md) — measurable non-functional requirements and gates.
6. [06_THREAT_MODEL_FOR_REDTEAM.md](06_THREAT_MODEL_FOR_REDTEAM.md) — Reviewer red-team brief.
7. [07_BUILD_PLAN.md](07_BUILD_PLAN.md) — phased implementation and ownership.
8. [08_REVIEWS.md](08_REVIEWS.md) — Reviewer red-team findings incorporated in this revision.
9. [09_COMPONENT_DECISIONS.md](09_COMPONENT_DECISIONS.md) — tiered component decisions, costs, SWOT, Ikigai and DARE records.

## Ground rules

No code, schema, migration, deployment, or `main` push is authorized by this design pack. Agent-generated materials are drafts until a named human approves them. Existing `Journey`, `Level`, `Activity`, `Submission`, `Review`, `Rubric`, `XpLedger`, `Hackathon`, `Team`, and `HackathonEntry` remain canonical. Prices, provider choice, global eligibility, and legal/data residency decisions are unresolved.

## Evidence and uncertainty

The course map is read from `packages/db/prisma/seed-data-analytics.ts`; Modules 2–9 are currently unpublished/draft (`Level.isPublished = false`) and cannot be used as learner-facing default content. The Freedom With AI brief is outside this repo at `/Users/apple/Documents/My_Business/research/freedomwithai_hackathon_s11.md`. Freedom With AI portal facts and remaining unknowns are recorded in `research/freedomwithai_hackathon_s11.md`; they are reference material, not commitments for this Hub engine. The existing Hackathon Modules plan's Phase 1 can ship without AI; AI grading remains gated on P0 T2–T4 and the coach/provider decision.


## Diagram: System context

### Mermaid

```mermaid
flowchart LR
  Organizer[Course owner / organizer] --> Hub[AI Accelerator Hub]
  Learner[Existing adult learner] --> Hub
  Hub --> Course[Published Journey / Content]
  Hub --> Review[Submission / Review / Rubric]
  Hub --> Rank[Existing course and tenant ranks]
  Hub --> Orchestrator[Shared platform orchestration]
  Orchestrator --> Gateway[Governed AI Gateway - Phase 2 only]
  Hub --> Notify[Best-effort notifications]
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-14-45444" name="System context"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Organizer" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Learner" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="AI Accelerator Hub" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Course records" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="Review records" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n5" value="Existing /ranks" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n6" value="Shared orchestrator" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n7" value="AI Gateway (Phase 2)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n8" value="Notifications" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n5"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n6"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e6" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n6" target="n7"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e7" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n8"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```



## 10/10 checklist

- Checked: required sections, paired diagrams, source constraints and Reviewer disposition are present in this document.
- Not checked: application behavior, migrations, production capacity, account-plan limits or legal compliance.
- Open questions: remaining findings, assumptions and policy choices documented above and in `08_REVIEWS.md`.
- Decisions asked: see `04_ARB_PACK.md`; this document does not authorize build, migration or deployment.

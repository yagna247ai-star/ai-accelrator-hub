# Data and API design

| | |
|---|---|
| Version | 1.0, 2026-12-09 |
| Status | Proposed additive design; no schema changes made |
| Database | Postgres on Neon through Prisma |
| Principle | Reuse Hub records; engine stores workflow metadata and draft versions only |

## 1. Verified existing records

Opened `packages/db/prisma/schema.prisma` and domain code. Existing records include:

- Course: `Journey` → `Stage` → `Level` → `Activity` / `Content`; `Enrollment`, `Progress`, `ActivityProgress` track learners.
- Reviews: `Submission` has `tenantId`, `userId`, `progressId`, artifact fields, state; `Review` links submission, reviewer, optional `Rubric`, verdict, scores, feedback, AI marker and appeal fields. `Rubric` stores JSON dimensions and threshold.
- Hackathon: `Hackathon` has tenant/cohort, schedule fields, status, rubric code and result JSON; `Team`, `TeamMembership`, `HackathonEntry`, `PeerReview` provide team and entry data.
- Points: `XpLedger` has tenant/user, amount, source, course level/activity references and unique idempotency key. `apps/web/lib/domain/ranks.ts` is the ranking domain; retain existing course/institution rank semantics.
- Existing coach: `apps/web/lib/ai/coach.ts` uses active provider and redaction, but P0 T2–T4 are future prerequisite gates, not assumed completed.

Existing `Invitation` exists and must not be reused: it stores plaintext tokens, returns links in list output and invite acceptance can create ordinary tenant membership. Shared orchestration run/event/proposal contracts are specified in `PLATFORM_ORCHESTRATION_SPEC.md` but not built. Reuse them; do not create competing run/proposal/approval/audit tables absent an ADR proving the shared design insufficient.

## 2. Additive records to validate during implementation design

Do not create competing `HackathonEngineRun`, `HackathonEngineProposal`, `HackathonEngineApproval`, or `HackathonEngineAudit` models. The shared `PLATFORM_ORCHESTRATION_SPEC.md` already defines `orchestration_runs`, `domain_events`, signed `Proposal`, approvals and a checkpoint schema. These are not built yet; reuse them when implemented.

Event-specific additions require schema review because current records do not express all required behavior:

| Candidate addition | Need and limits |
|---|---|
| `HackathonWeek` | Already proposed in `HACKATHON_MODULES_SPEC.md`; use for six weekly releases and course source references. Confirm actual existence before editing schema. |
| Event invite token | Add only for same-tenant existing members; separate from legacy plaintext `Invitation`; hashed token, atomic use CAS, expiry/revoke and event scope. |
| Event participant/task evidence | Current `Submission.progressId` requires course progress and `HackathonEntry` is one final entry per team. Specify a reviewed additive link/association for per-week event evidence; do not pretend existing Submission supports it. No guest identity in Phase 1. |
| Judge score/conflict record | Current result flow has one decision and lacks independent score aggregation/conflict declaration/tie handling. Additive model or reviewed result format must capture each judge, rubric version, conflict, score and final confirmation. |
| Audit/outbox | Reuse shared platform transactional `domain_events` and audit contract; state change and audit event commit together. |

Any checkpoint schema follows platform D5: separate schema in same Neon DB, pooled connection cap, retention and size alert; approval, role and budget truth must always be re-read from business records.

## 3. API shape (proposed)

### Permission matrix

| Action | Required permission / rule | Additional check |
|---|---|---|
| Create/edit draft and configure schedule | `cohort:manage` | Same tenant and event cohort; audit in the state transaction. |
| Attach course material | `cohort:manage` | Existing file policy; no production PDF until scanner and isolated parser are verified. |
| Approve task/rubric proposal | `cohort:manage` plus designated course reviewer | Author cannot approve own proposal. |
| Global publish or bulk invite batch | `super_admin` plus a distinct `cohort:manage` approver | Dual control, signed proposal, re-authentication if supported. |
| Invite same-tenant adult member | `members:manage` | Distributed Redis limiter; atomic token CAS; `childStatus` confirms adult. |
| Judge/confirm results | `review:decide` | Conflict check and independent score entries. |
| Public showcase | Own artifact permission and explicit opt-in | `assertChildAllowed(..., showcase_publish)`; pilot is adult-only. |
| Read learner event data | Tenant-scoped event membership and read permission | No other event member private artifact. |

Bind to current permission implementation at build time. Commit privileged state change and audit record in one transaction; existing post-mutation `audit()` calls alone do not satisfy this requirement. Audit failure rolls back the privileged mutation.

- Create run: authorized organizer submits course/cohort ID, outcome and season parameters; Phase 1 brief extraction is browser-only. Later server file references are accepted only after AV/parser gate.
- Read run/proposal: scope by `tenantId` and permission; redact parser internals and model traces.
- Approve/reject proposal: accepts proposal ID, version/hash and decision; server recomputes authorization and precondition hash.
- Resume run: accepts owned proposal/run ID only; never accepts checkpoint thread ID.
- Publish: accepts approved proposal ID/hash; server revalidates schedule, journey publication, event uniqueness and budget; idempotent response.
- Invite creation/revoke/redeem: same-tenant existing adult members only in Phase 1; event-scoped hash, Redis rate limit, atomic use CAS and uniform error. Cross-tenant/guest enrollment is out of scope until federation gates.
- Learner level and standings: event membership authorization; calls existing submission, review and rank domains rather than duplicating them.

## 4. Invariants

1. Phase 1 is single-tenant: never relax `tenantId = ctx.tenantId`. RLS is not implemented/verified, so app filters are not defense in depth. Federation requires approved RLS, a Neon staging branch, non-owner DB role and adversarial tests before any cross-tenant route.
2. Proposal versions are immutable. Approval applies only to exact `preconditionHash` and version.
3. Model-generated content remains draft until authorized human approvals.
4. `Submission`, `Review`, `Rubric`, `XpLedger`, `HackathonEntry` and current rank calculations remain canonical.
5. Event invites require a separate event-scoped hashed token record, not legacy `Invitation`: 24-byte random token or stronger, one-time display, hash at rest, atomic SQL CAS redemption, generic unauthenticated error, expiry/revoke/cap, and distributed Redis rate limit. Redis must be configured; in-memory fallback is not abuse protection.
6. Store UTC instants and an IANA timezone; locale is presentation metadata only.
7. Retain only necessary consent evidence (policy version, actor, timestamp, purpose); full consent text/versioning policy needs privacy owner decision.
8. Files use existing file storage/security rules after confirmation; quarantine and deletion lifecycle must be designed before accepting uploads.

## 5. Migration and compatibility

No migration is drafted or applied. Builder must inspect all schema models, existing invite/member mechanisms, storage, review and auth routes. Migration plan must be additive, backfill-free where possible, tenant indexed, reversible where feasible, and reviewed before any apply. Existing weekend hackathons must continue to work without engine fields.


## Diagram: Submission and optional AI-assisted grading

### Mermaid

```mermaid
sequenceDiagram
  actor L as Learner
  participant API as Submission API
  participant R as Review domain
  participant P as Governance policy
  participant M as Model Gateway
  participant H as Human reviewer
  participant DB as Postgres
  L->>API: Submit evidence
  API->>DB: Persist submission idempotently
  API->>P: Check purpose, tenant, age, policy
  alt AI disabled or denied
    P-->>R: Deterministic/manual review path
  else approved AI assist
    P->>M: Redacted evidence + approved rubric
    M-->>R: Suggested evidence-linked feedback
  end
  R->>H: Human decision / appeal path
  H->>DB: Record Review and audit transactionally
  DB-->>L: Verdict, feedback, appeal controls
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-43-30659" name="Submission and optional AI-assisted grading"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Learner" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Submission API" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="Review domain" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Governance policy" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="AI Gateway" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n5" value="Human reviewer" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n6" value="Postgres" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n6"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e6" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n5"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e7" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n5" target="n6"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e8" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n6" target="n0"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```


## Diagram: Global invite and join (Phase 1 restricted)

### Mermaid

```mermaid
sequenceDiagram
  actor A as Same-tenant adult organizer
  participant I as Invite service
  participant R as Redis rate limiter
  participant DB as Postgres
  actor L as Existing adult learner
  A->>I: Create event-scoped invite
  I->>DB: Store token hash, expiry, use cap
  I-->>A: Show raw token once
  L->>I: Redeem while authenticated
  I->>R: Distributed rate limit
  I->>DB: Check tenant, adult status, event, atomic CAS
  alt all checks pass
    DB-->>L: Add event membership only
  else check fails
    DB-->>L: Uniform rejection, no metadata
  end
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-43-81376" name="Global invite and join (Phase 1 restricted)"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Organizer" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Invite service" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="Redis limiter" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Postgres" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="Existing adult learner" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n0"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e6" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e7" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```


## Diagram: Conceptual data model (existing and proposed)

### Mermaid

```mermaid
erDiagram
  TENANT ||--o{ COHORT : contains
  JOURNEY ||--o{ LEVEL : defines
  COHORT ||--o{ HACKATHON : hosts
  HACKATHON ||--o{ HACKATHON_WEEK : schedules
  LEVEL ||--o{ HACKATHON_WEEK : source_reference
  HACKATHON ||--o{ TEAM : has
  TEAM ||--o| HACKATHON_ENTRY : submits
  USER ||--o{ SUBMISSION : creates
  SUBMISSION ||--o{ REVIEW : reviewed_by
  RUBRIC ||--o{ REVIEW : scores_with
  USER ||--o{ XP_LEDGER : earns
  HACKATHON ||--o{ EVENT_INVITE : proposed_addition
  USER ||--o{ EVENT_PARTICIPANT : proposed_addition
  HACKATHON ||--o{ EVENT_PARTICIPANT : proposed_addition
  ORCHESTRATION_RUN ||--o{ PROPOSAL : shared_platform
  PROPOSAL ||--o{ APPROVAL : shared_platform
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-45-85852" name="Conceptual data model (existing and proposed)"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Tenant" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Cohort" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="Journey" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Level" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="Hackathon" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n5" value="HackathonWeek" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n6" value="Team" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n7" value="HackathonEntry" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n8" value="User" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n9" value="Submission" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n10" value="Review" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n11" value="Rubric" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n12" value="XpLedger" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="440" width="190" height="60" as="geometry" /></mxCell><mxCell id="n13" value="EventInvite (new)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="440" width="190" height="60" as="geometry" /></mxCell><mxCell id="n14" value="EventParticipant (only if needed)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="440" width="190" height="60" as="geometry" /></mxCell><mxCell id="n15" value="OrchestrationRun (shared)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="440" width="190" height="60" as="geometry" /></mxCell><mxCell id="n16" value="Proposal (shared)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="570" width="190" height="60" as="geometry" /></mxCell><mxCell id="n17" value="Approval (shared)" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="570" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n2" target="n3"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n5"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n5"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n6"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e6" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n6" target="n7"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e7" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n8" target="n9"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e8" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n9" target="n10"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e9" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n11" target="n10"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e10" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n8" target="n12"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e11" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n13"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e12" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n8" target="n14"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e13" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n4" target="n14"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e14" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n15" target="n16"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e15" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n16" target="n17"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```



## 10/10 checklist

- Checked: required sections, paired diagrams, source constraints and Reviewer disposition are present in this document.
- Not checked: application behavior, migrations, production capacity, account-plan limits or legal compliance.
- Open questions: remaining findings, assumptions and policy choices documented above and in `08_REVIEWS.md`.
- Decisions asked: see `04_ARB_PACK.md`; this document does not authorize build, migration or deployment.

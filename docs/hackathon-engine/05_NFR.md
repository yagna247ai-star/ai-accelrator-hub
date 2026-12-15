# Non-functional requirements — Hackathon Engine

| | |
|---|---|
| Version | 1.1, 2026-12-09 |
| Status | Proposed measurable gates; no NFR is claimed met |
| Scope | Phase 1 single-tenant adult/manual season; later phases add separate gates |

## Measurement contract

Each result reports environment, build SHA, sample size, workload, percentile, pass/fail and evidence path. Test with staging data only; staging Neon branch and preview/prod DB separation are prerequisites. Existing production baseline is Vercel + Neon US-East per `docs/PRODUCTION_DATABASE.md`; actual current plan/SLA and PITR limits are unverified. `vercel.json` has a daily `/api/cron/i18n-fill`; engine strings must be excluded until language speaker-review is approved.

## Requirements

| ID | Phase | Requirement and measurable target | Verification |
|---|---|---|---|
| NFR-01 | 1 | Learner season/level read p95 ≤ 800 ms over 30-minute load at 50 RPS and 300 virtual users; report cold and warm separately. | k6 or equivalent against staging; 10k requests. Target is proposed, not measured. |
| NFR-02 | 1 | Submission persist p95 ≤ 1 s at 20 writes/sec; no accepted response without durable record. | 1,000 staged submissions; compare API receipts to DB rows. |
| NFR-03 | 1 | Schedule unlock eligibility is correct on 100% of 10,000 test reads around release boundaries; cached responses may not expose early or hide released content beyond 60 seconds. | Frozen-clock tests at ±1s, time-zone/date-line cases, inspect Cache-Control; disable cron for 24h. |
| NFR-04 | 1 | Monthly availability target 99.5% for learner pages is a product objective only; no claim until plan/SLA is known. Error budget ≤3h39m per 30.4-day month. | External HTTPS probe every minute for 30 days; separate app errors from monitor outages. |
| NFR-05 | 1 | Same-tenant authorization: 100% of protected API cases deny wrong tenant, wrong role, revoked event access and private artifact reads. | Generated IDOR suite with ≥500 negative requests and zero data bytes returned. |
| NFR-06 | 1 | Adult-only gate: 100% of invite joins with missing `UserSetting`, `ageBand != adult`, pending/revoked consent or unknown status are denied server-side. | Unit + API tests over all statuses; prove no `UserSetting` upsert silently defaults adult. |
| NFR-07 | 1 | Distributed invite limiter: 100 parallel wrong-token attempts across ≥2 app instances remain within configured Redis threshold; a `maxUses=1` invite has exactly one successful concurrent redemption. | Staging Redis integration/race test; health endpoint reports configured. No production invite before this passes. |
| NFR-08 | 1 | Audit: every privileged state change and audit row commit atomically; zero state changes persist when audit write is forced to fail. | Transaction integration tests for create, approve, publish, invite, judge, revoke. |
| NFR-09 | 1 | Preview deployments cannot connect to Production Neon; all schema work targets staging branch; 100% of preview env checks fail closed if production URL is present. | Vercel env audit and preview smoke with DB connection guard; no migration until proof. |
| NFR-10 | 1 | Accessibility: axe scan zero critical/serious violations; keyboard-only and VoiceOver or NVDA user completes create draft, submit, review and event join with no blocker. | Automated axe + documented manual protocol per supported browser. Target WCAG 2.2 AA. |
| NFR-11 | 1 | Language: only speaker-approved locale pack is rendered; Hackathon Engine strings are excluded from automated i18n fill until enabled. 100% of displayed dates include local timezone label. | Translation build test, cron fixture, screenshots in all enabled locales. |
| NFR-12 | 1 | Privacy: no public event view includes participant without explicit opt-in; no minor may join pilot; event APIs return only tenant/event-authorized fields. | Response snapshot and adversarial privacy tests over adult/minor/private/opt-in states. |
| NFR-13 | 1 | Backup/recovery: target RPO ≤15 min/RTO ≤4 h only if actual Neon plan supports it; restore 1 staging snapshot quarterly and verify 100% event/proposal references. | Restore drill and provider-plan evidence. Until proven, NFR remains open and production schema change NO-GO. |
| NFR-14 | 1 | No feature changes current `/ranks` scope or points. XP is awarded once per idempotency key; all tie/placement decisions are human-recorded and auditable. | Duplicate replay test; compare before/after rank behavior and event placement audit. |
| NFR-15 | 2 | Generation request returns accepted response p95 ≤2s; end-to-end duration ≤10 minutes p95 and ≤30 min max for agreed input size. | 100 synthetic runs, fixed input-size limit, report cold/warm. Async mechanism must be selected first. |
| NFR-16 | 2 | Course parser caps: ≤10 files/run, ≤25 MB/file, ≤100 pages/file, ≤250 MB total; parser CPU ≤60s/file, memory ≤512 MB; reject beyond caps. | Malformed/PDF bomb/CSV corpus in isolated worker. These are proposed starting limits. |
| NFR-17 | 2 | AV/sandbox fail closed: 100% infected, timeout, missing scanner or parser exception cases produce no model call and no published artifact. Parser has no network and no application secrets. | 100 malicious fixture cases; network/env canary test. ClamAV host and isolated zero-secret worker are prerequisites. |
| NFR-18 | 2 | Source grounding: ≥99% citation references resolve to exact source IDs/sections; zero answer-key fields reach model context; unsupported claims in release corpus = 0. | 200 generated statements, deterministic citation audit and answer-key canaries. |
| NFR-19 | 2 | Content/model budgets atomically stop at 100% across run, season and tenant; reserve before call; max 3 transport retries per call, 1 total repair per run, ≤2 concurrent generation runs/tenant. | Parallel budget race and retry amplification tests. Blocked until shared policy R6 covers `content`. |
| NFR-20 | 2 | Model output schema validity ≥99% after the single repair pass; no model node has apply/publish/invite-send tool. | Fake-model tool registry assertion plus 1,000 output corpus. |
| NFR-21 | 2 | Run resume: 100/100 synthetic interrupted approvals survive process restart without lost proposal; stale, unsigned, expired, cross-tenant or replayed approval is rejected 100%. | Staging Neon spike and tamper/replay suite. Uses shared orchestration stores; checkpoint is not authorization. |
| NFR-22 | 2 | Checkpoint schema storage ≤100 MB for pilot and ≤3 pooled connections; retention ≤30 days unless legal hold; alert at 70 MB and deletion verified. | Neon metrics, connection audit, 30-day retention simulation. Platform D5 storage choice remains subject to spike. |
| NFR-23 | 2 | Model cost is capped with explicit USD ceiling per run and season set before start; warning at 80%, deny all model calls at 100%. No numeric dollar cap is approved yet. | Fake provider returns usage; concurrent calls cannot overrun reserved limit. Price/provider measurement required. |
| NFR-24 | 2 | Observability alerts: failed run within 5 min, stuck run at 30 min, budget at 80%, checkpoint at 70%, 3 missed scheduler ticks; alert sink delivery ≥99/100 in drill. | Controlled alert drills. Scheduler lateness affects notices only, not state. |
| NFR-25 | 2 | Every run has redacted trace with run ID, tenant ID, engine/prompt version, node, provider/model, token/cost, retry and status; zero raw learner text, invite tokens or secrets in 10k log samples. | Log canary/secret scanner and trace completeness test. Do not ship prompts to LangSmith; platform D6 says DB traces only. |
| NFR-26 | 3 | AI grading remains off until labeled evaluation has ≥200 examples, rubric agreement ≥0.8 weighted kappa, serious harmful/PII leak =0, and subgroup review approved. | Independent Reviewer evaluation report; threshold can be tightened by product/privacy owner. |

## Costs and hosting facts

Vercel pricing page checked 2026-12-09 displayed Pro at $20/user/month with $20 usage credit; this does not establish that Pro gives the required background queue, SLA or deployment configuration. Neon is usage-based; actual account plan, region, PITR and connection limits were not queried. Upstash pricing page checked 2026-12-09 stated 250 MB/500K commands free and $0.20/100K commands beyond. See `09_COMPONENT_DECISIONS.md` for all estimated tiers and source links.

## Blocking gates

Phase 1 cannot begin migration/code until preview-production DB separation, staging Neon, Redis configured for invite limiter, child-safety enforcement, RBAC tests, transactional audit, and score model are specified. Phase 2 also requires AV/parser isolation, answer-key stripping, shared gateway policy hard stop, async execution capacity and LangGraph durability evidence. Phase 3 requires learner-data approval and independent fairness/evaluation review.

## Diagram: Deployment topology (pilot vs gated services)

### Mermaid

```mermaid
flowchart TB
  Dev[Local development] --> Preview[Vercel Preview]
  Preview --> Stage[(Neon staging branch only)]
  Prod[Vercel Production] --> ProdDB[(Neon production)]
  Preview -. forbidden .-> ProdDB
  subgraph Phase1
    Web[Next.js application]
    Redis[Configured Redis limiter]
    Mail[Existing mail adapter]
  end
  Web --> Stage
  Web --> Redis
  Web --> Mail
  subgraph Phase2Gated[Phase 2 gated]
    Worker[Isolated parser / async worker]
    AV[ClamAV]
    Gateway[AI gateway]
    Checkpoint[(Shared checkpoint schema)]
  end
  Worker --> AV
  Worker --> Gateway
  Gateway --> Checkpoint
```

### diagrams.net source (mxfile XML)

```xml
<mxfile host="app.diagrams.net" modified="2026-12-09T11:30:00.000Z" agent="OpenMausBot Architect" version="24.7.17" type="device"><diagram id="hce-45-95699" name="Deployment topology (pilot vs gated services)"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0"><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="n0" value="Developer environment" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n1" value="Vercel Preview" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n2" value="Neon staging branch" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n3" value="Vercel Production" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="50" width="190" height="60" as="geometry" /></mxCell><mxCell id="n4" value="Neon production" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n5" value="Next.js app" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n6" value="Redis limiter" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n7" value="Mail adapter" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="180" width="190" height="60" as="geometry" /></mxCell><mxCell id="n8" value="Isolated worker" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n9" value="ClamAV" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="290" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n10" value="AI Gateway" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="540" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="n11" value="Checkpoint schema" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="790" y="310" width="190" height="60" as="geometry" /></mxCell><mxCell id="e0" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n0" target="n1"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e1" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e2" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n1" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e3" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n3" target="n4"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e4" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n5" target="n2"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e5" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n5" target="n6"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e6" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n5" target="n7"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e7" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n8" target="n9"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e8" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n8" target="n10"><mxGeometry relative="1" as="geometry" /></mxCell><mxCell id="e9" value="" style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=1;" edge="1" parent="1" source="n10" target="n11"><mxGeometry relative="1" as="geometry" /></mxCell></root></mxGraphModel></diagram></mxfile>
```



## 10/10 checklist

- Checked: required sections, paired diagrams, source constraints and Reviewer disposition are present in this document.
- Not checked: application behavior, migrations, production capacity, account-plan limits or legal compliance.
- Open questions: remaining findings, assumptions and policy choices documented above and in `08_REVIEWS.md`.
- Decisions asked: see `04_ARB_PACK.md`; this document does not authorize build, migration or deployment.

# Architecture Drawings (text version)

| | |
|---|---|
| Document | 01 of 7 in `docs/architecture/platform-orchestration/` |
| Version | 1.0, 2026-12-02 |
| Polished version | `hub-orchestration-architecture.html` (five figures, light and dark). This file holds the same five figures as Mermaid so they stay reviewable and versioned in the repository. Mermaid renders on GitHub and in most Markdown viewers. |
| Key | Solid box = plain code. `((model))` suffix in a label = a step where a model drafts or flags. `GATE` = a human decides before anything continues. |

## F1. Layers and trust boundaries
**Claim:** the only arrow into the domain functions comes from an approved proposal. The scheduler only wakes the dispatcher.

```mermaid
flowchart TB
  subgraph B[Browser]
    INBOX[Approvals inbox and console]
    LEARN[Learner pages: This week, hackathon, feed]
  end
  subgraph V[Next.js on Vercel - Node, 300 s per call]
    DISP[Dispatcher - private Schedule, every 15 min]
    ROUTES[Route handlers: sign-in, permission, limits]
    ENG[Supervisor and engine graphs - LangGraph]
  end
  DOM[Domain functions - the only writers: setup, cohorts, journeys, hackathon, feed, XP and badges, audit, notify]
  subgraph PG[Neon Postgres - one database]
    APP[(app tables)]
    EVT[(events - outbox)]
    TMR[(timers - notify only)]
    RUN[(runs, proposals, traces)]
    CKP[(checkpoints - own schema)]
  end
  GW[AI gateway - the only path to a model]
  SCH[Vercel Schedules]
  INBOX -- approve or resume by proposal id --> ROUTES
  LEARN -- read; time gates computed here --> ROUTES
  SCH -- tick --> DISP
  DISP -- fire due timers, drain events --> ENG
  ROUTES -- resume --> ENG
  ENG -- apply an approved proposal, nothing else --> DOM
  ENG -- drafts and summaries only --> GW
  ENG --> CKP
  ENG --> RUN
  DOM -- change plus event in one transaction --> APP
  DOM --> EVT
  DISP --> TMR
```

## F2. The chain of engines and the loop that closes it
**Claim:** engine 6 turns results into proposals for engines 1 to 5; the owning engine applies an accepted one under its own gate. Unit is drawn but deferred.

```mermaid
flowchart LR
  SUP[Platform supervisor: routes events, budgets, kill switch, approvals inbox]
  E1[1 Institution: six setup steps, launch, health sweep]
  E2[2 Unit - deferred until a second institution needs it]
  E3[3 Cohort: plan, enrol, run, at-risk watch]
  E4[4 Cohort to course: readiness, date map, weekly plan]
  E5[5 Hackathon: template to results - built first]
  E6[6 Results and feedback: awards, themes, report]
  SUP -.-> E1
  E1 -- institution.ready --> E2
  E2 -- unit.ready --> E3
  E3 -- cohort.ready --> E4
  E4 -- course.assigned / course.completed --> E5
  E5 -- hackathon.closed --> E6
  E6 -. improvement proposals - approved by a person, applied by the owning engine .-> E1
  E6 -.-> E3
  E6 -.-> E4
  E6 -.-> E5
```

## F3. One change, from event to applied
**Claim:** the two safety steps are 7 (check the data is unchanged) and 8 (apply through the ordinary domain function). A model appears only at step 4.

```mermaid
sequenceDiagram
  participant D as Domain function
  participant O as Outbox and Dispatcher
  participant S as Supervisor
  participant G as Engine graph
  participant P as Person (approvals inbox)
  D->>O: 1 change and event, one transaction
  O->>S: 2 drain events and due timers
  S->>G: 3 start or resume the thread (budget and kill switch checked)
  G->>G: 4 plain code reads data; a model may draft a proposal
  G-->>P: 5 GATE: interrupt, state checkpointed, proposal signed
  P->>G: 6 approve, edit then approve, or reject (needs the action's permission)
  G->>G: 7 resume; precondition hash must still match, else stop
  G->>D: 8 apply the stored change via the domain function (audit names person and engine)
  D->>O: new event
```

## F4. Time-gated state: derive it on read
**Claim:** the arrow from the timer to the visible state is removed; correctness no longer depends on the scheduler.

```mermaid
flowchart LR
  subgraph R[Rejected: a timer sets the status]
    P1[Pinger or schedule - may be late] --> T1[Timer row due 13:30] --> E1x[Engine sets released] --> L1[Learner page reads flag]
  end
  subgraph C[Chosen: computed when read]
    SD[Schedule data: release at 13:30] --> L2[Learner page: now >= release?] --> V2[Challenges shown exactly at 13:30]
    P2[Schedule and timer] -. notification only .-> N2[Reminder or announcement]
  end
```

## F5. The Hackathon engine
**Claim:** three human gates and two model steps; no node lets a model score, rank or award a prize.

```mermaid
flowchart LR
  A[Instantiate: template and dates from the cohort calendar]
  B[Fill story - model]
  C[Generate data - deterministic script]
  D{{GATE: named SLN mentor signs off every challenge and key}}
  E[Publish - blocked until signed]
  F[Run the week - phases computed from the clock]
  G[Watch - model flags leaks; a mentor decides]
  H[Judging prep - auto-scores; summaries shown after judges score]
  I{{GATE: results confirmed after the 24 h appeal window; second approver for the prize}}
  J[Hand off: hackathon.closed to engine 6]
  A --> B --> C --> D --> E --> F --> G --> H --> I --> J
```

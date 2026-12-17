# Capability Placement and Harder Tiers — Specification (Phases 2 to 4)

| | |
|---|---|
| Version | 1.0, 2026-12-17 |
| Trigger | "We need to harden the tasks and activities based on their skills capabilities." Plus the capability plan after Phase 1: self-assessment and a placement check, a capability matrix with scores, staff templates with automatic assignment and staff override, and harder versions of levels. "Both together": templates and automatic assignment ship in one release. |
| Builds on | `docs/CAPABILITY_CLAIMS_SPEC.md` (Phase 1: skills, lexicon, level-skill map, resume claims), `docs/CHILD_SAFETY_POLICY.md` |
| Code | `apps/web/lib/domain/capabilityPlacementCore.ts` (new, pure: ratings, placement bank and grading, scores, tier rules, hardening). `apps/web/lib/domain/capabilityPlacement.ts` (new: ratings, placement, matrix, templates, assignment, override, badge). `apps/web/lib/domain/journey.ts` (tier badge at first completion; guided steps for the learner's tier). `apps/web/app/(app)/levels/[code]/days/[day]/page.tsx` (tier banner and hardened day). `apps/web/app/(app)/capability/page.tsx` and `components/capability/*` (learner). `apps/web/app/(app)/admin/capability/page.tsx` (staff). Routes under `apps/web/app/api/v1/capability/`. Migration `0041_capability_tiers`. |
| Tests | `apps/web/test/capability-placement-core.test.ts` (pure, new). `apps/web/test/capability-placement.test.ts` (DB, new). |

---

## 1. Problem

Phase 1 records which skills a resume shows. Nothing uses that yet. A learner who already writes SQL every day still gets the same step-by-step plan as a beginner, and has no way to prove what they know. Staff cannot see who is strong at what, and cannot give a strong learner a harder version of a level.

## 2. Solution

```
evidence ──────────────────────────► skill score (0–100) ──► tier for each level ──► the day page
  resume claims (Phase 1)                 │                    standard | advanced       standard: as today
  self-rating (new)                       │                    auto, or set by staff      advanced: no plans, no code
  placement check (new)                   └► matrix for the learner and for staff          answers; same XP; a badge
```

## 3. Behaviour

### 3.1 Self-rating

1. A learner rates each of the nine skills: None, Basic, Working or Strong.
2. The rating is stored as a score: None 0, Basic 33, Working 67, Strong 100.
3. Saving again replaces the earlier ratings. A skill left unrated keeps no row.

### 3.2 Placement check

1. One check per skill: four multiple-choice questions from a fixed bank in code.
2. The browser gets the questions and choices only. The correct answers never leave the server.
3. The score is the share of correct answers, 0 to 100. The latest attempt is kept.
4. One attempt per skill in any 24 hours. An earlier attempt inside that window is refused with the time it opens again.
5. A wrong-length or malformed answer list is refused, and nothing is stored.

### 3.3 Skill score

For each skill: `round(0.7 × placement + 0.2 × resume + 0.1 × self)`, where:

- placement: the latest placement score, or 0;
- resume: 100 for a `claimed` resume claim on any level, 50 for `unconfirmed` only, else 0;
- self: the self-rating score, or 0.

A placement check is needed to reach the default threshold: a resume claim and a Strong self-rating alone give 30. The evidence that produced each score is shown next to it.

### 3.4 Tier templates

1. Every published level of the pilot journey has one harder tier, the **advanced** tier. Its template has: a name, a main skill, a threshold (default 70), the hardening rules (§3.6), and an on/off switch.
2. When staff have not saved a template, a default is built from the level: the main skill is the first skill found in the level's title (else the first skill the level maps to). The name comes from that skill: SQL "Advanced SQL Analyst", Python "Python Data Developer", Data cleaning "Data Quality Specialist", Data modelling and pipelines "Data Pipeline Engineer", Visualisation "BI Developer", Machine learning "ML Practitioner", AI for analytics "AI Analytics Specialist", Data fundamentals "Senior Data Analyst", Communication "Insights Lead". All four rules are on.
3. A level with no mapped skill has no default tier.
4. Staff may change the name (3 to 60 characters), the main skill (one of the nine), the threshold (1 to 100), any rule, and switch the tier off.

### 3.5 Assignment

1. When a learner first opens a day of a pilot level, their tier for that level is decided and stored: **advanced** if the template is on and the score of its main skill is at or above its threshold, else **standard**.
2. A stored tier does not change when scores change later. A learner is never moved mid-level by new evidence.
3. Staff may set a learner's tier for a level to standard or advanced at any time, or clear it so the next visit decides again. Their choice is stored as `staff`.
4. A learner on the advanced tier may step down to standard for that level. A learner cannot step themselves up.
5. Levels outside the pilot journey are always standard, and nothing is stored for them.
6. No level is skipped. The tier changes how a level's days are presented, never which levels a learner must finish.

### 3.6 Hardening (the advanced tier)

Applied when the page is built, from the same stored content. Nothing is copied.

| Rule | Effect |
|---|---|
| `plans` | In the lesson, each numbered step plan under "Let's solve it" is replaced by one line: work out the steps yourself. |
| `code` | A guided step's code snippet is removed, and copyable commands in code languages (sql, python, dax, m, excel) are removed. Shell and PowerShell setup commands stay. |
| `fixes` | A guided step's "If it does not work" list is removed. |
| `samples` | A guided step's "What you should see" list is removed. |

Every check is unchanged, and so are the points: the same XP as the standard tier (decision D2 of Phase 1). The page says which tier the learner is on, and offers "Use the standard version".

### 3.7 Badge

The first time a learner completes a level on the advanced tier, they earn a gold badge named after the tier, for example "Advanced SQL Analyst". It carries no XP bonus. A badge is awarded once.

### 3.8 Matrix

- Learner: their nine skill scores with the evidence behind each, and their tier on each pilot level they have opened.
- Staff: every learner of the tenant (only their own cohort for staff assigned to one) by skill score, with each learner's tier per level and the control to override it.

### 3.9 Access

| Action | Who |
|---|---|
| Self-rating, placement check, own matrix, step down | Any learner (`learn:self`), adults and minors |
| Resume claims (Phase 1) | Adult learners only, unchanged |
| View the staff matrix and templates | `cohort:read` |
| Edit templates, override a learner's tier | `cohort:manage` |

Every read and write is scoped to the caller's tenant.

## 4. Data

Migration `0041_capability_tiers`, additive: three new tables, nothing else changes.

```prisma
model SkillRating {
  id        String   @id @default(cuid())
  tenantId  String
  userId    String
  skill     String   // one of the nine skills
  source    String   // self | placement
  score     Int      // 0..100
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([tenantId, userId, skill, source])
  @@index([tenantId, userId])
  @@map("skill_ratings")
}

model LevelTier {
  id          String   @id @default(cuid())
  tenantId    String
  levelId     String
  name        String
  skill       String
  threshold   Int      @default(70)
  rules       String   // JSON { plans, code, fixes, samples }
  active      Boolean  @default(true)
  updatedById String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  @@unique([tenantId, levelId])
  @@map("level_tiers")
}

model TierAssignment {
  id        String   @id @default(cuid())
  tenantId  String
  userId    String
  levelId   String
  tier      String   // standard | advanced
  mode      String   // auto | staff | learner
  setById   String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  @@unique([tenantId, userId, levelId])
  @@index([tenantId, levelId])
  @@map("tier_assignments")
}
```

Tier badges are rows of the existing `badges` table, code `adv-<levelId>`, created when first earned.

## 5. Routes

| Method and path | Body or query | Returns |
|---|---|---|
| `GET /api/v1/capability/me` | | the learner's matrix |
| `POST /api/v1/capability/self` | `{ ratings: { [skill]: 0..3 } }` | the learner's matrix |
| `GET /api/v1/capability/placement?skill=` | | questions without answers, and when the next attempt opens |
| `POST /api/v1/capability/placement` | `{ skill, answers: number[] }` | `{ score, correct, total }` |
| `POST /api/v1/capability/tier` | `{ levelCode, tier: 'standard' }` | the stored tier |
| `GET /api/v1/capability/staff` | | templates and the staff matrix |
| `PUT /api/v1/capability/templates` | `{ levelCode, name, skill, threshold, rules, active }` | the saved template |
| `PUT /api/v1/capability/override` | `{ userId, levelCode, tier: 'standard' \| 'advanced' \| null }` | the stored tier, or none |

## 6. Acceptance criteria

- [x] AC-1: Given ratings for some skills, when the learner saves them, then each rated skill is stored as 0, 33, 67 or 100, unrated skills keep no row, and saving again replaces the earlier ratings.
- [x] AC-2: Given a skill, when the learner opens its placement check, then they get four questions with choices and no answers anywhere in the response.
- [x] AC-3: Given answers, when the learner submits them, then the score is the share correct (0 to 100), it is stored as the latest placement score, and a wrong-length answer list is refused with nothing stored.
- [x] AC-4: Given a placement attempt less than 24 hours ago for that skill, when the learner submits again, then it is refused and the earlier score is unchanged.
- [x] AC-5: Given placement, resume and self evidence, when scores are computed, then each skill's score is round(0.7 × placement + 0.2 × resume + 0.1 × self), resume counts 100 claimed and 50 unconfirmed, and missing evidence counts 0.
- [x] AC-6: Given no saved template, when templates are listed, then each pilot level with a mapped skill has a default advanced tier named from its main skill, threshold 70 and all rules on; a level with no mapped skill has none.
- [x] AC-7: Given a learner whose main-skill score meets the threshold, when they first open a day of that level, then advanced is stored with mode auto; below the threshold, or with the template off, standard is stored.
- [x] AC-8: Given a stored tier, when the learner's scores change, then the stored tier does not change.
- [x] AC-9: Given staff with `cohort:manage`, when they set or clear a learner's tier, then it is stored with mode staff or removed; staff with only `cohort:read` and learners are refused.
- [x] AC-10: Given a learner on advanced, when they step down, then standard is stored with mode learner; a request to step up is refused.
- [x] AC-11: Given the advanced tier with all rules on, when a day is built, then the lesson's step plans are replaced by one line, guided steps lose code snippets, code-language commands, fixes and samples, shell commands stay, and every check is unchanged.
- [x] AC-12: Given a learner who completes a level on the advanced tier, when completion is recorded, then they get the tier's gold badge once, with no XP bonus; on the standard tier they get no tier badge.
- [x] AC-13: Given staff editing a template, when the name, skill, threshold or rules are invalid, then it is refused and nothing changes; a learner editing a template is refused.
- [x] AC-14: Given two tenants, when staff list the matrix or a learner reads their scores, then only rows of the caller's tenant appear; staff assigned to a cohort see only that cohort's learners.
- [x] AC-15: Given a minor learner, when they rate themselves or take a placement check, then it works; the resume route still refuses them.
- [x] AC-16: Given a level outside the pilot journey, when its day opens, then the tier is standard and no assignment is stored.
- [x] AC-17: Given migration 0041 on a database at 0040, when it is applied, then three tables are added and existing rows are unchanged.

## 7. Out of scope

- More than one harder tier per level.
- Journeys other than Data Analytics.
- Questions written by staff in the app. The bank is in code; a later spec may move it to the database.
- Changing XP for harder tiers.
- Translating the hardened lesson. A learner on the advanced tier reads it in English until a translation of the hardened text exists.

## 8. Decisions

- **E1 (owner):** Templates and automatic assignment ship together.
- **E2 (owner, Phase 1):** Assignment is automatic, and staff can override it. The pilot is the Data Analytics journey.
- **E3 (owner, Phase 1 D2):** No skipping. The harder version has a higher-level name, the same XP, and a badge.
- **E4 (default, by Claude):** The harder version is a tier of the same level, not a copied level. One progress record, one unlock order, no copied content to keep in step.
- **E5 (default):** Hardening is derived from the stored content by four rules, so new content is hardened automatically. Checks never change.
- **E6 (default):** Score weights 70% placement, 20% resume, 10% self. Without a placement check a learner cannot reach the default threshold.
- **E7 (default):** A level's tier is decided by its main skill only.
- **E8 (default):** The tier is fixed at first visit; staff can change it any time; a learner can only step down.
- **E9 (default):** Self-rating and placement are open to minors. They store ratings only, no documents. The resume stays adults only.
- **E10 (default):** Four questions per skill, one attempt per skill per 24 hours, latest attempt kept.
- **E11 (default):** `cohort:read` views the staff matrix; `cohort:manage` edits templates and overrides tiers.

# Capability Claims from a Resume — Specification (Phase 1)

| | |
|---|---|
| Version | 1.0, 2026-12-16 |
| Trigger | "When storing data we should parse it which level it required and those only need to store." Plus the capability plan: resume upload now, skill-to-level map built automatically, placement later. |
| Builds on | `docs/PERSONALISED_JOURNEY_BUSINESS_SPEC.md`, `docs/PROFILE_TOOLS_SPEC.md`, `docs/DOMAIN_ANALYTICS_JOURNEYS_SPEC.md`, `docs/CHILD_SAFETY_POLICY.md` |
| Code | `apps/web/lib/domain/capabilityCore.ts` (new, pure: skill lexicon, level-skill map, resume parse). `apps/web/lib/domain/capabilityClaims.ts` (new: save, list, delete claims). `apps/web/app/api/v1/capability/claims/route.ts` (new: GET, DELETE). `apps/web/app/api/v1/capability/resume/route.ts` (new: POST parse). `packages/db/prisma/schema.prisma` (new model `SkillClaim`). `packages/db/prisma/migrations/0037_skill_claims/migration.sql` (new). |
| Tests | `apps/web/test/capability-core.test.ts` (pure, new). `apps/web/test/capability-claims.test.ts` (DB, new). |

---

## 1. Problem

Learners on the Data Analytics journey all start at Level 1, whatever they already know. We have no structured record of what a learner can do, so we cannot suggest a starting point, adjust support, or offer harder versions. A learner's resume holds that information, but keeping the whole document would store personal data we do not need.

## 2. Solution

Parse the resume once, in memory, and keep only what matters for the levels:

```
resume text ──► parse (in memory) ──► skills found ──► map to levels ──► store SkillClaim rows
                  │                                                        │
                  └── raw text discarded when the request ends             └── only: skill, level, status, source, date
```

The skill-to-level map is not written by hand. It is derived from the level topics already stored on each level (`Level.tags`, seeded from the Data Analytics syllabus). No human sign-off step is part of the map.

## 3. Behaviour

### 3.1 The skill list (fixed, nine skills)

`SQL`, `Python`, `Data cleaning`, `Data modelling and pipelines`, `Visualisation`, `Machine learning`, `AI for analytics`, `Data fundamentals`, `Communication`.

The list is fixed in code. A skill outside the list is never stored.

### 3.2 Automatic skill-to-level map

1. For each published level in the journey, read its topics from `Level.tags`.
2. Match each topic against the skill lexicon (§3.3). A topic can match several skills.
3. A level's required skills are the union of its topic matches.
4. A topic that matches no skill is recorded as unmapped in the map output (for staff reporting). It does not block anything.
5. The map is recomputed from the stored level topics whenever it is needed. Nothing is cached in a table.

### 3.3 Skill lexicon

Each skill has **primary** aliases (specific: `pandas`, `power bi`, `sql`) and **secondary** aliases (general: `clean`, `dashboard`, `model`). Matching is case-insensitive. An alias must start at a word boundary. Aliases of three letters or fewer must also end at a word boundary (so `ai` does not match `aim`). Longer aliases match word prefixes (so `subquer` matches `subqueries`).

| Skill | Primary aliases | Secondary aliases |
|---|---|---|
| SQL | sql, sqlite, postgres, postgresql, mysql, join, subquer, group by, window function, cte | select |
| Python | python, pandas, numpy, matplotlib, jupyter | |
| Data cleaning | data cleaning, data quality, deduplicate, missing values | clean, cleaning, duplicate |
| Data modelling and pipelines | star schema, data model, etl, elt, pipeline, data warehouse, fact table, dimension | model, warehouse |
| Visualisation | power bi, dax, tableau, dashboard | chart, visualisation, visualization |
| Machine learning | machine learning, scikit-learn, sklearn, regression, classification, clustering | model, ml |
| AI for analytics | prompt, prompting, llm, generative ai, chatgpt, copilot | ai |
| Data fundamentals | excel, csv, spreadsheet, analytics, data analysis | |
| Communication | presentation, stakeholder, storytelling | report |

### 3.4 Resume parse rules

1. Input: plain text from the learner (pasted, or extracted from a PDF by the existing `ProfileInput` component in the browser). Maximum 30,000 characters. Longer input is rejected with 400.
2. Each skill is checked for primary and secondary alias hits.
3. A skill with at least one **primary** hit becomes a **claim** with status `claimed`.
4. A skill with only **secondary** hits becomes a claim with status `unconfirmed`. It is kept, marked as uncertain, and does not count for placement until the placement check confirms it. (Decision D3.)
5. A skill with no hits produces no row.
6. Each claim is expanded to one row per level that requires that skill (§3.2). Skills that require no level produce no row.
7. The parse is deterministic: the same text always gives the same rows. No external AI service is called. (Decision D4.)

### 3.5 Storage: only what is needed

1. The raw resume text is held only in memory while the request is handled. It is never written to the database, to a file, to logs, or to an error message.
2. Stored per row: learner, tenant, skill, level code, status (`claimed` | `unconfirmed`), source (`resume`), and created time.
3. Re-parsing replaces all `resume` rows for that learner in one transaction. Nothing from an older parse survives.
4. The learner can delete their resume claims at any time. Deletion removes every `resume` row for that learner.

### 3.6 Who may use it

1. Only learners aged 18 and over. The check is `assertAdultLearner` in `apps/web/lib/domain/profileTools.ts`. Under-18 learners get 403 with a message, and nothing is stored. (Decision D5.)
2. A learner reads and changes only their own claims. Staff do not read claims in Phase 1.
3. Every request is scoped to the learner's tenant. A row from another tenant is never returned.

### 3.7 Empty and error states

- Empty text, or text with no skill matches: 200 with no claims, and a message "No skills found. You can add skills yourself later." (The message is shown only, not stored.)
- Text over 30,000 characters: 400.
- Not signed in: 401. Under 18: 403. Other learner's data: never reachable.

## 4. Data and API

### 4.1 Model (proposed, migration `0037_skill_claims`)

```
model SkillClaim {
  id        String   @id @default(cuid())
  tenantId  String
  userId    String
  skill     String           // one of the nine skills (§3.1)
  levelCode String           // e.g. DA02_SQL
  status    String           // claimed | unconfirmed
  source    String           // resume (Phase 1); self and placement later
  createdAt DateTime @default(now())

  tenant Tenant @relation(fields: [tenantId], references: [id], onDelete: Cascade)
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([tenantId, userId, skill, levelCode, source]) // tenant-scoped: a user row from another tenant never collides (AC-9)
  @@index([tenantId, userId])
  @@map("skill_claims")
}
```

The migration is additive: one table, its indexes, and two foreign keys. No existing table changes. It is written by hand in the repo's usual style and checked against `prisma migrate diff`.

### 4.2 Routes (proposed)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/capability/resume` | Body `{ text }`. Parses in memory, replaces the learner's `resume` rows, returns the claims grouped by skill and level. The text is not echoed back. |
| GET | `/api/v1/capability/claims` | The learner's own claims, grouped by level. |
| DELETE | `/api/v1/capability/claims?source=resume` | Deletes the learner's rows for that source. |

All three use `route()` with `requireCtx()`, `assertAdultLearner`, and a rate limit on POST.

### 4.3 Response shape

```
{ levels: [ { levelCode: "DA02_SQL", skills: [ { skill: "SQL", status: "claimed" } ] } ] }
```

The response never contains resume text, a snippet of it, or the match positions.

## 5. UI

Phase 1 adds one screen, reusing `ProfileInput` for the PDF or paste step:

- **Add your resume:** the input, a consent line ("We read your resume once to find skills. We keep only the skills, not the document. You can delete them any time."), and a Read button.
- **Result:** skills grouped by level, each marked "Claimed" or "Not sure yet". A Delete button.
- **States:** empty (no skills found), loading, error, deleted.

Strings go through `<Tr>` / `t()`, then `npm run i18n:extract`.

## 6. Acceptance criteria

- [x] AC-1: Given the Data Analytics levels, when the map is built, then each level has at least one required skill, and any unmapped topic is listed.
- [x] AC-2: Given resume text containing "pandas" and "SQL joins", when parsed, then Python and SQL are claimed (status `claimed`) and each is expanded to the levels that require it.
- [x] AC-3: Given text with only secondary aliases (for example "I clean reports"), when parsed, then the matching skill is stored with status `unconfirmed`.
- [x] AC-4: Given text with no matches, when parsed, then no rows are stored and the response has no levels.
- [x] AC-5: Given any parse, when the request ends, then the raw text is not present in the database, in any file, or in the response.
- [x] AC-6: Given a learner with resume rows, when they parse again, then only the rows from the new text remain.
- [x] AC-7: Given a learner who deletes resume claims, when they fetch claims, then none with source `resume` remain.
- [x] AC-8: Given a learner under 18, when they call any capability route, then the response is 403 and nothing is stored.
- [x] AC-9: Given a learner in tenant A, when they read claims, then no row from tenant B is returned.
- [x] AC-10: Given text longer than 30,000 characters, when posted, then the response is 400 and nothing is stored.
- [x] AC-11: Given the same text parsed twice, when compared, then the rows are identical (deterministic).
- [x] AC-12: Given the migration, when applied to a database with existing data, then no existing row changes.

## 7. Out of scope

- Self-assessment and the placement check (Phase 2).
- The capability matrix and scores (Phase 3).
- Staff templates and assignment, and the harder-tier levels (Phase 4).
- Storing any resume document, or any file upload.
- Parsing with an AI service. A later spec may add one, with its own consent and data-processing review.
- Staff reporting on claims.

## 8. Decisions and open questions

**Decided (from the user, 2026-12-16):**
- **D1:** Resume upload is part of the first release. It reuses `ProfileInput`.
- **D2:** No skipping levels. Strong learners get harder versions later, as separate levels with higher-level names. Same XP, plus a badge.
- **D3:** When a skill match is uncertain, store it as `unconfirmed`, not dropped.
- **D4 (my choice, to confirm):** Parsing is deterministic, from the lexicon in §3.3. Reason: the map must be automatic, with no human sign-off, and a fixed lexicon is repeatable and needs no external AI call. It is less flexible than an AI parser.
- **D5:** Minors cannot upload a resume and cannot use these routes.
- **D6:** Pilot is the Data Analytics journey.
- **D7:** Raw resume text is discarded when the request ends. Stored claims are kept until the learner deletes them.

**Open, with the default I will use unless told otherwise:**
- **Q1:** Should the lexicon be extended before the pilot? Default: use §3.3 as written, and add terms from real resumes after review.
- **Q2:** Should unconfirmed claims be shown to the learner? Default: yes, labelled "Not sure yet".
- **Q3:** Nine skills, not eight. "Data fundamentals" was added so DA01 has a skill. Default: keep nine.

## 9. Compliance note

Resume content is personal data. Phase 1 stores only derived skill claims, never the document, and only for learners aged 18 and over (D5). Learners can delete their claims at any time (AC-7). Staff access is not part of Phase 1. This follows `docs/CHILD_SAFETY_POLICY.md`, which keeps minors out of these tools.

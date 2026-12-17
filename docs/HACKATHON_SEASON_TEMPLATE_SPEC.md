# Hackathon Season Path Template — Specification

| | |
|---|---|
| Version | 1.0, 2026-12-17 |
| Trigger | "I checked the hackathon path, it is not designed as the supplied screenshots for Freedom With AI." "Design the hackathon season with SLN, make it as template to design the hackathons." Reference captures: `~/Downloads/Hackathon · Freedom With AI (5)…(9).pdf` (21 Nov and 14 Dec). |
| Builds on | `apps/web/lib/domain/hackathonSeasonCore.ts` (six-week season, Week 0, schedule), `apps/web/lib/domain/hackathonSeason.ts`, `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md` (problem, approach, build, showcase; DARE), `apps/web/lib/domain/xp.ts` |
| Code | `apps/web/lib/domain/seasonPathCore.ts` (new, pure: path schema, activity text format, progress rules, templates). `apps/web/lib/domain/seasonPathTemplates.ts` (new: the SLN template content). `apps/web/lib/domain/seasonPath.ts` (new: learner view, card progress, reset, staff save). Pages under `apps/web/app/(app)/hackathons/[slug]/`. Components under `apps/web/components/hackathon/path/`. Staff editor in `apps/web/app/(app)/admin/seasons/[id]/`. Migration `0038_season_path_progress`. |
| Tests | `apps/web/test/season-path-core.test.ts` (pure, new). `apps/web/test/season-path.test.ts` (DB, new). |

---

## 1. Problem

A season today is a plain list of weeks with a link to each weekly task. The design the owner wants, from Freedom With AI, is a guided path:

- a batch switcher;
- level tabs with dates;
- a level page with a glossary, a hero card with progress, an activity timeline that says what each activity gives you, a "get ready" checklist and the live class;
- an activity page that walks through cards in stages, with points at the end.

There is also no way to reuse a season's design for the next hackathon.

## 2. Solution

A **path template**: one shape for every season, filled with content, chosen in the Builder and edited by staff.

```
Season (one per hackathon, one cohort = one batch)
 └─ Level 1..6   (one per week; date = the week's Sunday live class)
     ├─ words you will see          (glossary)
     ├─ get ready before you start  (checklist, kept in the browser)
     ├─ class info                  (live class length and agenda)
     ├─ activities 1..n
     │    ├─ what you do here · you get · you leave with · minutes · points
     │    ├─ kind "cards": stages ▸ cards, read and tap each card
     │    └─ kind "task":  the week's submitted task (existing Submission and review)
     └─ your Level notes            (printable summary)
```

The first template, **"SLN Data Analytics season" (`sln-da-path-v1`)**, is filled with the SLN content for six levels. A later hackathon picks a template, gets the same pages, and changes only the content.

## 3. Behaviour

### 3.1 Season home (`/hackathons/[slug]`)

1. **Batch switcher**, shown when the learner has more than one season of the same template: the current batch ("Batch 11 · now", its dates), and earlier batches ("Your earlier work").
2. **Level tabs**: "Level N" and the date of its live class. The open level is gold. A level that has not opened shows a lock and cannot be opened.
3. For the selected level (default: the latest opened level):
   - **Words you will see**: term and meaning, two columns.
   - **Hero card**: number badge, "Level N of 6 · date", title, subtitle, a ring with "x/y activities done".
   - **Your activities**: a timeline. Each card shows "Activity k · Done / To do", the title, and "You get: …", and links to the activity.
   - **Get ready before you start**: a checklist with a reason under some items, "x of y ready", and "I will do this later". It is stored in the browser only.
   - **Class info**: "Live class · N hours", the date and time (IST), "This class has run" after it, and the agenda with minutes.
   - **Last step: your Level notes**, once every activity is done, with "Get my notes".
   - **Next**: the next level's date and title.
4. The existing brief, team, submission, peer review and board stay on the page, under the path.

### 3.2 Activity page (`/hackathons/[slug]/levels/[n]/activities/[key]`)

1. **Header card**: "← Level N", a chip with the season name, minutes, a progress bar, "Activity k of m", and **Reset this activity**.
2. The title, "What this activity is for" (collapsible), **What you do here**, and **You leave with**.
3. **Cards activity**: stage tabs ("Skills 5/5"), each with one segment per card. One card at a time: "Step i of n · Stage s of S · name", the card title, its text, and "What it is:" when given. The gold button marks the card read and moves on. When every card is read, the activity is done: "This activity is done. You earned N points."
4. **Task activity**: the week's task brief, and a button to its level activity page, where it is submitted and reviewed as today. It counts as done when that submission is approved.
5. **Previous and next activity** cards, and "Back to Level N".
6. **Reset this activity** clears the cards read. Points already earned are kept and never given twice.

### 3.3 Level notes (`/hackathons/[slug]/levels/[n]/notes`)

A print-ready page: the level title, each activity with what the learner leaves with and the cards they read. The learner prints or saves it as a PDF from the browser.

### 3.4 Opening rules

- A level opens at the week's unlock time (`SEASON_TEMPLATE.unlockTime`, Sunday 19:00 IST), as today.
- Activities in an open level can be done in any order. The timeline shows the suggested order.
- A level that has not opened returns "This level opens on …", and no card can be marked.

### 3.5 Points

- A cards activity gives its points (0 to 100, default 20) once, when the last card is read. They go through `awardXp` with key `season:<seasonId>:<activityKey>:<userId>`, source `season_activity`.
- A task activity gives no extra points. The task's own XP, from submission and review, is unchanged.

### 3.6 Staff: Builder and editor

1. In the season editor, **Apply template** fills the path from a template. Applying is refused once any learner has progress, so learners never lose work.
2. Each level has a form: title, subtitle, words, get-ready items, class hours and agenda.
3. Each activity has: title, minutes, points, what you do here, you get, you leave with, kind, and for cards **one text box in the card format** (§3.7).
4. Save checks the whole path and lists every problem with its level and activity. Nothing is saved while there is a problem.
5. **Preview** shows the learner pages for a draft season. Publishing is unchanged.
6. **Invite participants** (top of the season editor): the season's cohort, how many are enrolled, its join code, a sign-up link (`/register?code=…`) and the season link, each with Copy, plus links to Settings → People (invite by email, add a class list) and Settings → Cohorts. Taking part means being in the season's cohort; no new invite mechanism is added.
7. Applying a template to a hackathon with no season yet creates a draft season starting next Sunday, and gives every week without a build task the template's task. Saving the schedule later keeps the path.

### 3.7 Card format (the text staff type)

```
## Skills
### Ask AI so it understands you
Ask AI clearly, get AI to write your prompts, and give AI your background first.
What it is: Asking AI clearly, so it gives you the answer you wanted.

### Next card title
Text…
```

`## ` starts a stage, `### ` starts a card, and a line starting `What it is:` sets that field. A card needs a title and some text. Each stage needs at least one card.

### 3.8 Access

| Action | Who |
|---|---|
| See the path, read cards, reset, notes | Learners in the season's cohort, as for seasons today; staff see drafts |
| Apply a template, edit the path | `cohort:manage` |

Every query is scoped to the caller's tenant.

## 4. Data

- The path lives in the existing `HackathonSeason.configJson`, under a new optional `path` key, validated by `seasonPathCore.ts`. A season without `path` shows today's week list. Nothing changes for existing seasons.
- Migration `0038_season_path_progress`, additive, one table:

```prisma
model SeasonActivityProgress {
  id          String    @id @default(cuid())
  tenantId    String
  seasonId    String
  userId      String
  activityKey String    // "<level>-<key>", unique within the season
  seen        String    @default("[]") // JSON number[]: indexes of the cards read (TEXT, like configJson)
  completedAt DateTime?
  xp          Int       @default(0)
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  @@unique([seasonId, userId, activityKey])
  @@index([tenantId, userId])
  @@map("season_activity_progress")
}
```

## 5. Routes

| Method and path | Body | Returns |
|---|---|---|
| `POST /api/v1/hackathons/[id]/season/cards` | `{ level, key, card }` | progress for the activity; points when it finishes |
| `POST /api/v1/hackathons/[id]/season/reset` | `{ level, key }` | cleared progress |
| `PUT /api/v1/hackathons/[id]/season/path` | `{ path }` or `{ template }` | the saved path, or every problem |
| `GET /api/v1/hackathons/[id]/season/path` | | the staff editor data, with the invite details |

`[id]` is the hackathon id, as in the existing `/season` and `/season/publish` routes.

## 6. Acceptance criteria

- [x] AC-1: Given a season with a path, when a learner opens the season page, then they see the level tabs with dates and locks, and the selected level's words, hero with done count, activity timeline with "You get", get-ready list, class info and next level.
- [x] AC-2: Given a season without a path, when the page opens, then today's week list shows unchanged.
- [x] AC-3: Given a cards activity, when the learner reads each card, then progress is stored per card, and the activity completes only when every card is read.
- [x] AC-4: Given the last card read, when the activity completes, then its points are awarded once; reading again, resetting and finishing again award nothing more.
- [x] AC-5: Given an activity in a level that has not opened, when the learner reads a card, then it is refused and nothing is stored.
- [x] AC-6: Given a task activity, when its level-activity submission is approved, then the activity shows as done, with no extra points.
- [x] AC-7: Given the card format text, when it is parsed, then stages, cards and "What it is" are read correctly, and a stage without cards or a card without text is reported with its line.
- [x] AC-8: Given a path with problems (missing title, duplicate activity key, a level outside the season, points outside 0 to 100), when staff save it, then every problem is listed with its level and activity, and nothing is saved.
- [x] AC-9: Given the SLN template, when it is validated, then it passes and has six levels, each with words, get-ready items, a class agenda and at least two activities.
- [x] AC-10: Given staff with `cohort:manage`, when they apply a template to a season with no learner progress, then the path is filled; with learner progress it is refused; a learner or `cohort:read` is refused.
- [x] AC-11: Given a learner in another tenant or cohort, when they call the card or reset routes for a season, then they are refused.
- [x] AC-12: Given a learner with two seasons of the same template, when they open either, then the batch switcher lists both, newest first, with the current one marked.
- [x] AC-13: Given a finished level, when the learner opens the notes, then the page lists each activity, what they leave with, and the cards read.
- [x] AC-14: Given migration 0038 on a database at 0037, when it is applied, then one table is added and existing rows are unchanged.

- [x] AC-15: Given a season with a path, when staff click Export, then a `.json` file downloads with `format: "aihub-season-template"`, `version: 1`, the name, the path and the weekly tasks.
- [x] AC-16: Given an imported file or pasted text, when it is not JSON, has another format, or its path has problems, then every problem is listed and nothing is saved; a valid file replaces the path like a template (refused once learners have progress) and fills weeks with no build task.
- [x] AC-17: Given a season with a saved path, when staff click Save as template with a name, then the path and weekly tasks are stored for the institution with a `custom-…` code; without a path or a name it is refused.
- [x] AC-18: Given institution templates, when staff open the template list, then built-in templates come first and then only their own institution's, which they can apply, rename and delete; deleting never changes seasons made from it; a learner or `cohort:read` is refused.
- [x] AC-19: Given migration 0039 on a database at 0038, when it is applied, then one table (`season_path_templates`) is added and existing rows are unchanged.

## 9. Your own templates (added 2026-12-17)

Decision (owner, 2026-12-17): **both** template files and templates kept in the hub.

1. **Export** downloads the season's *saved* path and weekly tasks as `<name>.season-template.json`, built in the browser.
2. **Import** takes a file or pasted text in the same format. It is checked by `parseTemplateFile` (format, version, name, tasks, then the whole path with `checkPath`) and applied like a template.
3. **Save as template** stores the saved path and weekly tasks in `season_path_templates` (tenant-scoped, `code = custom-<name>-<6 hex>`, at most 50 per institution). It appears under "Your institution" in the template list for every admin of that institution.
4. **Rename / Delete** for institution templates. Built-in templates cannot be changed.
5. Routes: `GET /api/v1/season-templates`, `PATCH|DELETE /api/v1/season-templates/[id]`, `POST /api/v1/hackathons/[id]/season/templates`, and `PUT /api/v1/hackathons/[id]/season/path` with `{ import }`.
6. Every change is audited (`season_template.created|updated|deleted`, `hackathon.season_path_imported`).
7. Migration `0039_season_path_templates`; the paused capability work moves to 0040.


## 7. Out of scope

- The AI niche finder, proof search, pricing and 12-month plan from the reference activity 1. They need an AI and web search setup and their own spec. The path can link to a tool page.
- The 1-minute game after an activity.
- "Was this useful?" on activities. The existing content feedback can be added later.
- A server-generated PDF. The notes page is printed from the browser.

## 8. Decisions

- **S1 (owner):** The hackathon path follows the Freedom With AI design, and it is a template for every hackathon.
- **S2 (owner):** SLN is the first template.
- **S3 (default, by Claude):** A hackathon week is shown as "Level N", as in the reference. Course modules stay "modules" elsewhere.
- **S4 (default):** The path lives in the season's existing config. Only card progress needs a new table.
- **S5 (default):** Two activity kinds: cards, and task (the existing weekly submission). Interactive AI activities come later.
- **S6 (default):** Cards activities give 20 points by default, editable from 0 to 100. Task activities keep today's XP.
- **S7 (default):** The get-ready checklist is kept in the browser, as Week 0's checklist is today.
- **S8 (default):** A batch is a season of the same template for one cohort.
- **S9 (default):** Migration number 0038. The paused capability work moves to 0039.

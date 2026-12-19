# Hackathon Season: one real project, built by doing (spec)

Version 1.0 · 2026-12-17 · Owner: product · Builds on `docs/HACKATHON_SEASON_TEMPLATE_SPEC.md` (season path, templates).

## 1. Problem

The season path reads like a course: cards to read, then one weekly task. Participants do not feel they are building something real, and Week 0 (finding a niche) is not designed at all. The owner studied the Freedom With AI hackathon (Batch 10 and 11) and a "session summary" blog format (Direct AI, Gen AI Deep Agents, 26 Nov 2026) and asked for a season where every participant builds **one real client project for their own niche**, one block per Level, by doing.

## 2. Solution

1. **Step activities.** A new activity kind `steps`: stages of numbered steps. Each step is something the participant *does*:
   | Kind | What the participant does | Done when |
   |---|---|---|
   | `read` | Reads a short explanation, with optional code and a takeaway | presses **Done** |
   | `do` | Follows numbered instructions, opens a tool link, runs commands | presses **Done** |
   | `prompt` | Copies a prompt filled with *their* niche and opens ChatGPT, Gemini or Claude | presses **Done** |
   | `check` | Ticks a short checklist (accounts ready, files in place) | every item ticked |
   | `ask` | Answers questions; answers are saved as their **project values** | saved |
   | `generate` | AI turns the answers into project values (niche, client, problem, solution, price, dataset, brief); they can edit or type their own | saved |
   | `proof` | Sends a link or text; AI checks it against the step's checklist (score 0–10, fixes, 10 tries a day) | passed |
2. **Project values** (`{{niche}}`, `{{client}}`, `{{city}}`, `{{dataset}}` …) are kept per participant and season, and filled into every later step, prompt and the notes. A missing value shows as `FILL IN`.
3. **Session-post layout** for every step activity: *Where you are* and the goal on top, **From your earlier work** (the values it uses), numbered stages and steps with a bold takeaway each, a *break it, then fix it* step where it fits, **Action items** (every `do` and `proof` step, ticked as done), **Compare with the reference** (optional link) and **Next up**.
4. **Level 0 (Week 0, unranked): Find your niche and pick your project.** Ask → generate → prove the problem is real (3 links) → set up the toolkit → project brief.
5. **SLN template `sln-da-real-project-v1`**: Levels 0–6, one running project, the *Client Insight Kit*: Level 1 first queries on the client's data, Level 2 clean it, Level 3 automate the weekly report, Level 4 live dashboard, Level 5 AI insight assistant, Level 6 ship, offer and Demo Day. Each Level keeps its weekly build task for review and ranks.
6. **Level notes** become the participant's own session summary: every step with their values, answers, AI output and proofs.
7. **Thinking stages inside each build (system design, not labelled as design).** There is no separate design season or activity, and learners never see "design" as a label. Each Level's own build activity (`lib/domain/seasonProjectDesign.ts`) starts with *Think it through* (a chain-of-thought prompt: the AI reasons under fixed headings about users, what can wait, numbers, what must never be wrong, speed, then 5 owner questions), then *Size it* / *Choose the approach* where it fits, then *Try it: Lab X* (free Colab), then the existing build stages, and ends with *Explain it*: an AI interviewer (one question at a time, a hint each, a 1–5 score on handling a vague problem, technical depth, explaining clearly, taking hints) and a text proof. The method underneath is the six-step system design method; the four classic interview problems become labs on the data project:
   | Level | Build it sits in | Classic problem it borrows | Lab and what it shows |
   |---|---|---|---|
   | 0 | Talk to AI like a data analyst: *Before you build anything* (six questions, four habits, think the whole kit through) | — | Proof: five owner questions |
   | 1 | First answers: size it, tables and keys, add up on arrival or on look | News feed (fan-out on write vs read) | **A**: 180,000 rows touched vs 54,000,000; a late refund leaves a saved total wrong by 639 until fixed |
   | 2 | Clean data: keep the raw file, what if it runs twice | (idempotency) | No lab |
   | 3 | Weekly report: queue, retries, a key per send | Notification system | **B**: duplicates 10 without a key, 4 with; the rest come from timeouts, so no exactly-once |
   | 4 | Live dashboard: Monday 9 am, cache vs freshness | URL shortener (cache for a hot item) | **C**: 300 source reads without a cache, 10 with 15 minutes, 5 with 60 |
   | 5 | Assistant: cost sums, how to count a limit | Rate limiter | **D**: 10 answered then "try again in 4.0 s"; reset-every-minute lets 20 of 20 through, token bucket 10 |
   | 6 | Case study: HOW-IT-WORKS.md with a picture, then a 45-minute mock interview | All | Proof: HOW-IT-WORKS.md on GitHub |
   Build activity minutes grow to fit; points and weekly tasks are unchanged. Hackathons that already applied the season keep their copy until staff re-apply it.

## 3. Rules

1. A `steps` activity completes when every step is done; its points (default 20, 0–100) are given once, as for cards (reset keeps points).
2. Steps are done in any order; the stepper opens at the first step not done.
3. `ask` and `generate` save values with keys `[a-z][a-z0-9_]{0,29}`, each at most 600 characters, at most 40 keys per participant and season.
4. `generate` needs an AI provider. Without one, or when the AI fails, the step shows the form to type the values; nothing is invented.
5. `proof` checks: rule checks first (link must be `https://`, optional allowed hosts, minimum text length), then the AI check against the step's checklist when a provider is configured. Pass mark 6/10. Without AI, a proof that passes the rule checks is accepted and marked "checked by rules". 10 tries per step per day (India time). Every try is stored with its score and fixes.
6. Opening, visibility, batches and points follow the season path spec (locked Levels refused for learners, staff preview gives no points).
7. Level 0 uses the season's Week 0 dates (it opens with the season, before Week 1).

## 4. Data

- `season_learner_values (id, tenantId, seasonId, userId, valuesJson, updatedAt)`, unique `(seasonId, userId)`.
- `season_step_proofs (id, tenantId, seasonId, userId, activityKey, step, content, score, passed, feedbackJson, checkedBy, createdAt)`, index `(seasonId, userId, activityKey, step)`.
- Step completion reuses `season_activity_progress.seen` (step indexes).
- Migration `0040_season_project_steps` (additive). The paused capability work moves to 0041.

## 5. Routes

| Method and path | Body | Returns |
|---|---|---|
| `POST /api/v1/hackathons/[id]/season/cards` | `{ level, key, card }` | marks a read, do, prompt or check step done (cards unchanged) |
| `POST /api/v1/hackathons/[id]/season/values` | `{ level, key, step, values }` | saved values; the ask/generate step done |
| `POST /api/v1/hackathons/[id]/season/generate` | `{ level, key, step }` | AI values (saved) or `{ manual: true }` |
| `POST /api/v1/hackathons/[id]/season/proof` | `{ level, key, step, content }` | score, passed, fixes, tries left |

## 6. Acceptance criteria

- [x] AC-1: Given a step activity, when it is parsed, then each step kind keeps its fields, and a step with a missing required field (prompt text, ask fields, proof checklist, generate outputs) is listed with its Level, activity and step.
- [x] AC-2: Given project values, when a step, prompt or note is shown, then `{{key}}` is replaced by the participant's value; on screen a missing value shows one worked micro-niche example as `[e.g. …]` (a 2-chair dental clinic in Kukatpally, Hyderabad), with a note to finish Week 0 or replace it; a key with no example, and any text sent to the AI, shows `FILL IN`.
- [x] AC-3: Given read, do and prompt steps, when the participant presses Done on each, then they are stored as done; a check step is done only with every item ticked.
- [x] AC-4: Given an ask step, when the participant saves answers, then the values are stored (keys and lengths validated), merged with earlier values, and the step is done; a required empty field is refused.
- [x] AC-5: Given a generate step and an AI provider, when the participant generates, then only the step's output keys are saved from the AI's JSON; with no provider or a bad reply it returns `manual` and saves nothing.
- [x] AC-6: Given a proof step, when a link fails the rule checks (not https, wrong host, text too short), then it fails with a fix and no AI call; when it passes the rules and no AI is configured, it passes as "checked by rules".
- [x] AC-7: Given a proof step and an AI check, when the AI scores it, then it passes at 6/10 or more, the fixes are shown, every try is stored, and after 10 tries in a day the next is refused.
- [x] AC-8: Given every step of a step activity done, then the activity completes and gives its points once; reset clears steps but keeps points and values.
- [x] AC-9: Given the SLN real-project template, when it is checked, then it passes; it has Levels 0–6, Level 0 has ask, generate and proof steps, and every Level 1–6 has a step activity with at least one proof step and a weekly build task.
- [x] AC-10: Given a participant in another cohort or institution, when they call values, generate or proof, then they are refused; a locked Level is refused for learners.
- [x] AC-11: Given migration 0040 on a database at 0039, when it is applied, then two tables are added and existing rows are unchanged.
- [x] AC-12: Given the Week 0 niche step (a generate step with a `niche` output), when a participant opens it, then they see worked data-driven micro-niches (5, with "Show more" for the rest, `lib/domain/nicheExamples.ts`); clicking one fills every output in the edit form, they can change any line, and "Finalise this niche" saves them as their project values, so every later prompt uses them. A "Find more data-driven niches with AI" prompt, filled from their Week 0 answers, can be copied or opened in ChatGPT, Gemini or Claude.
- [x] AC-13: Given any prompt step in Levels 0–6 and a participant with no niche yet, when they open it, then they see the same worked micro-niches; clicking one fills the prompt with it at once (copy and open in ChatGPT, Gemini or Claude work on that text), and "Make this my niche" saves the example's values (and its city if they have none) without marking the step done. A participant who already has a niche is refused (409) and sees no examples. Later generate steps (Level 5 "Write your offer") offer "Use a worked example", built from the participant's own niche values, to edit and save.
- [x] AC-14: Given the SLN real-project template, when it is checked, then there is no separate system design season; there is no `design-` activity and no learner-visible label says design; each Level's build activity has a chain-of-thought prompt (Levels 1–5 start with *Think it through*); Levels 1–6 end with one AI interviewer scoring the four habits and a proof; Levels 1, 3, 4, 5 have a Colab lab before the build (code with no `{{}}`, experiments, a Colab proof).
- [x] AC-15: Given a long pasted proof (for example a ChatGPT answer), when it is checked, then the AI gets a compact copy (whitespace squeezed, at most 2,500 characters, start and end kept, the cut marked); the AI check (and the generate step) gives up after 20 seconds and falls back to the rules with "the AI check took too long"; the browser waits up to 45 seconds for these two calls; a learner pasting more than 2,500 characters sees a note that only the start and end are checked.

## 7. Out of scope (Phase C)

Screenshot (image) proofs with the vision model, web search for niche proof, 1-minute games, Mac/Windows step tabs, a visual step editor (steps are edited as JSON in the season editor, with full validation), staff override of a proof.

## 8. Decisions

- P1 (owner, 2026-12-17): one running project per participant, built across all Levels, in the session-post format.
- P2: Level 0 is Week 0 and unranked.
- P4 (owner, 2026-12-18): system design is part of this season, not a separate season; it is woven into each task's thinking, never labelled "design".
- P3: AI never invents values silently: generated values are shown and editable; without AI the participant types them.

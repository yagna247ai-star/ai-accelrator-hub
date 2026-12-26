# Hackathon Builder with templates, and the first one: "Data in Every Shape" for SLN

> **Changed 2026-12-26:** hackathons are individual. Every team rule below (team size, team points, AC-5, AC-11, AC-12) is replaced by `docs/HACKATHON_INDIVIDUAL_SPEC.md`.

| | |
|---|---|
| Status | Design v0.2, 2026-12-01. **Nothing is built.** All nine owner decisions are recorded in section 12; the build plan can be written next. |
| Trigger | "Build a hackathon for SLN. It should be on SQL, structured, unstructured and semi-structured data. It runs for almost one week. There is something called a Hackathon Builder: I don't know if you upload a PDF or if a predefined template exists. Based on the template we generate the hackathon. Work on the spec: how it will work. Think in my shoes and give me the suggestion." |
| Builds on | `lib/domain/hackathon.ts` (teams, entries, peer review, judges), `components/admin/HackathonBuilder.tsx`, `lib/domain/daDomains/` (generated data and answer checks), `lib/domain/answerQuality.ts` (`checkAnswer`), `lib/tools/pdfClient.ts` (PDF text in the browser), `lib/resources/pdf.ts` (PDF drawing), `docs/COHORT_WEEK_SPEC.md`, `docs/CUSTOMIZE_MODULES_SPEC.md`, `docs/DOMAIN_ANALYTICS_JOURNEYS_SPEC.md` |
| Size | **L**. Template engine and Builder upgrade: M. Challenge scoring and live board: M. The SLN template content: M. PDF import: S for text, M with AI (later). |
| Institution | SLN (Sri Lakshmi Narasimha HRD, code `SLNHRD`, a skill centre). Learners are skill-centre and college students, many new to SQL. |

## 1. What the Hackathon Builder is today (checked in the code, 2026-12-01)
| Part | Today |
|---|---|
| Builder screen | One form: title, web address, brief (markdown text), cohort, team size, rubric code. It creates a **draft**. **There is no PDF upload and no template.** |
| After creating | The admin page lists hackathons with their status and entry count. There is no edit screen and no preview. The status is moved with an API call (`/api/v1/hackathons/[id]/status`); the page has no button for it. |
| Schedule | None. The status **is** the schedule: `draft → open → building → submit → review → closed`, moved by hand. The model has `buildStartAt`, `submitDueAt`, `reviewDueAt`, but nothing sets or reads them. |
| What a team does | Forms a team (3 to 5), then submits **one entry**: title, GitHub repository link, optional deployed link, a reflection. |
| Judging | Peer reviews (problem, build, teamwork, 1 to 5, advice only) and a judge who sets the placements. XP: 10 for submitting, 25 for winning. |
| Learner screens | `/hackathons` list and `/hackathons/[slug]` with the brief, team, submit form, peer reviews. |
| Gaps for this event | No daily structure; no challenges or auto-checking; no datasets; no live scoreboard; no way to reuse a hackathon; no SQL, data or notebook proof (the entry is a GitHub repository). The form allows team sizes 1 to 8 but the server only accepts 3 to 5 (a small existing bug). |

So today you can run a **weekend project** hackathon. You cannot yet run a **guided week of data challenges**.

## 2. Answer to "PDF or template?"
**Recommendation: template first, PDF second, both feed the same editor.**
1. **Template (build first).** An admin picks "Data in Every Shape (SQL, structured, semi-structured, unstructured)", chooses the SLN cohort and a start date, and the Builder fills in everything: the six days, the challenges, the datasets, the scoring and the judging rubric. The admin can then edit any line and publish. This is predictable, reviewable and works offline.
2. **PDF or document import (build second).** For a hackathon that has no template yet, the admin uploads a brief (PDF, Word or pasted text). The Builder reads the text **in the browser** (the same way Profile Doctor reads resumes, nothing stored) and fills the title, brief and a draft schedule, which the admin must review. Without AI this only cuts the text into sections; **with AI it can propose days and challenges**, which needs the AI governance policy and a key (later).
3. **Why not PDF only:** a PDF cannot carry answer keys, datasets or scoring rules, and text extracted from PDFs is unreliable (tables and columns break). The PDF is good for the *brief*; the *event* needs structure.
4. **Output:** the Builder can also make a **participant brief PDF** (one or two pages: the story, the six days, the rules, how points work) for printing at SLN, using the PDF code that already exists.

## 2a. The template shape for every future hackathon (decision, 2026-12-01)
The owner asked that every hackathon template carry **the problem statement, how teams get to the approach, how they build it, and how they showcase**, using a **DARE** way of thinking: **D**ecompose, **A**ssumptions, **R**eassemble, **E**xperiments. There is no single official "DARE" framework; the closest published form is Decompose, Audit (the assumptions), Recombine, Experiment, and this spec uses the owner's wording.

| Part | What the template holds | DARE |
|---|---|---|
| **1. Problem statement** | Story and why it matters, scope, the data given, constraints, how success is measured, and the **judging criteria shown up front** (published with the problem, not after submission) | none |
| **2. Approach** | A team **worksheet**: split the problem into sub-questions (a short tree), list what the team assumes, mark each item *fact* or *assumption*, rank the riskiest assumptions | **Decompose, Assumptions** |
| **3. Build** | Milestones and challenges, tools, deliverables; then **Reassemble** (put the sub-answers back into one solution, for SQL: the clean combined table) and **Experiments** (at least 2 cheap tests of the riskiest assumptions, each with what was tried and what was found) | **Reassemble, Experiments** |
| **4. Showcase** | Demo length, deliverables (repository or files, insight memo, short demo), the scoring table and awards, the prize | none |

- **Same shell, different content:** SQL, Python, Power BI and any later hackathon use these four parts; only the content and the AI setting change.
- **Checks that are automatic** (light, to keep judging human): the worksheet has at least 3 sub-questions and at least 3 assumptions marked; at least 2 experiments are recorded with a result; the combined table passes its column, row and personal-data checks.
- **Worksheet scoring:** judged on the rubric (clear decomposition, honest assumptions, a real test), 15 points of the judged 30 percent.
- **The Builder** shows one form per part, with a preview of the learner's page for each part. Importing a brief (PDF or text) fills part 1 first; the admin reviews it.

### 2b. AI setting per hackathon (SQL hackathon only is "Assistant")
Each hackathon has an **AI mode**: **Off**, **Hints only**, or **Assistant**. This hackathon (SQL, "AI-powered analytics") uses **Assistant**: teams may use AI to draft and explain SQL, but they must (a) keep a short **AI log** (what they asked, what they used), (b) **verify** every AI-written query on the data (the Experiments step), and (c) write the final reasoning in their own words. Other hackathons default to Off or Hints only. The platform coach's rules still apply to the hub's own coach: it guides and does not complete graded work. The mode is shown on the problem page, so the rule is never a surprise.

## 3. The hackathon: "Data in Every Shape"
**Story (synthetic, no real people):** *SLN Skill Centre* wants to understand why some learners drop out of its courses. The centre's information sits in three shapes. Teams act as the data team and must bring it together, answer questions with SQL, and present what to do.

| Shape | What it is here | Example file | Skill tested |
|---|---|---|---|
| **Structured** | Relational tables: learners, enrolments, attendance, fees, placements | CSV tables | SQL: SELECT, WHERE, JOIN, GROUP BY, window functions, CTEs |
| **Semi-structured** | Nested JSON: enquiry-form submissions, app event logs, course feedback with tags | JSON and JSON Lines | Reading nested fields, arrays, flattening into rows |
| **Unstructured** | Free text: counsellor call notes, feedback comments, WhatsApp-style chat exports (invented) | TXT files | Turning text into fields: keyword rules, categories, counts, sentiment by rule |

**Length:** six class dates, "almost a week", following the cohort calendar (see 3a). The admin picks the start date; all times India time. The release times in the table below are replaced by the calendar rules in 3a.

| Day (class date) | Name | Release (3a: 13:30 after lab) | Teams do | Points |
|---|---|---|---|---|
| 0 (kickoff, before Day 1) | Briefing | Team formation opens 2 days before | Form teams of 3 to 5 (or the size the admin sets), read the brief, set up the tools (a free SQL environment) | 0 (readiness check only) |
| 1 | **Structured** | Day 1, 10:00 | 5 SQL challenges on the relational tables (basic to join to window) | 100 |
| 2 | **Semi-structured** | Day 2, 10:00 | 4 challenges: read nested JSON, flatten arrays, join to Day 1 tables | 100 |
| 3 | **Unstructured** | Day 3, 10:00 | 4 challenges: turn call notes and comments into fields and counts | 100 |
| 4 | **Bring it together** | Day 4, 10:00 | Build one clean table (one row per learner) from all three shapes; a data-quality report | 100 |
| 5 | **Insight and story** | Day 5, 10:00 | Find the top three reasons for dropout; a one-page insight memo and a chart | judged |
| 6 | **Showcase** | Day 6, 10:00 | Final submission closes Day 6 at 12:00; 5-minute demos at 14:00; judging; results at 17:00 | judged |

Each day's challenges **unlock at the day's release time**, so no one can read ahead and the week keeps a rhythm. Earlier days stay open until the final deadline, so a slow team can catch up.

### 3a. Fitting the SLN weekly calendar (decision, 2026-12-01, owner: "put the hackathon in flexible hours, calendar-based")
**Problem:** SLN learners already carry three streams each day: (1) the **Accelerator activities** (scored), (2) the **day's material practice**, and (3) the **project** stream, which is where the hackathon lives. Classes use the morning and lab (Session 10:00 to 12:00, Lab 12:30 to 13:30, Monday to Saturday; Sunday is a half day for catch-up; see `docs/COHORT_WEEK_SPEC.md`). A hackathon with fixed daily deadlines would crowd the day.

**Rules the hackathon follows:**
1. **It follows the cohort's calendar, not fixed weekdays.** "Day k" of the hackathon is the k-th **class date** of the cohort's calendar (holidays skipped), so a holiday shifts the week by one day and nothing is lost. Without a calendar the SLN default (Monday to Saturday) is used. The Builder shows the real dates as soon as a cohort and a start date are chosen.
2. **Nothing is released during class.** Each day's challenges are released at the **end of the lab, 13:30 IST**, and stay open. Class and lab time is never used for the hackathon.
3. **Flexible hours:** there is no daily hard deadline. A challenge has a **soft daily target** (about 60 to 90 minutes of work) and the team chooses when to work, in the afternoon, in the evening or on the Sunday half day. Only **three checkpoints** are hard:
   - **Checkpoint 1 (end of Day 2, 21:00):** the Decompose and Assumptions worksheet.
   - **Checkpoint 2 (end of Day 4, 21:00):** the clean combined table (Reassemble).
   - **Final submission (last class date, 13:30):** memo, experiments, table and chart.
   Late work is accepted for 24 hours with a 10 percent point reduction; the admin can extend any checkpoint for the whole cohort.
4. **Optional help, not required:** a mentor **clinic** after lab on Day 1 to Day 5 (14:30 to 15:00, online link or room from the calendar), recorded for teams that cannot attend.
5. **The showcase** is on the last class date at **14:30 to 16:30**, after the final lab, so no class is missed. Results the same evening, or the next morning if the admin chooses.
6. **Sunday half day** has no new release. It is the catch-up day for challenges and for the worksheet.
7. **It never takes over the three streams.** The hackathon does not replace a course day, does not lock or unlock an Accelerator activity, and its points are a separate score. The week view shows the three streams side by side so a learner sees one plan.
8. **A load guard:** the Builder warns the admin if the hackathon asks for more than 90 minutes a day on top of the course day (the cap is a setting, default 90).

**In the app:** the hackathon's drops, clinics, checkpoints and showcase appear on **This week** and on the admin's cohort calendar on their real dates and times (This week already shows a cohort's hackathon dates; this adds the daily drop, clinic, checkpoints and showcase, and a "Hackathon" label so it is not confused with a class). The learner's week header gets a third line: "Hackathon: 3 of 5 challenges done, checkpoint 2 in 1 day".

**Weekly load for one learner (target):** class and lab about 3.5 hours a day (existing), Accelerator and day practice as today, hackathon 60 to 90 minutes a day, so about 6 to 9 hours across the event.

**Scoring (suggestion, the owner can change the weights):**
- **Challenges 60%** (automatic): Days 1 to 4, 400 points, scaled to 60.
- **Final entry 30%** (judged, 1 to 5 on each): correctness of the clean table, quality of SQL, depth of insight, clarity of the story.
- **Teamwork and process 10%**: a short daily check-in (Day 1 to 5, three lines each) and peer feedback (advice only, as today).
- **Ties:** judged score first, then earlier final submission.
- **Honesty:** a wrong answer costs nothing the first 2 times; after that each extra try costs 10 percent of that challenge's points (floor 50 percent). Hints cost 20 percent. A team can see its own score at once and the team board with points only (no answers).

## 4. How teams run SQL (the key technical choice)
The hub has **no SQL engine inside it today** (Python runs in the browser through Pyodide; SQL does not). Two ways:
- **Option A, recommended for the first event: teams use their own free SQL tool** (Databricks Free Edition, as in the course, or SQLite, Postgres or DuckDB in the browser through a link we give them) with downloaded files. A challenge asks a question; the team submits **the answer** (a number, a short list, a table of values) **and the SQL text**. The hub checks the answer automatically (exact, or within a tolerance, order-insensitive for lists) and a judge may read the SQL. This matches how SLN learners already work in the data analytics course, and costs no new engine.
- **Option B, later: run SQL inside the hub** (a WebAssembly SQL engine loaded like the Python runner, with the page policy changed in the same way). The hub loads the dataset, runs the learner's query in the browser, and checks the result table. Better experience, no setup, but a larger build (about one to two weeks) and a security review of the policy.
- **Recommendation:** A now, with the challenge format designed so B can replace the "submit answer" box later without touching the template.

## 5. Behaviour
### 5a. Admin: Hackathon Builder (upgraded)
1. **Start:** three cards, "From a template", "From a brief (PDF or text)", "Blank". Existing hackathons are listed with a status and the dates.
2. **From a template:** pick a template, a cohort (or all cohorts), a start date and team size. The Builder shows the full plan (days, challenges, points, rubric) in an editor with a **Preview as a learner** button. Nothing is visible to learners until **Publish**.
3. **Edit:** every title, brief, challenge text, hint, points value and date can be edited before the event. Once a day has released, its challenges lock (text fixes only, no answer or points changes) so scores stay fair.
4. **Schedule:** from the start date the Builder sets each day's release time. Status then moves **by the clock**: open (team formation), building (Day 1 release), submit (Day 6 morning), review, closed. The admin can still move it by hand (extend a deadline, close early), and every change is recorded.
5. **Run view:** a control room with teams, who has not formed a team, challenge progress per team, a help queue (a learner can mark "stuck", the mentor sees it), and a **pause** switch. Announcements go through the existing notifications.
6. **Judging:** the judge screen shows each final entry with its automatic score, the rubric sliders, and the sum; results can be published at once or held until the closing event.
7. **Afterwards:** a results page, certificates of participation (a **new** small PDF, drawn with the same PDF code as the Resources cards; no certificate feature exists today), and **Save as template** so the next hackathon starts from this one.

### 5b. Learner
- `/hackathons/[slug]` becomes a **week page**: the countdown, the six days (unlocked, locked, done), today's challenges, team and board. Each challenge shows the question, the files to download for its shape, the hint (with its cost), the answer box, and the attempts left.
- Teams of 3 to 5 as today, with an option for the admin to allow **solo or pairs** (open question 3). One person submits for the team; every member earns the same team points; the XP engine pays each member once.
- **Daily check-in** (3 short lines: done, stuck, next) from Day 1 to 5.
- **Final entry:** a repository or file link, the clean table (CSV upload, checked automatically for columns and row count), the insight memo (text, up to 400 words), and an optional chart image.
- Mentor help desk: "I am stuck" creates a request that mentors see, like the Agent Lab help requests.

### 5c. Rules and safety
- **Synthetic data only.** Every dataset is invented, deterministic and free of real names, phone numbers or emails. The checks that already scan uploads for personal data apply to the clean table.
- **Answers are never sent to the browser.** Answer keys stay on the server. A learner sees right or wrong, the attempt count and the points.
- **Fair play (strict, because there is a real prize):** every team gets a **team-seeded dataset** (small deterministic changes, so answers differ and cannot be shared); judges sign a **conflict-of-interest note** and cannot score a team they mentored that week; a **24-hour appeal window** follows the results before the prize is confirmed; the prize is paid only after the admin confirms the result. (Earlier idea, now required:) each team's datasets can carry a **team seed** (small changes in the numbers), so answers cannot be shared between teams (build later; the first event uses one dataset with attempt penalties).
- **Minors:** hackathons follow the child-safety rules already in the engine (team size, no contact sharing). SLN learners are mostly adults; the rules still apply.
- **Institution scope and privacy:** every row carries the institution; a team sees only its own attempts; admins and judges see all of their institution's.
- **Customize:** governed by the existing `learn.hackathons` and `community-admin.hackathons` switches.
- **Audit:** publish, date changes, manual status moves, lock-breaking edits and judging results are audited.
- **XP:** keeps the existing amounts (10 for taking part, 25 for winning) and adds challenge milestones (for example +5 per day completed), each paid once through the existing idempotent XP code.

### 5d. A separate feed for each hackathon (decision, 2026-12-01: "the feed should be used separately for the hackathon")
The community Feed (`/feed`, `docs/FEED_ENGAGEMENT_SPEC.md`) stays as it is. **Each hackathon gets its own feed** on its own page, and the two never mix: a hackathon post never appears in the community feed, its prompts, its "unanswered" count, its engagement numbers or the day feed, and a community post never appears in the hackathon feed.

- **Where:** a **Feed** tab on `/hackathons/[slug]`, next to the week page. A badge shows unread announcements.
- **Who can read and post:** the hackathon's participants (its cohort, or the whole institution if the hackathon is for all cohorts), its mentors and judges, and admins. Nobody from another institution. After the event closes the feed stays readable and read-only (it becomes the event's archive).
- **Post kinds:** **Announcement** (admin, mentors, judges only; can be pinned; notifies every participant in the app, and by email if the admin ticks it), **Question** (a team asks for help; a mentor or a peer answers; an accepted answer works as in the community feed), **Update** (a team shares progress or a finding), **Milestone** (made automatically when a team passes a checkpoint, so the feed has life from Day 1), **Showcase** (final demo links and the insight memo summary, on the last class date).
- **Reused, not rebuilt:** comments, reactions, reports, hide and remove, blocking, the 10 XP for an accepted answer (once per question), pins (at most 3), and the existing safety rules (no contact details, minors' rules, repeat-post limits).
- **Fair-play guard:** a fixed note above the box says "Do not post answers or full SQL for a graded challenge. Ask for a hint or describe where you are stuck." A post about a challenge can be tagged with it; a mentor can hide a post that gives away an answer, which also writes an audit entry. (With the prize, an answer leak is a fairness problem, so it is treated as a moderation matter, not left to chance.)
- **Daily rhythm:** the Builder can schedule **announcements** in advance (for example "Day 3 is live" at 13:30, "Checkpoint 2 tonight"), so the feed is never empty on a hackathon day. These appear on This week too.
- **Mentor clinic:** the clinic's recording link and a summary are posted to the feed by a mentor after each clinic.
- **Moderation:** reports from the hackathon feed go to the same moderation queue, labelled with the hackathon, and can be filtered by it. A mentor with the moderation permission can act on them.
- **Team-only thread (later, optional):** a private thread for a team and its mentor. Not in the first version; the event feed and the "I am stuck" help request cover it.
- **Turning it off:** governed by the hackathon switches in Customize. With the hackathon module off, its feed and its API close with it.

## 6. Data (proposed, additive migration)
- **Template** is **code**, not a table: `lib/hackathon/templates/data-in-every-shape.ts` (pure data, versioned, tested), the same way domain journeys are defined. Creating a hackathon **copies** the template into it, so later template changes never alter a running event.
- `Hackathon` gains: `templateCode`, `templateVersion`, `startsAt`, `endsAt`, `configJson` (days, challenge list, scoring weights, rubric, rules), `publishedAt`, `pausedAt`. (Additive columns; existing hackathons keep working with these empty.)
- `HackathonChallenge` (id, hackathonId, day, position, kind `sql|json|text|table|memo`, title, bodyMd, points, answerKind, answerKeyJson **server only**, tolerance, releaseAt)
- `HackathonAttempt` (id, challengeId, teamId, submittedById, answerJson, sqlText?, correct, pointsAwarded, createdAt) with an index on (challengeId, teamId)
- `HackathonCheckin` (id, hackathonId, teamId, userId, day, doneText, stuckText, nextText, createdAt), unique per (team, user, day)
- `HackathonDataset` (id, hackathonId, shape `structured|semi|unstructured`, name, mime, sizeBytes, storageKey) pointing at the existing file storage; datasets are generated by a deterministic script and attached at publish time.
- Rubric and results stay in `rubricCode` and `resultJson` as today.
- **Hackathon feed (additive):** `Post` gains one nullable column, `hackathonId` (indexed with `tenantId`, `state`, `createdAt`), and `Post.kind` gains the values `update`, `milestone` and `showcase` (a plain string, no migration for the values). **Every existing feed query must exclude posts with a `hackathonId`**, and the new feed queries must filter on it: the changes are in `listFeed`, `feedPrompts`, `feedEngagement`, `dayFeed`, the "unanswered" count, the moderation queue (label and filter) and the profile or Ranks counts that read posts. A pure test lists every `prisma.post` query in `lib/domain/feed.ts` and fails if one does not mention `hackathonId`.
- **Scheduled announcements:** `HackathonAnnouncement` (id, hackathonId, bodyMd, publishAt, publishedPostId?, createdById) so an announcement can be written in the Builder and published by the clock (an existing daily job pattern or a Vercel cron; to be chosen in the plan, noting the free plan allows few cron runs).
- **API (feed):** `GET` and `POST /api/v1/hackathons/[id]/feed`, `POST` comment, reaction, report and pin reuse the existing feed handlers with a `hackathonId` argument; all follow the same sign-in, institution and participant checks.
- **API (new, all `route()` with limits and the 401 smoke checks):** templates list and create-from-template, import-from-text, publish, schedule edit; learner challenge list and answer submission (limited to 30 a minute per team), check-in, dataset download; admin run view and judge scores.

## 7. Building the "Data in Every Shape" content (the biggest piece of work)
- **Datasets:** one generator script produces, from one seed: about 2,000 learners, 4 relational tables (CSV), about 3,000 enquiry and event records (JSON Lines), and about 800 call notes and comments (TXT, with realistic spelling variation, Hindi and Telugu words written in English letters). The generator builds on `lib/domain/daDomains/dataLab.ts`.
- **Answer keys:** computed by the same script from the same data (so keys and data can never disagree), then stored server-side. A test recomputes every key by running the reference SQL on the generated data in an in-memory database and compares.
- **Challenges:** 13 auto-checked challenges plus Day 4 table check, written in plain language, with a hint each and a worked sample. A subject reviewer signs them off before publishing (the same rule as course content).
- **Reuse:** the course already teaches these shapes in Module 2 (collect structured, semi-structured and unstructured data); the hackathon links each day to the matching lesson.

## 8. Suggestions from the owner's seat (each optional)
1. **Run a 60-minute dry run** with 6 mentors the day before launch. This finds broken questions faster than any test.
2. **Daily 20-minute live "clinic"** at 5 pm by a mentor on the day's hardest challenge, recorded for teams that miss it. This is what keeps weaker teams in a week-long event.
3. **Beginner and Advanced tracks** per challenge ("starter" gives points for the basic version, "stretch" adds bonus points), so a team of strong and new learners both stay engaged.
4. **Live board that shows points, not rank, until Day 5**, then rank. Early ranking discourages beginners.
5. **Sponsor and recruiter hour** on Day 6: SLN's placement partners watch the demos. This ties the event to jobs, which is what drives sign-ups.
6. **Certificates in three levels** (Participant, Finalist, Winner) with the team's best SQL shown on the learner's Proof Page (the Proof Page exists; the certificate PDF is new, see section 5a).
7. **WhatsApp reminders for the daily release** are valuable in India, but need cost and consent decisions (see the Ideas and Issues spec, item 8). Until approved, use in-app notifications and email only.
8. **Record the event as a reusable template** the moment it ends ("Save as template"), so SLN's second hackathon is a ten-minute job.

## 9. Phases
| Phase | What | Size | Gives you |
|---|---|---|---|
| **P1: the event** | Template engine, "Data in Every Shape" content, schedule by the clock, week page, auto-checked challenges, check-ins, judging, results | L | The hackathon SLN can run |
| **P2: the Builder** | Edit screen, preview as a learner, run view, pause, save as template, participant brief PDF | M | Any future hackathon without code |
| **P3: PDF and text import** | Browser-side text reading, draft sections, admin review | S | Start from a brief |
| **P4: AI and in-hub SQL** | AI-proposed days and challenges (governance first), a SQL engine inside the hub, team-seeded datasets | L | Smoother events, less cheating |

**Recommended order for a first event in about 4 to 6 weeks:** P1 (with a hand-checked content set), then P2 while SLN runs the event, then P3 and P4 after.

## 10. Acceptance criteria (P1 and P2)
- [ ] AC-1: an admin picks the template, a cohort and a start date, and the Builder shows six days with correct release times in India time; nothing is visible to learners until Publish.
- [ ] AC-2: after Publish, learners of the chosen cohort see the hackathon; other cohorts and other institutions do not.
- [ ] AC-3: Day 2 challenges are not returned by any learner API before Day 2's release time, and unlock at that time.
- [ ] AC-4: the answer key never appears in any learner response; a correct answer within tolerance scores once; the third wrong try onward reduces the points as stated.
- [ ] AC-5: two team members submitting the same challenge together score once.
- [ ] AC-6: the status moves by the clock (open, building, submit, review, closed) and can be moved or paused by an admin with an audit entry.
- [ ] AC-7: after a day has released, its challenge answers and points cannot be edited; text fixes are allowed and audited.
- [ ] AC-8: the clean table upload is checked for the required columns, row count and personal data; a failing table says exactly which check failed.
- [ ] AC-9: judges score the final entry on the rubric; the total combines challenges, judged score and teamwork with the stated weights; ties follow the stated order.
- [ ] AC-10: the board shows points to teams without answers; it shows rank only from Day 5.
- [ ] AC-11: a team sees only its own attempts; an admin and judges see all of their institution's.
- [ ] AC-12: team size outside the allowed range is refused by both the form and the server.
- [ ] AC-13: every dataset file contains only synthetic data; the generator is deterministic (same seed, same files); every answer key equals the reference SQL result on the generated data.
- [ ] AC-14: turning the hackathon module off in Customize hides the pages and closes the APIs.
- [ ] AC-17: a post made in a hackathon's feed never appears in the community feed, its prompts, its unanswered count, its engagement numbers or the day feed; a community post never appears in a hackathon's feed (a test covers every feed query).
- [ ] AC-18: only participants, mentors, judges and admins of that hackathon's institution can read or post in its feed; another institution gets "not found"; after the event closes the feed is read-only.
- [ ] AC-19: only staff can post announcements; an announcement notifies every participant once; a scheduled announcement publishes at its time and only once.
- [ ] AC-20: a mentor can hide a post that gives away an answer; the hide is audited; the post leaves the feed for learners.
- [ ] AC-21: a report in a hackathon feed appears in the moderation queue labelled with the hackathon and can be filtered by it.
- [ ] AC-15 (P2): Preview as a learner shows exactly what a learner would see on any day; Save as template copies the hackathon into a new template draft.
- [ ] AC-16 (P2): the participant brief PDF opens and fits two pages.

## 11. Tests
Pure: template validity (days, points sum to 400, release order), schedule computation including India time, scoring and penalty rules, tolerance checks, tie-breaking, answer-key recomputation from the generator. Database: the API access and release rules. Browser: the learner week page across a simulated week (a test clock).

## 12. Decisions (all taken by the owner, 2026-12-01)
1. **Builder input:** **both** a template and PDF or text import. Templates for data analytics follow the four-part shape in 2a (problem statement, approach, build, showcase) with DARE built into parts 2 and 3. Phase order is unchanged: template first, import right after.
2. **SQL tool:** teams use **their own free SQL tool** (Databricks Free Edition, SQLite or Postgres) with downloaded files, and submit the answer plus the SQL text. SQL inside the hub is a later option.
3. **Team size:** the **admin chooses per hackathon** (1 to 5). The form and the server must use the same range (fixes the current mismatch of 1 to 8 against 3 to 5).
4. **Dates:** **calendar-based and flexible** (section 3a), following the SLN cohort calendar. Still to choose: the start date, and whether SLN can host the showcase on the last class date at 14:30.
5. **Judges:** **SLN mentors plus one industry guest.** Judges sign the conflict-of-interest note (section 5c).
6. **Prizes:** **both** XP, badge and certificates, **and a real prize for the top team** (what and how much is still to be named). This turns on the strict fair-play rules: team-seeded datasets, an appeal window, judge conflict checks.
7. **Reviewer:** a **named SLN data or SQL mentor** signs off every challenge and answer key before publishing (the Builder records "reviewed by, date" and blocks Publish until it is set), plus a 60-minute dry run with 6 mentors the day before launch.
8. **Reminders:** **in-app and email only.** No WhatsApp in this version.
9. **Audience:** **SLN only.** The template can be copied to another institution later.

### Still open (small)
- The start date, and the showcase slot on the last class date.
- The real prize: what it is, who funds it, who hands it over.
- The name of the SLN mentor who reviews the challenges, and the industry guest.
- Whether the first event uses the course dataset style (invented SLN skill-centre data, as designed in section 7) or a different story.

## 13. Review findings (2026-12-01, AI Accelerator Hub review against the code; open until the owner decides)
Checked against `lib/domain/hackathon.ts`, `components/admin/HackathonBuilder.tsx`, `lib/domain/feed.ts`, `lib/domain/milestone.ts`, `vercel.json` and the Post and Hackathon models. No tests were run. The wording of sections 1 to 12 is unchanged; each finding says which section to fix.

| # | Finding | Section | Fix | Needs owner? |
|---|---|---|---|---|
| R1 | **Scoring does not add up.** Section 3 gives the judged final entry 30%; section 2a says the worksheet is 15 of the judged 30, leaving 15 for the final entry. Days 5 and 6 are "judged" with no points. | 2a, 3 | One scoring table (challenges 60, worksheet, final entry, teamwork 10) that totals 100 | Yes: the weights |
| R2 | **Dates conflict.** The day table shows 10:00 releases, section 3a says 13:30. Final submission is 12:00 in the table, 13:30 in 3a. Demos are 14:00 or 14:30 to 16:30. The clinic is 14:30 to 15:00 in 3a, 5 pm in section 8. A 12:00 submission and 14:00 demos fall in class and lab time, which 3a forbids. | 3, 3a, 8 | Make 3a the single source and update the table | Yes: the showcase slot |
| R3 | **Late window overlaps judging.** Late work is accepted for 24 hours, but the showcase and results are the same day, and a 24-hour appeal window follows. | 3a, 5c | Fix the order: deadline, late window, judging, results, appeal. Or no late window for the final entry | Yes |
| R4 | **Fair play contradicts itself.** Section 5c says team-seeded datasets are required (real prize); section 6 and section 5c's own last sentence say build later with one dataset. The answer key is per challenge (`answerKeyJson`), so per-team data needs per-team keys. | 5c, 6, 9 | Put team seeds in P1 with a per-team key, or run the first event without the real prize | Yes |
| R5 | **No attempt cap.** "Attempts left" is shown (5b), but the only limit is 30 submissions a minute. Numeric answers can be guessed. | 3, 5b | Set a maximum number of attempts per challenge | Yes: the number |
| R6 | **Early download of datasets.** AC-3 protects challenge text before release, not the dataset files (Day 2 JSON, Day 3 text). | 6, AC-3 | Add an acceptance check: dataset downloads unlock at the release time | No |
| R7 | **Status flow does not fit.** Today an entry is accepted only while the status is `submit` (`hackathon.ts:115`), and peer review only in `review` (`:161`). The spec needs a worksheet at checkpoint 1 and a clean table at checkpoint 2, both during `building`. | 5, 6 | Add checkpoint submissions as their own record, not the entry | No |
| R8 | **Feed isolation misses a file.** The listed changes are in `feed.ts` (17 post queries). `milestone.ts` (Ranks and profile counts) has 3 more. `Post.authorId` is required, so automatic "milestone" posts need a system author. The isolation test must cover both files. | 5d, 6 | Add `milestone.ts`, a system author and the wider test | No |
| R9 | **Cron plan.** `vercel.json` already has several daily crons. Releases at 13:30 and timed announcements need finer timing than a daily cron. | 6 | Work out release and status when a page loads, from the stored dates; use a cron only to publish announcements | No |
| R10 | **Missing data and checks.** No table for the DARE worksheet, experiments, AI log, judge conflict note, appeals, help requests ("I am stuck") or certificates. No acceptance checks for worksheet checks, AI mode, conflict note, appeal or certificates. | 6, 10 | Add the tables and acceptance checks | No |
| R11 | **Team size.** The form allows 1 to 8 (`HackathonBuilder.tsx:57`, default 4); the server accepts 3 to 5 (`hackathon.ts:48`). Decision 3 says 1 to 5, so the server rule changes too. A solo team makes peer review and the 10% teamwork score meaningless. | 1, 12 | Define the teamwork score for solo and pair teams | Yes |
| R12 | **Phase 1 is too big.** It holds the template engine, content, scoring, week page, judging and the whole hackathon feed (which is in no phase), plus the strict fair-play rules. Publish is blocked until the reviewer's name is set, and that is still open. | 9, 12 | Put the feed in a phase; split P1 into P1a (challenges and scoring) and P1b (feed and fair play) | Yes |
| R13 | **Tidy-up.** AC-17 to AC-21 come before AC-15 and AC-16. Section 5c repeats the team-seed sentence. | 5c, 10 | Renumber; delete the duplicate | No |
| R14 | **Prize terms.** A real prize needs rules: who is eligible, who funds it, who hands it over, and what happens if the winner is disqualified. | 5c, 12 | Add a short prize-rules block | Yes |
| R15 | **Certificates and names.** Resources PDFs use the built-in Helvetica font (Latin letters only), and `nameOk` turns a name with other characters into "Learner". Certificates would show the same for Telugu or Hindi script names. | 5a | Use an embedded font that has the scripts, or let the admin type the printed name | Yes |

**PDF fix (commit 95fa534, "register pdfkit's built-in fonts with static imports"):** the approach is sound, and `test/resources-pdf-fonts.test.ts` guards it. Three notes: (1) the test checks the code, not the deployed bundle, so open one Resources PDF on production to confirm the 500 is gone; (2) `registerStdFonts` is an undocumented pdfkit 0.21 function, so pin the pdfkit version; (3) see R15.

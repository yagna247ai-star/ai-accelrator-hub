# Resources: personalised, level-wise study packs built from what each learner did: Specification

| | |
|---|---|
| Version | 0.3, 2026-11-29. **P0 is built** (not yet deployed); the page and database tests have not been run against a real database. v0.1 was a personal record; v0.2 made level-wise packs the core; v0.3 (owner direction) makes every PDF a **short, visual recall sheet**, not long text. |
| Trigger | "A module called Resources: what have they done, what activity, how. Personalised resources so they go deep. Level-wise: for example 'Presentations Level 1' with a button 'Open PDF', next to it the activities they have done; for each activity the learning, and a PDF for different activities. Make it rich from a learning point of view. Act in my shoes and design it properly." |
| Builds on | `docs/AI_ACCELERATOR_HUB_JOURNEY_GAMIFICATION_MODEL.md` (every level has six activities), `docs/data-analytics-journey/`, `docs/level-specs/`, `docs/DAY_MATERIALS_SPEC.md`, `docs/CHILD_SAFETY_POLICY.md`, `docs/SKILL_ELEVATION_SPEC.md`, `packages/ai-governance`, `apps/web/lib/domain/levelRecords.ts` |
| Decisions made | (1) **Capture from all existing tables**, by a projector that reads them; no working feature is edited (owner confirmed, 2026-11-29). (2) **The unit is the level.** Each level has a **Study Pack**: a level PDF plus the six activities, each with its own PDF. (3) **Personal, not generic:** a pack mixes the course's own teaching content with the learner's own work, mistakes, feedback and focus areas. (4) **A PDF is a recall sheet, not a book:** one visual page per level and per activity showing **what I learned, what I missed, what to improve next time**, and where I am now against my goal. Long teaching text stays in the lesson pages; the PDF links to it. (5) **No AI in version 1.** Packs are assembled by rules from content the platform owns; AI-written explanations come later, under the governance policy. (6) **Private:** a pack contains personal data, so it is served only to its owner. |
| Research | `docs/RESOURCES_MODULE_RESEARCH.md` |
| Code | `apps/web/lib/resources/packCore.ts` (pure: mastery, missed, improve, last time) · `apps/web/lib/resources/pdf.ts` (PDF drawing with `pdfkit`) · `apps/web/lib/domain/resources.ts` (read-only loader) · `apps/web/app/(app)/resources/page.tsx` · `apps/web/app/api/v1/resources/levels/[levelId]/pdf/route.ts` · menu entry in `apps/web/app/(app)/layout.tsx` · `pdfkit` marked external in `apps/web/next.config.js`. Later phases: `projector.ts`, cron, migration `0029_resources`. |
| Tests | `apps/web/test/resources-pack.test.ts` (pure, 11 tests, includes real PDF output) · `apps/web/test/resources-api.test.ts` (DB, not yet run) |

---

## 1. Problem (business analysis)
A learner does a great deal: days, six activities per level, boss challenges, Agent Lab runs and prompt rewrites, help requests, reviews, projects. Today that record is spread over about fifteen tables written for grading, not for studying. Five consequences:
1. **The learner cannot go back and study a level.** There is a lesson page and a progress bar, but no single, readable pack for "Level 1" they can keep, revisit and share.
2. **Teaching and doing are separate.** The lesson text is on one screen, the learner's attempt and the reviewer's feedback on another. Nobody joins "what we teach" with "what you did, where you struggled".
3. **Everyone gets the same material.** A learner who got a quiz question wrong, used three hints on one step, or lost points on one rubric criterion sees nothing different from one who sailed through.
4. **It disappears.** After the cohort ends there is nothing to reopen in six months.
5. **No retrieval practice.** Reading again is a weak way to learn; recalling is a strong one.
**Value:** deeper understanding, higher completion and return visits, better mentor conversations, a durable asset learners keep (and a reason to stay connected), and stronger evidence for jobs (feeds the Elevation Kit and Proof Page).

## 2. Who needs what
| Who | Needs | Success looks like |
|---|---|---|
| Learner | One pack per level to study offline and on a phone; see what I did and how; know what to revisit | "I read my Level 3 pack on the train and fixed the thing I kept getting wrong" |
| Mentor | See how a learner worked and where they struggled, to coach | Fewer "what did you try?" questions |
| Content team | A clear place to add teaching notes per activity once, used for everyone | Fill a learning card, every learner's pack improves |
| Institution admin | Evidence of outcomes; resources that carry the institution's name | Exportable, privacy-safe summaries |
| AI coach (later) | Memory of what this learner already knows | Better hints, only with consent and policy approval |

## 3. Where the data lives today (audit)
| Needed for a pack | Stored in | Gap |
|---|---|---|
| Level overview, six activities (Mission Briefing, Learn, Explore GitHub, Build, Submit Proof, Evaluation and Boss) | `Level`, `Activity` (`config` JSON) | No "what you will learn" or key ideas per activity |
| Teaching content | `Content` (md, video, quiz payloads), day lessons (`docs/data-analytics-journey/days/*.md`), `DayMaterial` | Prose exists; no short outcomes, worked examples or common mistakes per activity |
| What the learner did | `ActivityProgress.data`, `DayProgress`, `Submission`, `Review`, `AgentLabRun` (prompt before and after), `HelpRequest`, `Project`, `MaterialProgress`, `BossChallengeProgress` | Scattered; "how" is partial |
| Where they struggled | Quiz answers in `ActivityProgress.data`, attempts, hint counts, rubric scores in `Review.rubricScores`, help topics | Never summarised |
| Extras to go deeper | `LibraryResource` (curated repos), `DayMaterial` links, troubleshooting catalogue | Not matched to a learner's gaps |
| Output | Nothing produces a PDF or a printable guide | New |

## 4. Solution

```
 existing tables ──projector──► LearningEvent ──┐
 course content (Level, Activity, Content, days) ─┤
 learning cards (new, reviewed teaching notes)  ──┼──► Pack assembler (rules, no AI) ──► Pack page + PDFs
 learner notes and saved items (later)          ──┘      focus areas · mastery · practice
```

### 4.1 What the learner sees
**Resources** in the menu, then a list of their journeys and levels. Each level is one card:
- **Title** "Presentations · Level 1" (journey, level number and name), a progress line, a mastery label, and an **Open PDF** button for the whole level pack.
- Expanding it shows the **six activities**, each with: status, **what I did** (one or two lines from the record: attempts, time, result), **what I learned** (the activity's key ideas, plus my focus note), and **its own Open PDF** button.
- **Go deeper** at the bottom: extras chosen for this learner (see 4.3).
- A level the learner has not started shows what they will learn and the PDF of teaching content only.

### 4.2 What is in a PDF (short and visual)
*Built in P0 and checked by rendering real sample cards to images.* **Rule: a learner should be able to look at it for one minute and recall what they learned, what they missed, and what to do next.** No paragraphs of teaching text. At most about 220 words on the level sheet, in short bullet lines of 90 characters or fewer.

**Level Recall Card (one page, plus an optional "Check yourself" page):**
1. **Header band:** journey and level ("Presentations · Level 1"), learner name, date, and the learner's **goal** in a chip ("Your goal: get a job").
2. **Journey strip:** six round nodes joined by a line, one per activity (Brief, Learn, Explore, Build, Proof, Boss), coloured by mastery (solid, done, revisit, to do, skipped), with a **progress ring** ("4 of 6").
3. **Three panels, in colour, each with a simple icon:**
   - **I LEARNED** (green, tick): up to 5 short lines, each from something the learner actually did well.
   - **I MISSED** (amber): up to 4 lines, each with the reason in a few words (for example "Quiz 70%: lessons 2 and 3").
   - **IMPROVE NEXT TIME** (blue, arrow): up to 3 concrete actions, each with how to do it in one line.
4. **Last time → this time** (only when there is a previous level): up to 3 lines marking items from the last level as *improved*, *still open*, or *new*.
5. **Where you are now:** one sentence on the current situation and the very next step.
6. **Check yourself** (second page, only if the level has quiz questions): three recall questions with the answers in small grey print at the bottom.

**Activity Recall Card** (one page): the same three panels for one activity, plus time against the estimate and the result.
Layout: A4 portrait, large type, high contrast, real text (selectable), drawn with vector shapes (rings, bars, icons), readable on a phone and in black and white.

### 4.3 Personalisation (rules, explainable, no AI)
Inputs from the record: quiz questions answered wrong, attempts, hints used, time against the estimate, rubric criteria that lost points, help requests and their topic, activities skipped.
- **Focus areas:** rank weak spots by a simple score (wrong answers, repeated attempts, low rubric criteria, help asked) and keep the top three. Each shows *why it was chosen* ("you used 3 hints on step 4").
- **Mastery label per activity:** *Not started*, *Done*, *Solid* (first-time pass, no hints), *Revisit* (hints, retries or a low rubric score). The rule is shown to the learner.
- **Extra practice:** the level's own quiz questions the learner got wrong, plus a few they got right (spaced), as "Check yourself".
- **Go deeper:** matched by tags to `LibraryResource` repos, the day's materials, and the troubleshooting catalogue entries that match the learner's help topics.
- **If a learner has no gaps** the sheet says so and offers stretch items instead, rather than inventing weaknesses.
- **Last time → this time (the follow-through loop):** the previous level's missed items are compared with this level's results, using the same measures (rubric dimensions, quiz score, boss result). Same or better means *improved*; worse or still below the pass line means *still open*. This needs no new storage in P0 because both levels' facts are read live. In P1 the learner can confirm or add their own "next time I will" actions, which are then stored and tracked.
- **Intention:** the learner's goal from onboarding (get a job, upskill at work, build a product, and so on) is shown on the card and picks the wording of the improve actions and stretch items.
- **What P0 can see today:** briefing choice; quiz score (not which questions were wrong); exploration questions right; build attempts and prompt rewrites; proof attempts; rubric scores and feedback; boss best and attempts; time from unlock to finish. Per-question mistakes are not stored today; capturing them needs a change to the quiz endpoint and is a P1 item.

### 4.4 Learning cards (the teaching layer that is missing)
A **learning card** is a short, reviewed note per activity (and per day in day-based journeys): outcomes, key ideas, a worked example, common mistakes, a few check questions with answers, and further reading. Cards are authored once and shown to every learner. They are drafted two ways: (a) **extracted by rules** from the lesson markdown and content payloads that already exist (headings, definitions, code blocks), then (b) **reviewed and edited** by the content team in the Journey Builder. Status `draft`, `reviewed`, `published`; only `published` cards appear in a pack, so the owner controls quality. Offline AI drafting by a service (the governance policy already allows the `content` purpose for services only) is possible later and still needs human review.

### 4.5 Supporting layer: the learner's record
The same projector builds the **Timeline** of everything the learner did (xAPI-shaped events with *how*), plus optional **Learnings** (a three-question reflection after a level or after getting unstuck) and a **Toolbox** of saved prompts, queries and snippets, with a **Revisit** queue (spaced, recall first) and **Export** (Markdown, JSON, xAPI). These feed the packs and are phase 2 and 3 below.

## 5. Architecture (principal view)
| Decision | Why |
|---|---|
| **Read, do not edit.** P0 assembles each sheet at request time from the live tables (`Progress`, `ActivityProgress`, `Submission`, `Review`, `BossChallengeProgress`, `LearnerProfile`). From P3 a projector (`projectEvents(userId, since)`) adds an append-only `learning_events` history for the Timeline. | No edit to a working feature; no new table or migration in P0; a failure can never block learning or grading. |
| **Packs are assembled at request time** from events plus content plus cards. They are not stored. | Always current; nothing personal sits in a file store; no retention problem; no virus-scan question (we generate, we never accept an upload). |
| **Pure assembler** (`packCore.ts`): data in, a pack structure out; the page and the PDF both render that one structure. | Fully unit-testable; one source of truth for screen and PDF. |
| **PDF made on the server** with `pdfkit` (pure JavaScript; marked as an external package for the Next.js server build; vector drawing for rings, nodes and icons; built-in Helvetica in P0) and streamed with `Cache-Control: private, no-store`. A print-friendly HTML version of the same pack is the fallback. | A real file is shareable on a phone; Indian scripts need proper shaping, so Telugu and Hindi are proven by a **spike before any commitment** (risk R1). |
| **Append-only events, xAPI-shaped.** | Standard, auditable, replayable, export-ready. |
| **Postgres full-text search**, vectors only later. | No new service. |
| **Rules for personalisation and resurfacing**, no model. | Explainable to a learner; cheap; testable. |
| **Per-institution rows, person-level export.** Merged accounts are repointed by the existing identity merge. | Fits tenancy and the identity work. |

## 6. Data model
**P0 adds no tables and no migration.** The tables below arrive in later phases (migration `0029_resources` onward).
- **`learning_cards`**: `id`, `tenantId` (null = platform-wide), `scope` (`activity|day|level`), `activityId?`, `levelId?`, `dayKey?`, `outcomes` (JSON), `keyIdeas` (JSON), `workedExample` (markdown), `commonMistakes` (JSON), `checks` (JSON: question, options, answer, why), `furtherReading` (JSON), `lang` (`en`, later `hi`, `te`), `status` (`draft|reviewed|published`), `version`, `reviewedById`, `updatedAt`. Unique `(scope, activityId|levelId|dayKey, lang, version)`.
- **`learning_events`** (append-only): `id`, `tenantId`, `userId`, `idempotencyKey` unique, `verb`, `objectType`, `objectId`, `objectTitle`, `occurredAt`, `context` (JSON: journey, level, activity, day), `how` (JSON: steps, tools, attempts, hints, minutes, prompt versions), `result` (JSON), `source`. Indexes `(tenantId, userId, occurredAt desc)`, `(userId, objectType, objectId)`.
- Later: **`learning_notes`** and **`resource_items`** (as in the Toolbox, 4.5).
No existing table changes. All are leaf tables except cards, so the identity merge handles the user-linked ones. Volume: about 2,000 events per learner over a full journey.

## 7. What is captured for "how" (projector map)
| Source | Event | "How" |
|---|---|---|
| Activity completed | `completed activity` | Attempts, quiz result by question, time |
| Day finished | `completed day` | Steps ticked, time, evidence file |
| Submission | `submitted level` | Proof type, attempt number |
| Review | `reviewed level` | Verdict, score, rubric criteria, reviewer kind (mentor or rubric), feedback |
| Agent Lab | `built agent_lab` | Agent, OS, prompt before and after, proof score |
| Help request | `asked_help`, `resolved` | Step, redacted error class, how resolved |
| Boss challenge | `completed boss` | Variant, result |
| Project, badge, material | `built`, `earned`, `opened` | Tech, repo; which badge; which material |
| AI coach chat | **not captured** | Only what the learner explicitly saves |

## 8. Privacy, safety and governance
1. **A pack contains personal data**: served only to its owner, over an authenticated route, `no-store`; never cached or shared.
2. **Sharing** is a deliberate act: "share this pack with my mentor" (a link scoped to that mentor, same institution) comes later; no public packs.
3. **Minors** may use packs privately; no sharing beyond their own mentor; no career or public use. The assembler uses no outside data.
4. **Redaction:** the learner's prompts and help text pass through the existing redaction (keys, emails, Indian phone numbers, Aadhaar-like numbers) before they enter a pack.
5. **AI governance:** no model reads a pack in version 1. Later AI features ask the policy first and fall back to rules.
6. **Rights:** the learner can download, and deletion removes events and notes; cards are course content, not personal data.
7. **Aggregates** for the institution use groups of at least 10 learners and no free text.

## 9. Non-functional requirements
| Concern | Target |
|---|---|
| Pack page | p95 under 500 ms (events and progress for one level are a few hundred rows) |
| PDF | Level pack under 3 seconds for a typical learner; under 5 MB; streams without writing a file |
| Isolation | Every query scoped to tenant and user; tests for cross-user reads |
| Resilience | Projector failure never blocks learning; the pack falls back to the live progress tables when events are missing |
| Language | English first; Hindi and Telugu after the font and shaping spike; card text keyed by `lang` |
| Accessibility | Phone-readable PDF, real text (selectable, not images), headings, alt text for figures |
| Operability | Per-institution module flag (Access Modules key `resources`); audit entries for PDF downloads |
| Testability | Assembler, focus areas, mastery rules and the extraction of cards are pure and unit-tested |

## 10. Phasing
| Phase | Delivers | Exit criteria |
|---|---|---|
| **P0 Recall sheets** (in build) | Resources page listing journeys and levels; six activities each with status, what I did, learned, missed, improve; **level Recall Card PDF** and **activity Recall Card PDF** (English, one page each); last time → this time; goal chip; Check yourself. No new tables. | Any level and any activity opens as a correct one-page visual PDF under the word limit; another learner's request is refused |
| **P1a Exact mistakes** (built) | The quiz and exploration endpoints save which questions were wrong (two lines in `journey.ts`); cards name them; Check yourself starts with them | Learner sees the exact questions missed |
| **P1b Own actions** (built) and **P2 Cards** (deferred) | The learner's own "next time I will" actions, stored in `improvement_actions` (migration `0029_resources`) and tracked across levels, shown on the card, in the PDF and in "Last time to this time". **Learning cards are deferred to P2:** they need an authoring and review screen in the Journey Builder so the content team controls what learners read; a card table with nothing to publish it would be dead weight. | A learner adds and ticks actions; the next level's card shows what they planned and whether it is done |
| **P2 Personalisation** | Focus areas, mastery labels, practice from wrong answers, Go deeper matches | A learner with gaps sees different content from one without; reasons are shown |
| **P3 Record and revisit** | Timeline, Learnings, Toolbox, spaced Revisit, Export, mentor sharing | Revisit used weekly (target to test) |
| **P4 Languages and AI** | Hindi and Telugu PDFs; AI explanations and coach memory under governance; Open Badges and CLR export | Policy approval, consent flow, font proof |

## 11. Success measures
Pack opens and PDF downloads per active learner; return visits to a level after completion; revisit completion; level and cohort completion against a comparison group; mentor use; Elevation Kit use. Evidence caution: spaced and retrieval practice show solid effects in meta-analyses (reported around g 0.5 to 0.7), while reflection journals and portfolios show gains in self-reflection, with little direct proof of better grades; so we build retrieval into the packs and measure outcomes before promising any.

## 12. Risks
| # | Risk | Mitigation |
|---|---|---|
| R1 | Telugu and Hindi PDFs break or look wrong (complex script shaping) | A one-day spike with the real fonts before commitment; fallback is the print-friendly HTML version |
| R2 | Content gap: no learning cards yet | Rule-based extraction from existing lessons, plus a review workflow; only reviewed cards are shown |
| R3 | Packs expose personal data | Owner-only route, `no-store`, redaction, tests for cross-user access |
| R4 | PDF generation load or time on serverless | Build only the requested pack; stream; cap size; measure in P0 |
| R5 | Personalisation feels arbitrary | Always show why; rules are simple and visible |
| R6 | A projector bug misstates what a learner did | Projector is pure and heavily tested; the pack can fall back to live tables; learners can see the source of each line |
| R7 | Name clash with the existing staff "Resources" menu group | Staff keep the Library link; learners get Resources, with the Library inside it |
| R8 | Scope creep into AI | Fenced to P4 behind governance |

## 13. Acceptance criteria
- [ ] AC-1: Given source rows (activity, day, submission, review, Agent Lab, help, boss, project, badge), when projected, then each becomes exactly one event with verb, object, time, context and "how"; re-running adds nothing; a later change adds a new event.
- [ ] AC-2: Given a learner, when opening Resources, then each of their levels shows title, progress, mastery and an Open PDF button, and its six activities show status and "what I did".
- [x] AC-3: Given a level, when its PDF is requested, then it is a real PDF of at most two pages with a header, the six-node strip with the ring, and the three panels **I LEARNED**, **I MISSED**, **IMPROVE NEXT TIME**, and the level sheet has at most about 220 words with each line at most 90 characters.
- [x] AC-4: Given an activity, when its PDF is requested, then it is one page with that activity's three panels, time against the estimate and the result.
- [x] AC-5: Given a learner with a low quiz score, a low rubric dimension, a boss below full marks, a skipped activity or several attempts, when the sheet is built, then each appears under I MISSED with the reason, and a matching action appears under IMPROVE; given a learner with no gaps, then the sheet says so and offers stretch items.
- [x] AC-5b: Given a previous level with missed items, when the next level's sheet is built, then "Last time → this time" marks each *improved*, *still open* or *new* by the same measure; with no previous level the section is absent.
- [x] AC-5c: Given the learner's onboarding goal, when the sheet is built, then the goal shows in the header and the stretch wording follows it.
- [x] AC-6: Given each activity, when the mastery label is computed, then it follows the stated rule (Not started, Done, Solid, Revisit).
- [x] AC-14: (P1, built) Given a quiz or exploration result with wrong answers, when the quiz endpoint saves a pass, then the wrong question numbers are kept beside the score; the Recall Card names the questions missed, the action says how many to redo, Check yourself lists them first, and a pass with any wrong answer is not marked solid. Older records without the list behave as before. Only the passing attempt's mistakes are kept (failed attempts are not stored).
- [x] AC-15: (P1b, built) Given a learner's own "next time I will" actions for a level, when the card is built, then open ones show first, dropped ones are hidden, at most five, each short; the PDF lists them with a tick box above ruled lines; the next level's "Last time to this time" leads with what was planned (done = better, open = still open). The learner can add, tick, drop and re-open actions, and adopt the card's suggestions; only the owner can change them; personal numbers are refused; at most 20 open per level; every change is audited.
- [x] AC-16: (built) One PDF per level replaces the separate level and activity PDFs: page 1 the Recall Card, page 2 every activity (status, what was done, first miss, first next step), page 3 the plan and the self-check. At most three pages. An old `?activity=N` link returns the same PDF.
- [ ] AC-7: (P1) Given a published learning card, when a sheet is built, then its outcomes and checks are used; a draft card never is.
- [ ] AC-8: Given another learner's id or a guessed URL, when a pack or PDF is requested, then it is refused; responses are `private, no-store`.
- [ ] AC-9: Given prompts or help text with secrets or personal numbers, when added to a pack, then they are redacted.
- [ ] AC-10: Given the projector fails, when the learner finishes an activity or submits a level, then that still succeeds, and the pack still loads from live tables.
- [ ] AC-11: Given an under-18 learner, when using Resources, then packs work privately and sharing beyond their own mentor is refused.
- [ ] AC-12: Given a deletion request or an account merge, when processed, then events and notes are deleted or repointed with the account.
- [ ] AC-13: Given a PDF with Hindi or Telugu text, when rendered, then the letters are correct (checked by the spike before P4 ships).

## 14. Decisions
**Decided:** (1) capture from all existing tables by projection; (2) level-wise packs with per-activity PDFs; (3) personalise by rules, no AI in v1; (4) private, owner-only.
**Still open, with my recommendation:**
1. **PDF method:** server-generated real PDF with `pdfkit`. (Decided for P0; Telugu and Hindi proven by a spike before P4.)
2. **Who writes the learning cards:** rule-extracted drafts, reviewed by the content team in the Journey Builder. (Recommended.)
3. **Languages:** English first, Hindi and Telugu after the font spike.
4. **First build:** P0 Level packs.
5. **Mentor view and sharing:** later (P3), consent-based.
6. **Retention:** keep until the learner deletes; alumni keep access.

## 15. Out of scope
AI-written explanations and coach memory (P4); a public learner portfolio (the Proof Page); rich-media notes; sharing with other learners; any change to grading, XP or reviews; accepting uploaded PDFs.

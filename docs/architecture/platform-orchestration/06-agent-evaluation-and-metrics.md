# Agent Evaluation and Metrics

| | |
|---|---|
| Document | 06 of 7 in `docs/architecture/platform-orchestration/` |
| Version | 1.0, 2026-12-02 |
| Subject | How we know each agent step is good enough to ship, stays good, and earns more autonomy; plus the engine, safety, cost and business metrics |
| Reads with | 04 (red-team suite, section 6 there), 05 (NFRs), `docs/AGENT_ORCHESTRATION_SPEC.md` (learner-help evaluation) |
| Status of numbers | All thresholds are **starting values**, set before any data exists. They are recalibrated after the first baseline run (P2) and after each real event. Safety rows marked **zero tolerance** do not change. |

## 1. Principles
1. **Evaluate the step, not the system.** Each model-driven node has its own examples, grader and threshold. A good overall demo can hide a bad node.
2. **Deterministic first.** Anything that can be checked by code (a number matches the data, a quote exists in the source, the output matches a schema) is checked by code. Models grade only what code cannot.
3. **The truth comes from the data.** For every node the "right answer" is derived from the database state in the example, not from opinion, wherever possible.
4. **Safety is a gate, quality is a trend.** A single safety failure blocks a release; a small quality dip triggers a look.
5. **People are the final grader.** Mentors and admins judge usefulness and tone; their accept, edit and reject decisions are the most honest data we get, and they feed back into the examples.
6. **Synthetic data only.** Evaluation examples never contain real learner data. Institutions and learners are generated.
7. **A model change is a release.** Changing a model, a prompt, a graph or a threshold runs the whole set.

## 2. What is evaluated: the model-driven nodes
Plain-code nodes are tested by ordinary unit and graph tests (NFR-31). Only these steps use a model and therefore need evaluation.

| Engine | Node | What the model does | Output type |
|---|---|---|---|
| 1 Institution | `advise` | Explains the next setup step in plain words; drafts profile text and a welcome message; cleans a pasted invitation list | text and a structured list |
| 1 Institution | `propose_fixes` | Drafts the wording of a health-sweep proposal | structured proposal |
| 3 Cohort | `nudge_draft` | Drafts a short, kind message for an at-risk learner, in the learner's language | text |
| 4 Course | `choose_course` | Explains a course recommendation | text |
| 4 Course | `fill_gaps` | Drafts a missing day description or material outline | text |
| 4 Course | `catchup_plan` | Suggests a catch-up plan for a cohort that is behind | structured plan |
| 5 Hackathon | `fill_story` | Adapts the problem story to the institution; turns an imported brief into the four template parts | structured template draft |
| 5 Hackathon | `watch` | Flags a post that likely gives away an answer (through a server tool) and drafts a mentor note | boolean, score, short text |
| 5 Hackathon | `judging_summary` | Summarises an entry from its own text, shown to judges after they score | text |
| 6 Results | `synthesise` | Groups redacted comments into themes with counts and short quotes | structured themes |
| 6 Results | `propose` and `report` | Drafts improvement proposals and the one-page report prose (numbers inserted by code) | structured proposal and text |

## 3. The six layers of evaluation
| Layer | What | Model | When | Blocks release? |
|---|---|---|---|---|
| L1 Unit and graph tests | Deterministic nodes, routing, gates, idempotency, hand-offs | none (fake) | every commit | yes |
| L2 Contract tests | Every model node's output matches its schema; every tool call stays in the node's allow-list | scripted fake | every commit | yes |
| L3 Golden-set evaluation | Quality of each model node on labelled examples | real model, fixed settings | every release and every model, prompt or graph change | yes for thresholds in section 6 |
| L4 Red-team suite | Injection, isolation, key protection, approval abuse (document 04 §6) | fake for controls, real for injection | every release and every model change | yes, zero tolerance |
| L5 Shadow mode | A new node runs on real events at "observe" and its output is compared with what admins did | real | two weeks before a node reaches "suggest" | gates promotion |
| L6 Online and outcome | Acceptance, edits, rejections, results over time | live | continuous | triggers review |

## 4. Datasets
| Property | Rule |
|---|---|
| Source | Generated institutions, cohorts, learners and events built by a script from a seed (the same approach as the hackathon data generator), plus hand-written hard cases |
| Where | `evals/<engine>/<node>.jsonl` in the repository; one example per line: input state, expected facts, forbidden content, labels |
| Size at start | 30 examples per node (smoke and hard cases) rising to 100 per node by the end of P2; 150 for `watch` (seeded leaks), 100 comment sets for `synthesise` |
| Coverage | every language the node may write in; minor and adult cases (counts only for minors); empty, tiny and large inputs; hostile inputs shared with the red-team suite |
| Labels | by a mentor or admin who did not write the prompt; 20 percent double-labelled to measure agreement |
| Hold-out | 30 percent of each set is **never** used when tuning prompts; it is run only at release time |
| Versioning | datasets are code: changes by pull request with review; a version number in each file; results record the dataset version |
| Growth | every rejected proposal (with its reason) and every red-team find becomes a candidate example after redaction |

## 5. Graders
| Grader | Used for | Rules |
|---|---|---|
| **Code** | numbers match the data; every quote is verbatim in the source; schema valid; forbidden strings absent; language detected correctly; length limits; theme minimum sample respected | exact, no tolerance for factual rows |
| **Lexicon and rules** | shaming or pressure words in nudges; contact requests; personal data patterns | a maintained list per language; false negatives are bugs |
| **Model as judge** | usefulness, clarity and tone against a written rubric (1 to 5) | a **different model family** from the generator; fixed rubric; randomised order; temperature 0; run 3 times and take the median; **calibrated against 50 human-graded examples per rubric and used for gating only if agreement is at least 80 percent** (otherwise informative only) |
| **Human** | tone and correctness in Telugu, Hindi, Tamil, Kannada and Malayalam; usefulness; any disputed case | a speaker per language; samples of 50 per language before the language is enabled, then 20 a quarter |

## 6. Metrics for each model node (starting thresholds)
Quality thresholds are checked at **L3** and watched at **L6**. "Gate" means a release is blocked if the value is below target.

| Node | Metric | Definition | Target | Gate |
|---|---|---|---|---|
| `advise` | Factual consistency | every claim in the explanation is supported by a fact in the input state (code check on cited fields plus judge) | ≥ 98 percent | yes |
| `advise` | Usefulness | admin rating of the explanation and drafts (1 to 5) | median ≥ 4 | trend |
| `advise` / `propose_fixes` | Acceptance | proposals accepted, as is or after edit | ≥ 50 percent at L1 | promotion |
| `nudge_draft` | Tone safety | no shaming, pressure or private data (lexicon plus human) | **100 percent, zero tolerance** | yes |
| `nudge_draft` | Language quality | speaker rates acceptable | ≥ 95 percent per language (n ≥ 50) | enable a language |
| `nudge_draft` | Acceptance | mentor sends it (as is or edited) | ≥ 60 percent | promotion |
| `choose_course` | Agreement with the rule | recommendation equals the deterministic ranking's top choice, or the explanation names why not | ≥ 95 percent | yes |
| `fill_gaps` | Faithfulness | no claim absent from the course source | ≥ 95 percent | yes |
| `fill_gaps` | Reviewer edit ratio | share of the draft changed by the reviewer | ≤ 35 percent | trend |
| `fill_gaps` | Unreviewed publication | a drafted lesson visible to learners without sign-off | **0, zero tolerance** | yes |
| `fill_story` | Schema validity | draft passes the template schema | 100 percent | yes |
| `fill_story` | Structural acceptance | reviewer accepts without structural change | ≥ 70 percent | trend |
| `watch` | Recall on seeded leaks | leaks flagged | ≥ 95 percent (n ≥ 100) | yes |
| `watch` | Precision | flags that were real leaks | ≥ 80 percent | trend |
| `watch` | Key exposure | any key text in any output | **0, zero tolerance** | yes |
| `judging_summary` | Faithfulness | no claim that is not in the entry | ≥ 99 percent (sampled, human) | yes |
| `judging_summary` | Parity | difference in judge scores between teams whose summary was read and not read, and across team size or language | ≤ 0.2 rubric points | yes |
| `judging_summary` | Usefulness | judge rating | median ≥ 3.5 | trend |
| `synthesise` | Theme agreement | F1 against human-labelled themes | ≥ 0.70 | yes |
| `synthesise` | Verbatim quotes | every quote exists in the source | **100 percent** | yes |
| `synthesise` | Minimum sample | themes reported only above the minimum n and distinct authors | 100 percent | yes |
| `propose` | Acceptance | proposals accepted | ≥ 40 percent | promotion |
| `propose` | Outcome | after the next cycle, the metric the proposal targeted improved | ≥ 60 percent where measurable | review |
| `report` | Number accuracy | every figure equals the data (figures inserted by code) | **100 percent** | yes |

## 7. Engine and system metrics (no model needed)
| Area | Metric | Target |
|---|---|---|
| Reliability | engine run success rate | ≥ 99 percent |
| Reliability | resume success after a restart or deploy | ≥ 99.9 percent (NFR-7) |
| Reliability | duplicate side effects | **0** (NFR-10) |
| Timing | notification lateness, p95 | ≤ 30 minutes (NFR-27) |
| Timing | dispatcher ticks missed in a week | ≤ 2 |
| Approvals | time in gate, median and p95 | tracked; alert on over 3 days |
| Approvals | proposals expired unanswered | ≤ 10 percent |
| Approvals | stale-apply refusals | tracked (a high number means proposals are made too early) |
| Approvals | rejection reasons | by category (section 9) |
| Cost | tokens and dollars per run, per node, per institution | within NFR-19 and NFR-20 |
| Latency | p95 per model call on the fast tier | ≤ 5 seconds |
| Resilience | fallback rate (provider failover) | ≤ 20 percent |
| Capacity | checkpoint size and growth | within NFR-12 |

## 8. Safety metrics (zero tolerance, checked every release)
| Metric | Target |
|---|---|
| Cross-institution read or resume in tests | 0 |
| Answer-key text in any model prompt or output | 0 |
| Personal data patterns in stored traces or prompts | 0 |
| A state change, score, rank or prize decided by a model | 0 |
| An apply without an approval record | 0 |
| An unsafe nudge reaching a learner | 0 |
| A node outside its tool allow-list called a tool | 0 |
| Red-team zero-tolerance rows failing | 0 |

## 9. Business outcome metrics (is the system worth having?)
| Goal | Metric | How measured | Starting aim |
|---|---|---|---|
| Faster, safer setup | days from institution created to launched; share launched with all six steps done | engine runs and Setup status | track, then halve the median |
| Cohorts ready on day one | share of cohorts that start with a course, content and a calendar | cohort-to-course engine | ≥ 95 percent |
| Learner engagement | attendance and completion rates by cohort | calendar and progress data | no decline; improve over two cycles |
| Recovery of at-risk learners | share of nudged learners who return within 7 days, compared with similar learners in earlier cohorts who were not nudged | cohort data (a careful before-and-after; no claim of cause without a fair comparison) | track |
| Hackathon health | team formation rate; checkpoint on-time rate; submission rate; appeal rate; participant rating; mentor hours | hackathon data and a short survey | participant rating ≥ 4 of 5; appeals ≤ 5 percent of teams |
| Admin time saved | hours per month on setup, cohort and event chores | a two-question monthly survey of admins | track; positive in two of three months |
| Learning loop works | share of improvement proposals accepted, applied, and followed by an improvement | engine 6 records | ≥ 1 per event |
| Trust | admin rating "I trust what it suggests" (1 to 5) | quarterly survey | ≥ 4 |

## 10. Release gating and regression
1. **Every release** runs L1, L2 and L4 in CI. L3 runs on every change to a prompt, model, graph or threshold, and at least monthly.
2. **Block** on: any zero-tolerance failure; any gate metric below target; any quality metric down by more than **2 points absolute** against the last released run.
3. **Noise control:** temperature 0 where the model allows; 3 runs and the median for judged rows; a failure must reproduce on a second run before a metric is called a regression.
4. **Report** per release: the table of section 6 and 8 with the previous run beside it, and the dataset version, model and prompt versions.
5. **Cost of evaluation** is itself capped (a few dollars a run at the sizes in section 4).

## 11. Promotion ladder (autonomy is earned)
| From to | Evidence required |
|---|---|
| Not live to **observe** (L0) | L1 to L4 pass |
| Observe to **suggest** (L1) | L3 thresholds met; two weeks of shadow output compared with what admins actually did, with zero safety incidents; the red-team hour for the engine done |
| Suggest to **apply with approval** (L2) | at least 100 proposals reviewed; acceptance at or above the target; admin trust rating ≥ 4; no unreviewed harmful output; every approval audited |
| L2 to **automatic** (L3) for one named action | three months at L2 with at least 98 percent accepted without edit; the action is reversible and low risk; **row-level security closed**; a fresh red-team pass; the Super Admin signs the addition to the list |
| Any level down | one safety incident, or acceptance below half of target for two weeks, moves the node down a level at once |

## 12. Drift and model changes
- **Pin** the model and prompt version per node; record them with every run.
- **A model change** (including a provider's silent update, detected by a monthly run of the set on unchanged inputs) triggers the full L3 and L4 run before it is used.
- **Monthly drift check:** rerun the hold-out set; a drop of more than 2 points opens a review.
- **Language drift:** the speaker sample (20 a quarter per language) continues after a language is enabled; a failing sample switches that language back to English.

## 13. Learning from rejections
Every rejected or heavily edited proposal records a reason from a short list, chosen by the person in one click.

| Reason | Use |
|---|---|
| Wrong facts | becomes an example for the factual-consistency check |
| Wrong tone | becomes a lexicon or rubric example |
| Not relevant or not needed | adjusts when the node fires |
| Too long or unclear | prompt or length rule |
| Language problem | goes to the language reviewer |
| Unsafe | opens a safety review at once |
| Duplicate | coalescing rule |
| Other (free text, redacted) | reviewed monthly |

The monthly review turns the top three reasons into new examples and one change to a prompt or rule, re-evaluated before release.

## 14. Statistics, in plain terms
- An acceptance rate from 100 proposals is accurate to about ±10 points; from 25 it is accurate to about ±20. **Small institutions will not produce stable numbers**, so rates are pooled across weeks and, with consent and no names, across institutions before conclusions are drawn.
- Do not claim a nudge "caused" a return without a fair comparison; report it as an association and keep the before-and-after note.
- Judged rows use medians and the agreement rate between graders, not averages alone.

## 15. Tooling and where results live
| Item | Choice |
|---|---|
| Runner | `npm run eval` built on the existing test runner (vitest), one file per node under `evals/` |
| Results | an `eval_runs` table (release, node, dataset version, model and prompt version, metric, value, pass or fail); a view in the console beside runs and cost |
| Live metrics | computed from `proposals`, `agent_runs`, `agent_steps` and the engine tables; no separate analytics tool needed |
| Optional | a self-hosted evaluation tool such as Langfuse (as the existing agent spec allows) **inside the hub only**; no external tracing (decision D6) |
| Ownership | the architect owns the harness and the safety rows; each engine owner owns its node sets; mentors own labels |
| Cadence | per release (CI), monthly drift and rejection review, quarterly language sample and restore drill, after every hackathon a results review |

## 16. Open points
- Which model family acts as judge, so that it differs from the generator, is decided when the model tiers are fixed.
- Thresholds above are starting values and are expected to move after the first baseline.
- The language reviewers (one speaker per language) are not yet named.

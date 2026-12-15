# Milestone feed: automatic congratulations, encouragement and a shareable card

| | |
|---|---|
| Status | Built 2026-11-29 (not yet deployed). Pure rules tested (10 tests) and the share picture rendered and viewed. Database tests (`test/milestone-api.test.ts`) are written but have not been run: no test database here. |
| Date | 2026-11-29 |
| Trigger | "Put feed updates automatic based on their level changes, add congratulations, encourage the learner to continue, use psychometric analysis… the learner can post it on LinkedIn, Instagram, WhatsApp, Facebook… generate the image… the feed should have that feature… minimal effort." |
| Builds on | `docs/FEED_ENGAGEMENT_SPEC.md`, `docs/LEARNER_ENGAGEMENT_RESEARCH.md`, `docs/LEVEL_TITLES_SPEC.md`, `docs/AI_GOVERNANCE_POLICY` rules (no learner LLM by default), `docs/CHILD_SAFETY_POLICY.md` |

## 1. Problem
Passing a level is the biggest moment in a learner's journey, yet the feed stays silent: every post is typed by a person. The learner gets one plain notification, classmates never see the win, and nothing helps the learner tell anyone outside the app. Learners are working professionals and career switchers, who gain most from a visible, shareable proof of progress.

## 2. Solution
1. **Automatic win post.** When a level is approved, the feed gets one `win` post for it, so classmates can cheer and comment. Under-18 learners get no feed post (they get the private card only). The learner can hide it.
2. **Encouragement that fits the learner.** A pure rule module reads behaviour the platform already records and chooses the wording of the congratulation and the nudge to continue. It never shows a label.
3. **Share card.** A generated picture (1080 x 1080) with the learner's first name, the level and the title unlocked, plus ready-made post text. The learner can download the image, copy the text, share on mobile with the system share sheet, or open LinkedIn, WhatsApp, Facebook or X with the text pre-filled. Instagram has no web share link, so the learner downloads the image and posts it there. Sharing is always the learner's own action.

## 3. "Psychometric analysis": what this means here, and what it does not
This is a **behavioural signal reading**, not a psychological test.
- Inputs: streak length, retries before passing, changes requested then fixed, pace against the planned time, quiz and proof scores, feed activity (questions and replies).
- Output: one of five **tones** (steady, resilient, sprinter, explorer, builder) used only to pick wording, for example "You came back after feedback and passed. That is how skill is built."
- Never stored as a profile, never shown as a label, never used for grading, ranking, XP or staff reports, never sent to an AI model.
- No questionnaire, no personality scoring. Under-18 learners get the neutral "builder" wording only; no signal is read.
- A real psychometric instrument (a validated questionnaire) would need consent, legal review (`PENDING_LEGAL.md`) and a child-safety review. It is out of scope.

## 4. Rules
- One win post per learner per level (a repeat approval never posts twice).
- The post says what was achieved, in the learner's voice-free wording ("Roopa passed Level 3: Prompts that work"), never a score, never a rank, never personal details.
- The share card shows first name, level number and title, journey name, and the learner's unlocked title. It never shows a score, XP, email or photo.
- The image and text are made on request, only for the signed-in owner of an approved level, and are not stored.
- Hidden posts stay hidden. A learner can still share the card.

## 5. Where it appears
- **Feed:** the automatic win post (cohort), with a **Share** button on the learner's own win.
- **Resources > level page:** a "Share your win" button once the level is approved.
- **Notification** on approval: the encouragement text and a link to the share card.

## 6. Code and tests
- `lib/domain/milestoneCore.ts` (pure): `readSignals`, `pickTone`, `encourage`, `shareText`, `winBody`.
- `lib/domain/milestone.ts`: `postWin` (called in the approval step), `shareCard` (loads the facts for the owner).
- `app/api/v1/share/levels/[levelId]/image/route.ts` (PNG via `next/og`), `.../text/route.ts`.
- `components/share/ShareCard.tsx` (client): preview, download, copy, share links.
- Tests: `test/milestone.test.ts` (pure), `test/milestone-api.test.ts` (database).

## 7. Acceptance criteria
- [ ] AC-1: Given a level approval, when it is saved, then exactly one `win` post exists for that learner and level; a second approval does not add another.
- [ ] AC-2: Given an under-18 learner, when a level is approved, then no feed post is created, and the encouragement uses the neutral wording.
- [x] AC-3: Given the same behaviour signals, when the tone is picked, then the result is the same every time; and each of the five tones is reachable and has different wording.
- [x] AC-4: Given a learner who needed changes before passing, then the tone is "resilient"; given a streak of 7 or more days, "steady"; given a pass in well under the planned time with strong scores, "sprinter"; given two or more feed questions or replies, "explorer"; otherwise "builder".
- [x] AC-5: Given the share text, then it names the level and title, contains no score, XP, email or phone number, is under 700 characters, and has a LinkedIn and a short (WhatsApp) version.
- [ ] AC-6: Given the image route, then only the owner of an approved level gets a PNG; another learner, a locked level or a signed-out request is refused; responses are `private, no-store`.
- [ ] AC-7: Given a failure while posting the win or sending the notification, then the approval itself still succeeds.
- [x] AC-8: Given the share card, then it contains only first name, level, title and journey.

## 7b. What is where
- Automatic win post and notification: `postWin` in `lib/domain/milestone.ts`, called after an approval is saved in `lib/domain/review.ts` (best effort, never undoes an approval).
- Share panel: `components/share/ShareCard.tsx`, shown on `/resources/[levelId]` once the level is approved, and linked from the learner's own win card in the feed ("Share your win").
- Picture: `components/share/cardElement.tsx`, served by `app/api/v1/share/levels/[levelId]/image` (PNG, owner only, never cached). Text and encouragement: `.../share/levels/[levelId]`.
- Time on a level is not stored per level yet, so the "sprinter" tone is not read in production (the rule and its test exist); the other four tones are.

## 8. Out of scope
AI-written messages; a validated psychometric questionnaire; automatic posting to LinkedIn, Facebook or Instagram (needs each network's login and approval, and the learner should press the button); video cards; streak-loss warnings (a separate nudge feature).

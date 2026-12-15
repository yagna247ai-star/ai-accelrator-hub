# Learner modules: Ideas & Improvements, and Fixes / Issues

| | |
|---|---|
| Status | Draft v0.4, **built on branch `feature/learner-ideas-issues` (steps 1 to 7) and amended after the design review (fixes M1 to M7, L1 to L4, L6, L8); not deployed, migration `0032_ideas_issues` written and NOT applied.** Ran: lint, `tsc`, pure suite (74 files, 736 tests, all pass). Did not run: database tests (`ideas-api`, `issues-api`, `feedback-rewards`, `feedback-files`, `feedback-erase`: no `TEST_DATABASE_URL`) and browser tests (`e2e/feedback-*.spec.ts`: no browser or migrated database here). Step 8 (reviewer pass, deploy, migration) needs Vishal's OK. Open questions in section 12 were built with their stated defaults. |
| Trigger | Vishal, relayed by MausBot: "two new learner modules: (1) Ideas & Improvements, (2) Fixes / Issues", from the draft `learner-spec-v2.md` (13 optional suggestions). First slice: suggestions 6, 1, 3, 10, plus 13 (privacy guard) because it is cheap. |
| Builds on | `docs/CUSTOMIZE_MODULES_SPEC.md` (module on/off), `lib/domain/xp.ts` (`awardXp`), `lib/domain/badges.ts`, `lib/server/audit.ts` (`notify`), `lib/domain/files.ts` and `POST /api/v1/files`, `lib/ai/coach.ts` (`redact`), `lib/server/http.ts` (`route()` limits), `docs/INSTITUTIONS_SPEC.md` (every row belongs to one institution) |
| Size | **L** overall. First slice about **M to L**: 7 new tables, about 14 API routes, 5 learner screens, 2 admin screens, 1 migration. |
| Defaults (from Vishal) | Ideas are visible institution-wide. A learner sees only their own issue reports. |

## 1. Problem
Learners have no way to tell the team what to improve or what is broken. Today the only channels are the Agent Lab help request (`HelpRequest`, one problem type, tied to an Agent Lab step) and word of mouth. Good feedback is lost, learners do not see that it was heard, and admins have no inbox.

## 2. Solution
Two modules, one shared base:
1. **Idea Lab** (`/ideas`): learners suggest improvements, see and upvote their institution's ideas, and follow each idea's status. Admins triage in an inbox.
2. **Report a Problem** (`/issues`): learners report a problem from any page with the page, role, browser and last error attached for them. They see only their own reports. Admins triage on a board. After "Fixed", the reporter confirms it works.
3. **Shared:** XP and badges, in-app notifications, one on/off switch per module in Customize, privacy guard on every text box and screenshot.

## 3. What was checked in the repo (review result)
| Draft says | Repo reality | Decision |
|---|---|---|
| Scope by `institutionId` | The repo names it `tenantId`, with a relation to `Tenant`; every query filters on it. | **Amended:** all new tables use `tenantId`. |
| `IssueReport.internalNote` as a column | A column is one careless `select`/spread away from reaching the learner API. | **Amended:** internal notes live in their own table `IssueNote`; learner DTOs are built from an allow-list, never spread from a row. |
| "Merge duplicates" | No model for it. | **Amended:** `Idea.mergedIntoId`, votes copied across without double counting, merged idea hidden and redirected (section 6). |
| Status changes | No history in the draft. | **Amended:** `IdeaStatusEvent` and `IssueStatusEvent` tables (who, from, to, public note, when). Statuses are plain strings with a comment, as everywhere else in this schema. |
| Reuse `POST /api/v1/files` | Works, but `readFile` lets only the owner, a moderator, Agent Lab reviewers or avatar viewers read a file; `entityType` is free text. | **Amended:** add allowed entity types `idea` and `issue`; the uploader may read them, and an admin (`institute:manage`) may read one **only once it is attached** to an idea or report; moderators and every other learner may not; an upload is attached to an idea or report only if the same person uploaded it in the same institution (section 6). |
| Rate limits "already wired" | Redis limits exist, but only through `route({ limit })` and `rateLimitShared`; they turn on only when the Redis keys are set (not set today). Without Redis they are per instance. | **Confirmed with a caveat:** every new write route sets a limit; spam control also relies on the daily XP cap and a per-person pending cap (section 5). |
| XP "daily cap of 3" | `awardXp` is idempotent by `idempotencyKey` (unique) and bounded to 1 to 1000, but has no cap. | **Amended:** the cap is built from slot keys `contrib:<user>:<day>:<1..3>`; the unique key makes it safe when two requests arrive together (section 7). |
| Badges "Idea Spark, Bug Hunter, Shaper" | `Badge` rows are global (`tenantId` null) with a JSON `condition`; `evaluateBadges` knows five condition types. Production is never seeded. | **Amended:** the three badges are added by the migration (`INSERT … ON CONFLICT (code) DO NOTHING`); `evaluateBadges` gets three new condition types. |
| Notifications reused | `notify(tx, tenantId, userId, template, { title, body, href, tone })` writes an in-app `Notification`. | **Confirmed.** Payload carries a title and link only, never the internal note. |
| Customize "blocks its API" | Customize today hides menu entries and redirects pages (in the app layout). It does **not** block API routes. | **Amended:** new helper `requireModuleOn(ctx, key)` called first in every new route (section 9). |
| "Blockers alert Super Admin" | `Ctx.superAdmin` is true for `globalRole` super_admin or a super_admin membership. | **Amended:** notify the institution's `tenant_admin` members and every Super Admin, and make the alert visible to a Super Admin working in another institution (section 5, "Blocker alert"). |
| Overlap | `HelpRequest` (Agent Lab step help) already exists and has its own queue at `/review/help`. | **Kept separate.** A report started from an Agent Lab screen offers a link to the help request instead; no data is merged. |

## 4. Behaviour
### 4a. Idea Lab (learner)
- **Submit:** title (5 to 120 characters), description (10 to 2000), area (Courses, Tools, Dashboard, Gamification, Other), up to 3 screenshots (images only). Plain text only.
- **Duplicate check (item 1):** while the title is typed (after 3 words, 400 ms pause), the form lists up to 5 similar ideas from the same institution. Each has "Vote for this instead". The learner can still post.
- **List:** every idea in the institution except merged and declined-and-hidden ones. Sort Top (votes), New, Shipped. Filter by area. Search by title.
- **Vote:** one per learner per idea; tap again to remove. A learner cannot vote on their own idea.
- **Statuses:** New → Under review → Planned → Shipped, or Declined with a reason. The learner is notified on every change.
- **"You asked, we built" (item 3):** `/ideas?tab=shipped` lists Shipped ideas, newest first, each with the admin's short public note and the date. It is also a card on the dashboard when there is at least one shipped idea this month (reuse the existing card style).
- **Who is shown as the author:** their display name, except when their setting `leaderboardVisibility` is `private` or they are a minor (`ageBand` not `adult`): then "A learner". Admins always see the real name.

### 4b. Report a Problem (learner)
- **Report from any page (item 6):** a floating "Report a problem" button in the app shell (learner and staff). It opens a small form: title, "What happened?", "What did you expect?" (optional), severity (Blocker, Major, Minor; default Minor), screenshot. The page path, the role, the browser family and version, the operating system, the screen size and the last on-page error message are attached automatically and shown to the reporter before sending, with a way to untick the error.
- **Privacy guard (item 13):** a one-line note under every text box and screenshot picker: "Do not include passwords, phone numbers, ID numbers or other people's details." The server also removes emails, phone numbers, ID numbers and API keys from every text with the same `redact` used by the coach and Agent Lab help (`lib/ai/coach.ts`), and says how many it removed. Screenshots cannot be cleaned; the note is the only guard there.
- **My reports:** `/issues` lists the person's own reports with status. The detail page shows the status history and the admin's public replies. A report belongs to one person: any other learner who opens its URL gets "not found".
- **Statuses:** Open → Acknowledged → In progress → Fixed → Closed, or Can't reproduce.
- **Fix verification (item 10):** when an admin sets Fixed, the reporter is notified and sees "Is it working now?" with Yes and No. Yes closes the report. No reopens it to In progress, with a count of reopens. If the reporter does nothing for 14 days, an admin can close it (no automatic closing in the first slice).
- **Confirmed report XP:** see section 7. "Confirmed" means an admin moved it to Acknowledged.

### 4c. Admin
- **Ideas inbox** (`/admin/ideas`): filters by status, area, cohort; change status; write a public reply or shipped note; decline with a reason (required); merge duplicates; sees the author's real name.
- **Issues board** (`/admin/issues`): columns by status; filter by severity, assignee, cohort; set severity; assign an owner (a staff member of the institution); add internal notes (never shown to the reporter); link a release or commit (free text, at most 200 characters); the reporter's attached context is shown.
- **Blocker alert:** a new report with severity Blocker notifies the institution's admins and the super admins (in-app). Changing a report to Blocker later does the same once.
- Triage needs the permission `institute:manage` (Institution Admin and Super Admin) in the first slice. A lighter permission for mentors or support is later (section 10).

## 5. Rules and safety
- **Institution scoping:** every read and write includes `tenantId` from the signed-in context, never from the request. **Child tables have no `tenantId`** (`IdeaVote`, `IdeaStatusEvent`, `IssueNote`, `IssueStatusEvent`, `FeedbackFile`), so the rule is: load the parent with `{ id, tenantId: ctx.tenantId }` first and answer 404 if it is not found; later writes to the parent also carry `tenantId`. This applies to vote, unvote and both ends of a merge (the idea being merged **and** `intoId`). Tests in `ideas-api` try each of them from another institution.
- **Hidden ideas:** an admin may hide an idea (`Idea.hiddenAt`, `PATCH /admin/ideas/:id { hidden }`, audited as `idea.hide` / `idea.unhide`). A hidden idea is kept with its votes and history, but **no learner query returns it, not even to its author**: lists, "My ideas", the idea page, the similar-ideas check, vote, unvote, the "shipped this month" card and merge targets all filter on `hiddenAt is null`. Staff still see it (with a "Hidden" badge) and can show it again. Use: spam or unsuitable text. The learner DTO never carries the flag.
- **Decline reason:** a Declined idea is visible to its author and staff only. After a Declined idea is looked at again (Declined → Under review), the move stays in the history but the reason is shown to the author and staff only; the rest of the institution sees the move without the note.
- **Similar ideas** are drawn from ideas the person may see, **excluding Declined and hidden ones**.
- **Blocker alert (AC-15):** a notification belongs to one `(institution, person)` pair and a link cannot switch institution, so a Super Admin working in another institution would never see an alert written under the report's institution. Rule: in the report's institution, the `tenant_admin` members and the Super Admins are notified with a link to the report; in **every other active institution** the Super Admins are notified with a copy titled "Blocker reported in <institution>", no link, and a line saying to switch to that institution to open it. A Super Admin is a user whose global role is `super_admin` or who has an active `super_admin` membership. The once-only mark is `blockerAlertedAt`, claimed with `updateMany where blockerAlertedAt is null`.
- **Export and erase:** "Download my data" (`exportMyData`) includes the person's own ideas (with decline reason, public notes and screenshot file ids), the ideas they voted for (id, title, date), and their own reports with the **public** status history only (no internal notes, assignee or release text). Erase rule, implemented in `lib/domain/feedbackErase.ts` (`anonymiseFeedback`): votes cast by the person are **deleted** and each idea's `voteCount` goes down to match; ideas and reports are **kept but made anonymous** (`authorId` / `reporterId` become `erased`; a report also loses `pageUrl`, `device`, `lastError` and its screenshot links; status-history `actorId` becomes `erased`), because other learners' votes and the bug record are not the leaver's to take back. Nothing is ever notified or paid to the id `erased`. These tables have no foreign key to the user, so nothing cascades: this function is the rule. **Not wired yet:** no code executes an account deletion today (`requestDeletion` only records the request), so the function is written and tested but must be called by the future deletion job. The user-merge code does not yet repoint these tables either (later item).
- **Learners see only their own issue reports** (`reporterId = ctx.userId` in the query itself, not filtered afterwards). Ideas are institution-wide by default.
- **Admin internal note** exists only in `IssueNote`. It is never selected by a learner route. A test asserts the learner response has no `internalNote`, `notes` or `assignee` key.
- **Plain text only:** no HTML, no Markdown, no automatic links. React escapes on render; the server also strips control characters and trims. Lengths are enforced by zod on every route.
- **Uploads:** reuse `POST /api/v1/files` (images only for this module, at most 5 MB each, at most 3 per idea or report). Attaching checks that the file was uploaded by the same person, in the same institution, is an image, is at most 5 MB, is accepted by `servable()` (so not pending, infected or unscanned in production), and is free to bind: untagged, or tagged with the same kind (the upload form sends `entityType` `idea` or `issue` and no `entityId`), never already bound to another parent. **Who may open a screenshot:** the uploader, and an admin once it is attached; not moderators and not the free-text tag alone.
- **Rate limits** (per account, through `route({ limit })`): submit an idea 10 per hour; submit a report 10 per hour; vote 60 per minute; similar-ideas lookup 30 per minute; status changes 120 per minute. A person may have at most 20 reports in Open at once.
- **Page path stored for a report:** the path only, with the query string and fragment removed, and never a path under `/invite/` or `/reset` (those carry tokens). Maximum 200 characters.
- **Device context:** browser family, version, operating system, screen size. Never the IP address and never the full user-agent string.
- **Last error:** a message of at most 500 characters, passed through `redact`, with no stack, no request body and no URL query (the query string and fragment of any address inside the message are removed, `stripUrlQueries`). It is sent only if the reporter leaves it ticked.
- **Customize:** one module `feedback` with sub-modules `feedback.ideas` and `feedback.issues` (section 9). Off means the menu entry, the pages, the admin screens, the floating button and every API route for it are closed.
- **i18n:** all fixed screen text uses `<Tr>` / `t()` (the i18n coverage test enforces it on learner pages). Learner-written text is shown as written.
- **Audit log:** every status change, assignment, severity change, merge and decline is written with `audit()` (before and after). Votes are not audited.

## 6. Data and API
### 6a. Prisma models (proposed, additive, migration `0032_ideas_issues`)
All ids are `cuid()`, all tables have `tenantId` with a relation to `Tenant`, and names are snake_case in `@@map`.

```
Idea            id, tenantId, authorId, title, body, area, status "new", declineReason?, publicNote?,
                shippedNote?, shippedAt?, mergedIntoId?, voteCount Int @default(0), cohortId?, hiddenAt?, createdAt, updatedAt
                @@index([tenantId, status, voteCount]) @@index([tenantId, createdAt]) @@index([tenantId, authorId]) @@index([mergedIntoId])
IdeaVote        id, ideaId, userId, createdAt              @@unique([ideaId, userId]) @@index([userId])
IdeaStatusEvent id, ideaId, actorId, fromStatus?, toStatus, note?, createdAt   @@index([ideaId, createdAt])
IssueReport     id, tenantId, reporterId, title, actual, expected?, severity "minor", status "open",
                pageUrl?, role?, device? (JSON), lastError?, assigneeId?, releaseRef?, fixedAt?, verifiedAt?,
                reopenCount Int @default(0), blockerAlertedAt?, confirmXpAt?, createdAt, updatedAt
                @@index([tenantId, status, severity]) @@index([tenantId, reporterId, createdAt]) @@index([tenantId, assigneeId])
IssueNote       id, issueId, authorId, body, createdAt     @@index([issueId, createdAt])     // internal only
IssueStatusEvent id, issueId, actorId, fromStatus?, toStatus, note? (public), createdAt   @@index([issueId, createdAt])
FeedbackFile    id, kind "idea"|"issue", parentId, fileId, createdAt   @@unique([kind, parentId, fileId]) @@index([parentId])
```
Notes on the models:
- **Why `Idea.cohortId`:** admins filter by cohort; it is copied from the author's membership at submit time. It does not limit who can see the idea.
- **`Idea.hiddenAt`** is set by an admin (section 5, "Hidden ideas"). **`IssueReport.confirmXpAt`** is the once-only mark for the "confirmed" XP (section 7).
- **`voteCount`** is kept in step with `IdeaVote` inside one transaction (vote, unvote, merge). It exists so "Top" is an indexed sort; a test recomputes it from the votes.
- **Merge:** the admin picks the survivor. In one transaction: copy each vote of the merged idea to the survivor (skip a voter who already voted, **and skip the survivor's own author**: nobody votes for their own idea), recompute the survivor's `voteCount`, set the merged idea's `mergedIntoId` and status to Declined with reason "Merged into another idea", write an event, and notify the merged idea's author with a link to the survivor. A merged idea opens as a redirect to the survivor. A merge into an idea that is itself merged follows the chain to the end; a merge that would create a loop is refused.
- **Statuses** are plain strings (the repo's habit): idea `new | under_review | planned | shipped | declined`; issue `open | acknowledged | in_progress | fixed | closed | cant_reproduce`. The allowed moves are one pure table in `feedbackCore.ts`.
- **No `Attachment` model.** `FeedbackFile` links existing `File` rows, so the upload, virus check, size limits and serving code are reused unchanged except for the read rule (section 6c, item 1).
- **Migration** is written like `0031_invitations`: `CREATE TABLE IF NOT EXISTS`, unique and plain indexes, foreign keys inside `DO $$ … EXCEPTION WHEN duplicate_object` blocks, and the three badge rows inserted with `ON CONFLICT (code) DO NOTHING`. No table is altered or dropped. **The deploy runs `prisma migrate deploy` during its build, so deploying is what applies it.**

### 6b. API routes (all under `/api/v1`, all `route()`-wrapped, all sign-in required, all call `requireModuleOn` first)
| Route | Who | What |
|---|---|---|
| `GET /ideas` | any signed-in member | list (`?sort=top\|new\|shipped&area=&q=&cursor=`), no voter list, no internal fields |
| `POST /ideas` | learner and staff | create; returns the idea and any XP awarded |
| `GET /ideas/similar?q=` | any | up to 5 similar ideas (section 8) |
| `GET /ideas/[id]` | any | one idea, its public replies and status history |
| `POST /ideas/[id]/vote` , `DELETE /ideas/[id]/vote` | any except the author | vote and unvote |
| `GET /admin/ideas` | `institute:manage` | inbox with filters, real names, cohort |
| `PATCH /admin/ideas/[id]` | `institute:manage` | status, public note, shipped note, decline reason |
| `POST /admin/ideas/[id]/merge` | `institute:manage` | `{ intoId }` |
| `GET /issues` | any | **own** reports only |
| `POST /issues` | any | create (context attached from the body, server-checked) |
| `GET /issues/[id]` | the reporter only | detail, history, public replies; 404 for anyone else |
| `POST /issues/[id]/verify` | the reporter only | `{ working: boolean }` on a Fixed report |
| `GET /admin/issues` | `institute:manage` | board with filters |
| `PATCH /admin/issues/[id]` | `institute:manage` | status, severity, assignee, release ref, public note |
| `POST /admin/issues/[id]/notes` | `institute:manage` | add an internal note |
| `GET /admin/issues/[id]` | `institute:manage` | full detail including internal notes |

### 6c. Changes to existing code (listed so nothing is a surprise)
1. `lib/domain/files.ts`: accept entity types `idea` and `issue`; `readFile` lets the uploader read them, and `institute:manage` read them once attached (`mayReadFeedbackFile`); moderators cannot; uploads with any other free-text entity type stay as they are.
2. `lib/domain/badges.ts`: three new condition types (`ideas_submitted`, `issues_confirmed`, `ideas_shipped`), counted from the new tables.
3. `lib/domain/customizeCore.ts`: the `feedback` module; an entry may now cover more than one path (learner and admin pages).
4. `lib/domain/customize.ts`: `requireModuleOn(ctx, key)`.
5. `app/(app)/layout.tsx` and `components/app/Shell.tsx`: menu entries and the floating button.
6. `scripts/ci/smoke.sh`: the new signed-out checks (AC-13).
7. `vitest.pure.config.ts`: each new pure test file is added to the explicit list.

## 7. XP, badges and the daily cap
- **Amounts (from the draft):** +10 an idea submitted; +25 once, when an idea first reaches Planned or Shipped; +10 a report confirmed. Sources (ledger `source`): `idea_submitted`, `idea_planned`, `issue_confirmed`.
- **Idempotency keys:** idea submitted `contrib:<tenantId>:<userId>:<yyyy-mm-dd>:<slot>` where the slot is the first free number from 1 to 3; planned `idea:planned:<ideaId>` (so a move Planned → Shipped never pays twice, and neither does a reopen); confirmed: no key of its own, it takes a daily slot and is made once-only by `IssueReport.confirmXpAt` (below). When all three slots for the day are taken, the item is saved but no XP is awarded, and the reporter is told once ("You have earned today's contribution XP; this one still counts"). Day is the institution's local day (`Asia/Kolkata`, as the rest of the app).
- **Confirmed reports also use a slot** from the same three per day. Planned or Shipped XP is for the author's earlier work and is **not** capped.
- **Rewards are paid after the item is saved, in a transaction of their own** (`settle` in `feedbackRewards.ts`). In Postgres a unique-key clash inside a transaction aborts the whole transaction, so paying inside the save would lose the learner's idea. Instead: the idea or report is saved first; then the reward runs alone. A clash on a daily slot key (two requests took the same slot at once) is caught as P2002 and the reward is **tried once more**, which sees the slot taken and **takes the next free slot** (or finds the award already made). Any other failure is logged and never loses the saved item.
- **Confirmed-report XP is once per report** through `confirmXpAt`: the call claims it with `updateMany where { id, tenantId, confirmXpAt: null }` and pays only if exactly one row changed. If the day's three slots are all taken, the claim is given back in the same transaction so a later confirmation can still pay. (The first build searched the ledger's metadata text; that is removed.)
- **Erased authors** (`erased`) are never notified or paid.
- **Self-dealing:** an admin cannot earn XP for their own idea reaching Planned or for their own report being confirmed; a vote never earns XP.
- **Badges:** Idea Spark (first idea), Bug Hunter (first confirmed report), Shaper (3 ideas Shipped). Checked with `evaluateBadges` inside the reward's own transaction, after the award.
- **Profile and leaderboard "contributions" count:** ideas submitted plus confirmed reports. First slice shows it on the learner's own profile only; the leaderboard column is **Later** because it changes the ranking pages and their privacy rules.

## 8. Item notes (first slice)
- **Item 6, report from any page (S):** a small client component in the shell. Collects `location.pathname`, role, browser, screen size, and the last `window.onerror` or unhandled-rejection message kept in memory (not stored, not sent until the learner presses Send). Hidden when `feedback.issues` is off.
- **Item 1, duplicate check (S):** `GET /ideas/similar?q=`. No AI cost: normalise to lowercase words without stop words, score the overlap (Jaccard) against the newest 200 non-merged ideas of the institution, return those at or above 0.4. Bounded query, so no new database extension.
- **Item 3, "You asked, we built" (S):** the Shipped tab, the `shippedNote`/`shippedAt` fields, and the dashboard card.
- **Item 10, fix verification (S):** `fixedAt`, `verifiedAt`, `reopenCount`, the Yes/No call, and the two notifications.
- **Item 13, privacy guard (S):** note text, server `redact`, redaction count in the response.

## 9. Customize keys
Add to `MODULES` in `lib/domain/customizeCore.ts`:

| Module | Sub-modules (key → paths) |
|---|---|
| Feedback (`feedback`) | `feedback.ideas` → `/ideas`, `/admin/ideas` · `feedback.issues` → `/issues`, `/admin/issues` |

- Learner menu: "Idea Lab" and "Report a Problem" under the Community group; admin menu: "Ideas inbox" and "Issues board" under People. The floating button belongs to `feedback.issues`.
- Off by default? **No: on by default**, like every other module (Customize rule). Vishal may want them off until launch; the plan offers a one-line migration setting or an admin switch-off before deploy (open question 5).
- `requireModuleOn(ctx, 'feedback.ideas')` returns 404 "not found" for every route of the module when off, so a closed module does not reveal itself.

## 10. Later / optional (each with size and dependencies)
| # | Suggestion | Size | Depends on | Note |
|---|---|---|---|---|
| 2 | Idea of the Month | S | Idea Lab | `Idea.pinnedMonth`; a badge (new `Badge` row) and a dashboard card. |
| 4 | Quick reactions in the lesson | M | Idea Lab, lesson page | 👍/👎 per lesson day (new `LessonReaction` table, one per learner per day) and a "Suggest an improvement" link with the lesson prefilled. Touches the learner lesson screen, which is the most used screen: needs its own spec. |
| 5 | Cohort challenge | M | Idea Lab, `Cohort`, XP | Monthly "Improve the Hub" challenge with a bonus XP prize; needs a challenge model, dates, a winner rule and a prize amount from Vishal. |
| 7 | Similar-issue prompt, "+1" | S | Report a Problem | Needs `IssueVote` and a rule for showing other people's reports. **Conflicts with the default that learners see only their own reports.** Safe version: show only a count and an anonymised title, with no author, no detail, and only for reports already Acknowledged. Needs Vishal's decision. |
| 8 | Status email / WhatsApp nudge | M | Notification, SMTP, consent | **Needs Vishal's OK on cost and consent before any work.** Email can reuse the existing SMTP code (`sendMail`) and `NotificationPreference`. WhatsApp needs a Business API account, approved message templates, per-message cost, and recorded opt-in consent (DPDP). Not built, not designed in detail. |
| 9 | SLA labels for admins | S | Issues board | Blocker 24 h, Major 3 days, Minor 7 days; overdue turns red. A pure function from `createdAt` and status; no new table. Holiday and working-hours rule needed. |
| 11 | Contribution streak | S | Idea Lab, Streak | Weekly streak reusing `Streak` logic; needs a definition of "useful" (a shipped or acknowledged item, not any post). |
| 12 | Weekly digest to admins | S | both modules, SMTP or in-app | New ideas, top voted, open Blockers, overdue items. In-app first; email is a cost and consent question like item 8. |
| — | Lighter triage permission (`feedback:triage`) | S | RBAC, Access modules | For mentors or support to triage without `institute:manage`. Touches `rbac.ts` and `accessModules.ts` tests. |
| — | Leaderboard "contributions" column | S | Ranks | See section 7. |
| — | Idea screenshots shown to all learners | S | privacy decision | Default is author and admins only (question 4). |

## 11. Acceptance criteria
First slice. Each criterion has a test (pure test, database test or browser test) in the plan.
- [ ] AC-1 *(written, not run: DB test `ideas-api`; browser `feedback-learner`)*: a learner submits an idea; it appears in the list and in the admin inbox with the real author name.
- [ ] AC-2 *(written, not run: DB test `ideas-api`)*: one vote per learner per idea; the author cannot vote on their own idea; vote and unvote keep `voteCount` equal to the number of `IdeaVote` rows, including after a merge.
- [ ] AC-3 *(written, not run: DB test `ideas-api`; pure rules in `feedback-core`)*: an admin changes an idea's status; the author gets an in-app notification with a link; a Declined move without a reason is refused; every move is in `IdeaStatusEvent` and the audit log.
- [ ] AC-4 *(written, not run: DB test `ideas-api`; pure rules in `feedback-core`)*: merging copies votes without double counting, hides the merged idea, redirects to the survivor, notifies its author, and refuses a loop.
- [ ] AC-5 *(written, not run: pure ranking in `feedback-core`; institution scope in DB test `ideas-api`)*: while a title is typed, up to 5 similar ideas appear from the learner's institution only; ideas of another institution never appear.
- [ ] AC-6 *(written, not run: browser `feedback-learner`, `feedback-customize`; dashboard card written, not seen in a browser)*: "You asked, we built" lists Shipped ideas with their note and date.
- [ ] AC-7 *(written, not run: pure cleaning in `feedback-core`; DB test `issues-api`; browser `feedback-learner`)*: a learner files a report from any page with path, role, browser, screen size and last error attached; the path has no query string and no `/invite/` or `/reset` path; the learner can untick the error.
- [ ] AC-8 *(written, not run: DB test `issues-api`)*: a learner sees only their own reports in `/issues` and in `GET /issues`; another learner opening a report by URL or id gets 404; an admin of another institution gets 404.
- [x] AC-9 (pure test `feedback-dto.test.ts` checks the allow-list builders that every learner route uses; the routes' live JSON was not captured): no learner API response contains an internal note, a note list, or an assignee. A test serialises every learner route's output and checks for those keys and for the note text.
- [ ] AC-10 *(written, not run: DB test `issues-api`; browser `feedback-admin`)*: after an admin sets Fixed, the reporter sees "Is it working now?"; Yes closes it; No reopens it to In progress and adds 1 to `reopenCount`; only the reporter can answer; a report that is not Fixed refuses the call.
- [ ] AC-11 *(written, not run: pure `feedback-text`; DB test `feedback-files`)*: text with an email, phone number, ID number or API key is stored with it replaced, and the response says how many were removed; the privacy note shows on every text box and screenshot picker.
- [ ] AC-12 *(written, not run: pure `feedback-rewards-core`; DB test `feedback-rewards`)*: XP: +10 for an idea, only for the first 3 contributions of a day (idea and confirmed reports together); +25 once when an idea first reaches Planned or Shipped; +10 when an admin confirms a report; replaying the same request awards nothing twice; an admin gets no XP for their own item. Idea Spark, Bug Hunter and Shaper are awarded once each.
- [ ] AC-13 *(written, not run: pure `customize`, `feedback-routes`; browser `feedback-customize`)*: with `feedback.ideas` or `feedback.issues` off, the menu entry, the pages, the admin screens, the floating button and every API route of that sub-module are closed (API routes answer 404; the pages redirect to the dashboard, as Customize does for every module), and turning it back on restores everything with no data lost.
- [ ] AC-14 *(written, not run: pure `feedback-routes` (route order); smoke script updated, not run against a deployment)*: signed-out requests get 401 from every new API route and a redirect to sign-in from every new page; the smoke test checks these.
- [ ] AC-15 *(written, not run: DB test `issues-api` (query not run))*: a Blocker report notifies the institution's admins and every Super Admin once, in the report's institution with a link; a Super Admin working in **another** active institution gets a copy there (named after the report's institution, no link) so they still see it; an admin of another institution gets nothing; a report set to Blocker later does the same once; a second call sends nothing.
- [ ] AC-16 *(written, not run: DB test `feedback-files`; rate limits set in the routes, no 429 test)*: rate limits return 429 when exceeded; an upload attached by someone other than its uploader, or from another institution, is refused.
- [x] AC-17 (pure tests `i18n-coverage`, `api-docs`): every new learner page and component passes the i18n coverage test (no plain English outside `<Tr>` / `t()`); the OpenAPI document is regenerated and its test passes.

## 12. Open questions
**For Vishal**
1. **Item 8 (status email or WhatsApp nudge):** is the cost and the consent approach acceptable? Until answered, only in-app notifications are built.
2. **When is a report "confirmed" for XP?** The draft says "confirmed issue report"; item 10 says the XP comes when the reporter confirms the fix works. This spec pays at **Acknowledged** (an admin says it is real), so a real bug is rewarded even if the fix takes weeks. Is that right, or should it be paid at verified-fixed?
3. **Triage permission:** only Institution Admin and Super Admin triage in the first slice. Should mentors or support be able to? (Needs a new permission.)
4. **Idea screenshots:** visible only to the author and admins (default here), or to everyone who sees the idea?
5. **Launch state:** on for everyone at deploy (the Customize default), or off until Vishal switches it on?
6. **Minors:** may learners under 18 post ideas and reports with a screenshot? The draft is silent. This spec lets them, shows them as "A learner" to others, and removes contact details from text. Confirm against `docs/CHILD_SAFETY_POLICY.md`.
7. **Item 7 (+1 on reports)** conflicts with "own reports only" (section 10).

**Unchecked (could not be confirmed from the repo without running code)**
- **Still open:** the query that finds the super admins to alert on a Blocker (`blockerRecipients` in `lib/domain/issues.ts`): written, covered by a DB test that has not run.
- Whether `servable()` in `files.ts` serves a screenshot when no virus scanner is configured in production (ClamAV is not set up). **Checked by reading `servable()`:** an image saved as `validated` (signature-checked PNG, JPG or WebP, no virus scan) is served in production; PDFs and videos are refused at upload without a scanner. Screenshots therefore show, but are not virus-scanned.
- **Still open:** real-database behaviour of every new query and of the migration: no test database was available (`TEST_DATABASE_URL` unset).
- How the Shell renders a notification whose template is new (`idea_status`, `issue_status`): the list returns `template` and the payload, but **Checked by reading `components/app/Shell.tsx`:** the bell renders the payload's `title`, `body`, `href` and `tone` for any template, and the tones used (`info`, `ok`, `warn`) are the ones other templates already use. Not seen in a browser.

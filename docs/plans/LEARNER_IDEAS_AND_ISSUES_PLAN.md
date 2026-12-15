# Build plan: Learner Ideas & Improvements, and Fixes / Issues

Spec: `docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md` (read it first; section and AC numbers below refer to it).
Branch: `enterprise-prod-readiness`. Paths are under `apps/web` unless they start with `packages/` or `scripts/` or `docs/`.

## How to work
- House process: for each step write the failing test first, then the code, then run the checks in "Every step ends with".
- **Never** run `prisma db push`, `migrate reset`, `migrate dev` or any seed against production. Never apply the migration by hand.
- ⛔ **Needs Vishal's OK** marks the only steps that touch production: applying the migration (it happens inside the deploy build) and the deploy. Do not start those without a fresh, explicit "deploy to prod".
- Database tests need a disposable Postgres in `TEST_DATABASE_URL` (never production). If it is not set, write the database tests anyway, run the pure tests, and say in the hand-off that the database tests did not run.
- Each new pure test file must be added to the explicit `include` list in `vitest.pure.config.ts`.
- After any change to screens or text: `npm run i18n:extract`. After any change to routes: `npm run openapi`.

**Every step ends with:** `npm run lint:ci`, `npx tsc --noEmit -p .`, `npx vitest run --config vitest.pure.config.ts` all green, and a short note in the spec's status line.

## Before step 1: answers needed (does not block steps 1 to 4)
Spec section 12, questions 2 (XP timing), 4 (idea screenshots) and 5 (on or off at launch) change code in steps 5 and 6. Build with the spec's stated defaults and keep each one a single named constant so a different answer is a one-line change. Question 1 (item 8) blocks nothing in the first slice.

---

## Step 1: Prisma models and migration
**1.1 Pure rules first** (`lib/domain/feedbackCore.ts`, test `test/feedback-core.test.ts`)
- Files: `lib/domain/feedbackCore.ts`, `test/feedback-core.test.ts`, `vitest.pure.config.ts`.
- Contents: status lists and the allowed-moves tables for ideas and issues; `canMoveIdea(from, to, {reason})` (Declined needs a reason); `canMoveIssue(from, to)`; `similarity(a, b)` (stop-word removal, Jaccard) and `similarIdeas(title, pool, {limit: 5, min: 0.4})`; `cleanPath(url)` (strips query, fragment, and refuses `/invite/` and `/reset` paths); `cleanDevice(input)`; `cleanText(s, max)` (strip control characters, trim, cap); `resolveMergeTarget(id, parentOf)` (follows the chain, refuses a loop); `slotKey(tenantId, userId, day)`; `dayKey(date)` in Asia/Kolkata; `authorLabel({name, leaderboardVisibility, ageBand}, viewerIsAdmin)`.
- Acceptance check: AC-3 (decline needs a reason), AC-4 (loop refused), AC-5 (ranking), AC-7 (path cleaning), AC-12 (slot key shape).
- Tests (all pure): every legal and illegal move; Jaccard ordering and threshold; `cleanPath('/invite/abc?x=1')` is refused, `cleanPath('/levels?foo#bar')` is `/levels`; a merge chain A→B→C resolves to C and C→A is refused; author label is "A learner" for private and minor, real name for admin.

**1.2 Schema and migration** (written, **not applied**)
- Files: `packages/db/prisma/schema.prisma` (models in spec 6a, plus `Tenant` and `User` back-relations where needed), `packages/db/prisma/migrations/0032_ideas_issues/migration.sql`.
- Write the SQL by hand in the style of `0031_invitations/migration.sql`: `CREATE TABLE IF NOT EXISTS`, `CREATE UNIQUE INDEX IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, foreign keys in `DO $$ BEGIN … EXCEPTION WHEN duplicate_object THEN NULL; END $$` blocks, and three `INSERT INTO badges … ON CONFLICT (code) DO NOTHING` rows (Idea Spark, Bug Hunter, Shaper, with the JSON `condition` from step 5).
- Acceptance check: `npx prisma validate` passes; `npx prisma generate` runs; the migration contains no `DROP`, no `ALTER … DROP`, no `UPDATE`, no `DELETE`; every table has `tenant_id` except the child tables, which join to a parent that has it.
- Tests: `test/feedback-migration.test.ts` (pure): read the SQL file and assert it is additive (no DROP, DELETE, UPDATE, TRUNCATE; every CREATE has IF NOT EXISTS; the three badge codes are inserted with ON CONFLICT). Add it to the pure config.
- **Review gate:** a second person (or the code-review skill) reads the SQL before step 7. Record "migration reviewed by <name>, <date>" in the spec status.
- ⛔ **Needs Vishal's OK: applying it.** It is applied only by `scripts/deploy-prod.sh` (`prisma migrate deploy` in the build). Do not run it by hand against any shared database.

---

## Step 2: Domain code and API routes
**2.1 Module switch for API routes**
- Files: `lib/domain/customizeCore.ts` (add the `feedback` module; let an entry cover several paths: replace `path: string` on a sub-module with `paths: string[]`, keep `path` working for old entries), `lib/domain/customize.ts` (add `requireModuleOn(ctx, key)` that throws `notFound()` when off), `test/customize.test.ts` (extend).
- Acceptance check: AC-13 (API side).
- Tests (pure): `pathKey('/ideas')`, `/admin/ideas`, `/issues`, `/admin/issues` all resolve to the right key; with `feedback.ideas` off, `pathHidden` is true for both ideas paths and false for issues paths; all existing customize tests still pass.

**2.2 Ideas domain** (`lib/domain/ideas.ts`)
- Functions: `listIdeas(ctx, q)`, `getIdea(ctx, id)`, `createIdea(ctx, input)`, `similarIdeasFor(ctx, q)`, `voteIdea(ctx, id)`, `unvoteIdea(ctx, id)`, `adminListIdeas`, `adminSetIdeaStatus(ctx, id, {status, reason, publicNote, shippedNote})`, `mergeIdeas(ctx, id, intoId)`.
- Every query has `tenantId: ctx.tenantId`. DTOs are built field by field (an allow-list). Vote and merge use one transaction each and keep `voteCount` equal to the vote rows.
- Acceptance check: AC-1 to AC-6.
- Tests: `test/ideas-api.test.ts` (database; skipped without `TEST_DATABASE_URL`, as the repo's other `*-api` tests): create then list; second vote by the same person is a no-op; author cannot vote; status move writes an event, an audit row and a notification; decline without a reason is refused; merge copies votes without double counting and survivor `voteCount` equals its rows; merge loop refused; an idea of another institution never appears in list, similar or get (404); a merged idea's detail points to the survivor.

**2.3 Issues domain** (`lib/domain/issues.ts`)
- Functions: `createIssue`, `myIssues`, `myIssue(ctx, id)` (`reporterId = ctx.userId` in the `where`), `verifyFix(ctx, id, working)`, `adminListIssues`, `adminGetIssue`, `adminUpdateIssue(ctx, id, {status, severity, assigneeId, releaseRef, publicNote})`, `addIssueNote`.
- `assigneeId` must be an active staff member of the same institution. A Blocker (on create or on change) notifies the institution's `tenant_admin` members and the active super admins once (`blockerAlertedAt`); write that query as a small named function and test it.
- Acceptance check: AC-7 to AC-11, AC-15.
- Tests: `test/issues-api.test.ts` (database): reporter lists only their own; a second learner and an admin of another institution get 404 for the same id; the learner DTO of `myIssue` and `myIssues` has no `internalNote`, `notes`, `assignee`, `assigneeId` keys and does not contain the text of an internal note added by an admin (serialise and search); verify Yes closes, No reopens and counts; verify on a non-Fixed report is refused; Blocker alert is sent once.
- Also a **pure** test `test/feedback-dto.test.ts`: the learner DTO builder functions (`toLearnerIssue`, `toLearnerIdea`) are pure; give them a row full of forbidden fields and assert none come through.

**2.4 Privacy guard** (`lib/domain/feedbackText.ts`, pure)
- `cleanSubmission(text, max)` = `cleanText` then `redact` from `lib/ai/coach.ts`; returns `{ text, removed }`. Used by every text field of both modules (title, body, steps, expected, actual, last error, notes, public replies).
- Acceptance check: AC-11. Tests (pure): email, phone, 12-digit ID and `sk-…` key are replaced and counted; clean text is unchanged; control characters are stripped; max length is enforced.

**2.5 Routes** (zod on every body; `route({ limit })` on every write; `requireModuleOn` first, then `requireCtx` / `requirePerm`)
- Files, one per row of spec 6b: `app/api/v1/ideas/route.ts`, `ideas/similar/route.ts`, `ideas/[id]/route.ts`, `ideas/[id]/vote/route.ts`, `issues/route.ts`, `issues/[id]/route.ts`, `issues/[id]/verify/route.ts`, `admin/ideas/route.ts`, `admin/ideas/[id]/route.ts`, `admin/ideas/[id]/merge/route.ts`, `admin/issues/route.ts`, `admin/issues/[id]/route.ts`, `admin/issues/[id]/notes/route.ts`.
- Limits: idea create 10/hour, issue create 10/hour, vote 60/min, similar 30/min, admin writes 120/min. At most 20 Open reports per person (check in `createIssue`).
- Order inside a route: sign-in first (a signed-out caller gets 401 before anything else, as `POST /api/v1/files` does), then module switch, then permission, then body.
- Acceptance check: AC-14 (401), AC-16 (429), AC-13 (404 when off).
- Tests: `test/feedback-routes.test.ts` (pure, with the `route()` helper's existing test style if there is one; otherwise database): a signed-out call returns 401 for all 13 routes; a learner calling an `/admin/…` route gets 403; with the module off, the learner routes return 404. Run `npm run openapi` and the API docs test must pass.

**2.6 Uploads**
- Files: `lib/domain/files.ts` (allowed entity types `idea`, `issue`; `readFile` lets `institute:manage` read them), `lib/domain/feedbackFiles.ts` (`attachFiles(tx, ctx, kind, parentId, fileIds)`: at most 3, images only, same uploader, same institution, `avStatus` not infected).
- Read `servable()` in `files.ts` first: confirm what it serves when no scanner is configured in production (spec section 12, unchecked).
- Acceptance check: AC-16 (upload by someone else or from another institution refused).
- Tests: `test/feedback-files.test.ts` (database): attach by the uploader works; attach by another user, another institution, an infected file, a PDF, or a fourth file is refused; the admin can read an issue screenshot; another learner cannot.

---

## Step 3: Learner screens
- Files: `app/(app)/ideas/page.tsx` (list, tabs Top / New / Shipped), `app/(app)/ideas/new/page.tsx`, `app/(app)/ideas/[id]/page.tsx`, `app/(app)/issues/page.tsx` (My reports), `app/(app)/issues/[id]/page.tsx`, components `components/feedback/IdeaForm.tsx` (with the duplicate check), `IdeaList.tsx`, `VoteButton.tsx`, `ReportForm.tsx`, `ReportButton.tsx` (the floating button), `FixCheck.tsx` ("Is it working now?"), `PrivacyNote.tsx`.
- `components/app/Shell.tsx`: render `ReportButton` (hidden when `feedback.issues` is off, passed as a prop from the layout, which already reads the off list). It keeps the last `window.onerror` / `unhandledrejection` message in memory only.
- `app/(app)/layout.tsx`: menu entries "Idea Lab" and "Report a Problem" in the Community group.
- Dashboard card "You asked, we built": reuse the existing card style; shown only when a Shipped idea exists this month.
- All fixed text in `<Tr>` / `t()`; reuse existing buttons, cards, badges and the toast/inline message style; no new design. Keep it compact (house rule: minimal UI changes, reuse existing elements).
- Acceptance check: AC-1, AC-5, AC-6, AC-7, AC-10, AC-11 on screen.
- Tests: `npm run i18n:extract` then the i18n coverage test passes; browser test `e2e/feedback-learner.spec.ts` (Playwright, as the other `e2e/*.spec.ts`): submit an idea and see it listed, vote once, see the similar-idea suggestion, file a report from `/levels` and see only that one in My reports, see the privacy note, untick the last error.
- Browser check by hand, with sample data, in light and dark theme, on a phone-width window.

## Step 4: Admin screens
- Files: `app/(app)/admin/ideas/page.tsx`, `app/(app)/admin/issues/page.tsx`, `app/(app)/admin/issues/[id]/page.tsx`, components `components/feedback/IdeasInbox.tsx`, `IssuesBoard.tsx`, `IssueDetailAdmin.tsx`, `MergeDialog.tsx`.
- Menu entries "Ideas inbox" and "Issues board" for `institute:manage` in `app/(app)/layout.tsx`; a card in `lib/server/settingsNav.ts` is optional.
- Acceptance check: AC-3, AC-4, AC-8 (admin side), AC-9, AC-15 on screen.
- Tests: `e2e/feedback-admin.spec.ts`: admin changes an idea to Shipped with a note and the learner sees it in the Shipped tab; admin merges two ideas; admin adds an internal note and the learner's report page does not show it.

## Step 5: XP, badges and notifications
- Files: `lib/domain/feedbackRewards.ts` (`rewardIdeaSubmitted`, `rewardIdeaPlanned`, `rewardIssueConfirmed`, all taking a `tx`), `lib/domain/badges.ts` (new condition types `ideas_submitted`, `issues_confirmed`, `ideas_shipped`), the three notification templates (`idea_status`, `issue_status`, `issue_fixed`), `test/feedback-rewards.test.ts`.
- Rules from spec section 7. Slots `contrib:<tenantId>:<userId>:<day>:<1..3>` shared by ideas and confirmed reports; a unique-constraint error is caught and treated as "already awarded". No XP for an admin's own item. Call `evaluateBadges` in the same transaction.
- Read how the Shell renders a notification with a new template before building (spec section 12, unchecked); add the rendering if the Shell only knows named templates.
- Acceptance check: AC-12.
- Tests: pure `test/feedback-rewards-core.test.ts` for the slot choice (first free of 3, fourth refused, day rollover at midnight Asia/Kolkata); database `test/feedback-rewards.test.ts`: two ideas in a day earn, the fourth contribution earns nothing and is still saved; replaying the same request awards nothing twice; Planned then Shipped pays +25 once; admin own item earns nothing; badges awarded once.

## Step 6: Customize toggles
- Files: `lib/domain/customizeCore.ts` (already extended in 2.1: finish the module's labels and info text), `app/(app)/layout.tsx` (menu filter already works), the dashboard card and the floating button check the off list.
- Acceptance check: AC-13 end to end.
- Tests: extend `test/customize.test.ts` (the "every menu entry has a key" test lists the four new paths); browser test `e2e/feedback-customize.spec.ts`: switch `feedback.issues` off in Settings → Customize and the button, `/issues` and `/api/v1/issues` all close; switch it back on and the existing reports are still there.

## Step 7: Tests, smoke test and docs
- `scripts/ci/smoke.sh`: add `/ideas /issues /admin/ideas /admin/issues` to the signed-out redirect check (307) and `/api/v1/ideas /api/v1/issues /api/v1/admin/ideas /api/v1/admin/issues` to the signed-out 401 check.
- `docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md`: tick the acceptance boxes that have a passing test; list in the status line what ran and what did not (database tests, browser tests).
- Run everything: lint, tsc, `npx vitest run --config vitest.pure.config.ts`, `npm run openapi`, `npm run i18n:extract`, and the database and browser tests if the environment allows.
- Acceptance check: all 17 acceptance criteria have a named test; the smoke script change is shown in the hand-off.

## Step 8: Reviewer pass, then deploy
**8.1 Reviewer pass (security).** Use the code-review skill at `high`, and check by hand: every query has `tenantId`; no learner route selects `IssueNote` or spreads a row; the file read rule; the rate limits; the `x-pathname`-based redirect does not leak a hidden module's existence through the API (404, not 403); no `dangerouslySetInnerHTML`; the page path has no token; the migration is additive; the three badge inserts are idempotent. Write findings and fixes in the spec status.

**8.2 ⛔ Needs Vishal's OK: deploy.**
- Preconditions: step 7 done; the migration reviewed (1.2); the open questions answered or their defaults accepted in writing; Vishal says "deploy to prod".
- Then, in order: commit with the standard attribution line; `git push`; run `bash scripts/deploy-prod.sh` **from the repository root** (not `apps/web`); watch the log until "Smoke test passed". The deploy's build applies migration `0032` (this is the "apply the Neon migration" step, covered by the same approval, but say so when asking).
- After the deploy: sign in, submit one idea and one report, check the admin screens and Customize, then tell Vishal what was and was not checked. Rollback: `npx vercel@66.2.0 rollback <previous deployment url>` (the deploy log prints it); the tables are additive, so a rollback of the code leaves the data harmless.

## Hand-off checklist (filled in by Builder, steps 1 to 7)
- [x] Migration SQL: `packages/db/prisma/migrations/0032_ideas_issues/migration.sql`. **Not applied.** No `db push`, `migrate dev` or `migrate reset` was run. Additive only (checked by `test/feedback-migration.test.ts`). Review record: "migration reviewed by ______, ____" is still empty.
- [x] Tests that ran: lint (clean), `tsc --noEmit` (clean), pure suite `npx vitest run --config vitest.pure.config.ts`: **74 files, 731 tests, all pass** (after the design-review fixes below: **736 tests**); `npm run openapi` (187 paths, 237 operations); `npm run i18n:extract` (1704 texts, 1712 after the fixes).
  Tests that did **not** run: database tests `ideas-api`, `issues-api`, `feedback-rewards`, `feedback-files`, `feedback-erase` (no `TEST_DATABASE_URL`; they write to a disposable database); browser tests `e2e/feedback-learner.spec.ts`, `feedback-admin.spec.ts`, `feedback-customize.spec.ts` (no browser or migrated database); `scripts/ci/smoke.sh` (needs a deployment; only its syntax was checked with `bash -n`).
- [x] Defaults used for spec section 12: Q1 in-app notifications only (item 8 not built); Q2 XP when a report first leaves Open for Acknowledged or In progress; Q3 triage needs `institute:manage`; Q4 screenshots visible to the author, and to admins once attached (moderators cannot open them); Q5 modules on at launch; Q6 minors may post, shown to others as "A learner"; Q7 not built.
- [x] The "unchecked" items in the spec: Shell notification rendering **checked by reading** the code; `servable()` **checked by reading** (validated images are served in production, not virus-scanned); the Blocker recipients query and all real-database behaviour are **still open** (DB tests written, not run). Spec section 3 first claimed "author and admins only" for screenshots while `readFile` also let moderators open any upload in the institution; that is now fixed in code and spec.
- [x] Deviations from the spec: list paging uses `page` (not a cursor); `similar` reads `?q=`; an extra route `GET /admin/ideas/[id]`; admin menu entries sit under People.
- [x] Things to know: only my hunks of `app/(app)/layout.tsx` were committed (another session's "Help" menu line is still uncommitted); the shared Prisma client was regenerated once because another session had overwritten it; `seed-v3.ts` gained three badge rows; `openapi.generated.json` was reordered by the generator; the user-merge code does not repoint the new tables (not in scope).
- [x] **Design-review fixes (Reviewer, relayed by MausBot), committed on the same branch, migration 0032 still not applied:**
  - M1 spec section 7 now describes what the code does (reward paid after the save, own transaction, one retry, next slot on a clash). M2 `IssueReport.confirmXpAt` claimed with `updateMany where null`; the metadata text search is gone. M3 blocker alerts: home institution (admins and Super Admins, with link) plus a link-less copy in every other active institution for Super Admins (global role or active `super_admin` membership); AC-15 rewritten, DB test added. M4 tenant check on both ends of a merge, vote and unvote: already in the code, spec rule stated, cross-institution DB tests added. M5 survivor's author skipped when copying votes: already in the code, now asserted. M6 export of ideas, votes and reports, and the erase rule in `lib/domain/feedbackErase.ts` (**not wired: no code runs account deletion yet**). M7 `Idea.hiddenAt` with admin hide and show, kept out of every learner query; decline reasons shown to author and staff only.
  - L1 query strings and fragments stripped from the last-error text. L2 5 MB checked when attaching. L3 only `servable()` files attach. L4 file-read rule tightened (uploader, or admin once attached) and the spec corrected. L6 AC-13 reworded. L8 declined ideas left out of the similar check.
  - Found while doing L3: `attachFiles` refused files uploaded the real way (the upload form tags `entityType` `idea` or `issue` with no `entityId`) as "already used". Fixed, with a DB regression test. The old DB fixture never tagged files that way, so no test had caught it.
  - Not done: L5 and L7 (not in the list sent to Builder). The user-merge code still does not repoint the new tables.
- [ ] Step 8 (reviewer pass, deploy, applying migration 0032 on Neon): **not started, needs Vishal's explicit "deploy to prod".**

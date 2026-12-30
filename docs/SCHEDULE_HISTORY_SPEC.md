# Class schedule: past weeks and month view — Specification

| | |
|---|---|
| Version | 1.0, 2026-12-29 |
| Trigger | Learner feedback: "When we show the weekly schedule, learners want to go to previous weeks for real review. Design it to see monthly and weekly, and navigate to previous weeks as well." |
| Decisions | (1) Materials show in every week, past and coming, and can be opened there. (2) No recordings are available, so regular classes carry no recording link: the materials are the review. |
| Builds on | `docs/COHORT_WEEK_SPEC.md`, `docs/THIS_WEEK_SPEC.md`, `docs/DAY_MATERIALS_SPEC.md` |
| Design | https://claude.ai/artifact/Xs4HL7oi5wmdGP8FP6iZgC (clickable, private to the owner until shared) |
| Code | Change: `apps/web/lib/domain/cohortCalendar.ts`, `apps/web/lib/domain/weekPlanCore.ts`, `apps/web/lib/domain/weekPlan.ts`, `apps/web/lib/domain/cohortWeek.ts`, `apps/web/lib/domain/dayMaterials.ts`, `apps/web/components/learn/CohortWeek.tsx`, `apps/web/components/learn/ThisWeek.tsx`, `apps/web/app/(app)/dashboard/page.tsx`, `apps/web/app/styles/features.css`. Add: `apps/web/lib/domain/scheduleCore.ts`, `apps/web/components/learn/ScheduleCard.tsx`, `apps/web/app/api/v1/schedule/route.ts` |
| Tests | `apps/web/test/schedule-history.test.ts` (pure), `apps/web/test/schedule-history-db.test.ts` (Postgres) |

---

## 1. Problem
"This week" on Mission Control is always built from the current time. On Monday, last week's classes, materials and attendance leave the card, and so do its missed days: the "Catch up first" step only looks inside the current week. Learners cannot go back to review, or see how a month went. Staff can already move between weeks on the cohort week board.

## 2. Solution
The same card gains a Week / Month switch, previous and next arrows, and "Back to today". A catch-up strip lists missed days from every earlier week.

| View | Shows | Use |
|---|---|---|
| Week | Seven days with course day, blocks, attendance and materials | Review one week in full |
| Month | A calendar with each date's course day and state; the picked date's details beside it (below it on a phone) | Find a day, see the pattern |

## 3. Behaviour
1. The card opens on the current week, as now.
2. Arrows move one week in Week view and one month in Month view. Previous stops at the week or month of the calendar's start date; next stops at the last course day.
3. "Back to today" shows whenever today is not in view.
4. Changing view keeps the date: a week opens its month, and "See this whole week" opens the picked date's week.
5. A past week is shown at full strength, not dimmed, with its done count, attendance and material links.
6. The catch-up strip counts all missed class days before today, oldest first, shows up to three and links to the rest. It is hidden at zero.
7. A class date before the learner enrolled reads "Before you joined". It is never missed and not counted in totals.
8. Coming weeks show the course day title, class times and materials, the same as past weeks.
8a. A learner whose cohort has a class calendar can open any material of their own course, even when that day's level is still locked. Only materials: day pages, activities, proofs and XP keep their locks. Without a calendar the old rule stays (the level must be open). Another course's or institution's materials stay closed.
9. Check-in rules do not change. A past class cannot be checked in late (COHORT_WEEK AC-7).
10. The view and date are kept in the address (`?view=month&date=2026-12-14`), so Back from a day page returns to the same place. An invalid or out-of-range date opens the current week.
11. While a new range loads the old one stays with its controls disabled. On failure it stays, with a message and "Try again".
12. A learner sees only their own record. The server takes the learner and cohort from the session, never from the request.
13. A cohort with no class calendar gets the same navigation. Past dates show its sessions (with a recording only if staff added one), hackathon dates and the days the learner finished, by completion date. Nothing is called missed, as no date was set.

## 4. Data and API
- No migration. `DayProgress`, `SessionAttendance`, `DayMaterial` and `MaterialProgress` already keep history.
- `cohortWeek()` and `weekPlan()` take a separate `anchor` date. `now` still decides today, past, Join and check-in.
- `GET /api/v1/schedule?view=week|month&date=YYYY-MM-DD` (proposed), permission `learn:self`. Both views return the same full day records, so a date reads the same in either and picking a date needs no second request.
- Tenant data relies on tenant-scoped Prisma queries, as `cohortWeek.ts` does today; RLS is not applied.

**Known limit:** dates are worked out from the calendar as it is now. If staff change the start date, class days or holidays later, past dates can show a different course day than was taught. The editor should warn about this when a change touches past dates.

## 5. UI
- Computer: seven columns for a week; month calendar with a details panel.
- Phone: days stacked in one column instead of today's sideways scroll; month cells show the date and a symbol, with details below.
- State is never shown by colour alone: ✓ done, ! catch up, ● today, H holiday. Controls are at least 44px and work by keyboard. The new range is announced to screen readers.
- New text goes through `t()`, then `npm run i18n:extract`. Dark theme uses the existing tokens.

## 6. Acceptance criteria
- [x] AC-1: Given a calendar that started 5 weeks ago, when the learner presses Previous, then last week's days, attendance and materials show, and today's date is not marked.
- [x] AC-2: Given the first course week, Previous is disabled; given the last, Next is disabled.
- [x] AC-3: Given any other week or month, "Back to today" returns to the range that contains today.
- [x] AC-4: Month view shows every date of the month, Monday first in IST, with the same state as Week view for that date.
- [x] AC-5: Given missed days in three earlier weeks, the strip counts all three, oldest first, and each opens its date.
- [x] AC-6: Given a learner who enrolled in week 3, dates in weeks 1 and 2 read "Before you joined" and are not in any count.
- [x] AC-7: Past and coming weeks list their materials. With a class calendar a learner opens a material of a still-locked level of their course; a learner of another course or without a calendar is refused.
- [x] AC-8: A past week offers no Join and no late check-in.
- [x] AC-9: Opening a day and pressing Back returns to the same view and date; a bad date opens the current week.
- [x] AC-10: The route refuses a signed-out user and ignores any learner or cohort id sent to it.
- [x] AC-11: Without a class calendar, a past week shows sessions, hackathon dates and finished days with their materials, and nothing is marked missed.
- [x] AC-12: At 390px wide the page does not scroll sideways in either view.

## 7. Out of scope
Recordings for the regular Session and Lab blocks (the calendar has no recording field), calendar export, reminders, and changes to the staff week board.

## 8. Open questions
None.

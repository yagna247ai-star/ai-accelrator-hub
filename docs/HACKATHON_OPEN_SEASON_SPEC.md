# Open hackathons: a season for everyone in the institution

Status: built · Owner decision 2026-12-19 · Tests: `test/hackathon-open-season-core.test.ts` (pure), `test/hackathon-open-season.test.ts` (DB)

## 1. Problem

A hackathon season is shown only to learners enrolled in the hackathon's cohort, and it cannot be published until that cohort has a course, because each weekly task is submitted on a course activity. The owner wants a hackathon that is not tied to any course: everyone in the institution is welcomed and can take part, whether they are on a course or not.

## 2. Solution

1. **Audience setting.** A season has `audience`: `cohort` (today's behaviour, the default) or `everyone`. It lives in the season's `configJson`, so no migration. The Season builder has a tick box: **Open to everyone in this institution (no course needed)**.
2. **Who sees it.** A published `everyone` season is shown to every signed-in member of the institution. A draft stays staff-only. Nothing crosses institutions.
3. **No course needed.** Publishing an `everyone` season skips the course check: its weekly tasks do not use a course activity. The hackathon still has a cohort in the staff flow (it is where staff organise it); the cohort does not limit who can see it.
4. **Weekly task without a course.** In an `everyone` season a Level's weekly task is **done** when every other activity of that Level is complete (their proofs are AI- or rule-checked as before). The task links to the Level page, not to a course page. Points and ranks come from the season activities as before.
5. **Saying hello.** On the first publish of an `everyone` season, every active member of the institution gets one in-app notification: *"Hello! You're invited to take part in ‹hackathon›"* with *"Everyone is welcome: no course needed. Start with Week 0."* and a link to the hackathon. On the hackathon page, a learner of an `everyone` season sees a short greeting with their first name and the same invitation.
6. **Other runs list** ("batches") also lists `everyone` seasons for learners.

## 3. Rules

- Staff permissions are unchanged (`cohort:manage` to edit and publish).
- A republish does not notify again (publishing an already published season returns early).
- Cohort seasons behave exactly as before: course check, cohort-only visibility, course-activity weekly tasks, no hello notification.
- Out of scope: cohort calendar events (`cohortSeasonEvents`) and the cohort week plan stay cohort-only; email/WhatsApp invitations; leaving a cohort on the hackathon optional in the builder UI.

## 4. Acceptance criteria

- [x] AC-1: Given a season config, when it is parsed, then `audience` defaults to `cohort`, `everyone` is kept, and any other value is refused.
- [x] AC-2: Given a published `everyone` season, when any member of the same institution views it, then it is visible; a draft `everyone` season is staff-only; another institution never sees it; a `cohort` season keeps the cohort rule.
- [x] AC-3: Given an `everyone` season whose cohort has no course, when staff publish it, then it publishes; a `cohort` season in the same state is still refused with the course message.
- [x] AC-4: Given the first publish of an `everyone` season, then each active member of the institution gets one in-app "hello" notification linking to the hackathon; publishing again sends none; publishing a `cohort` season sends none.
- [x] AC-5: Given an `everyone` season, when a learner outside the cohort opens it, then they see the Levels; each weekly task is `to_do` until every other activity of its Level is complete, then `done`, and links to the Level page.
- [x] AC-6: Given an `everyone` season, when a learner opens the hackathon page, then they are greeted by first name and told everyone is welcome.

## 5. Decisions

- O1 (owner, 2026-12-19): a hackathon is not related to any course; everyone in the institution is invited to participate, on a course or not.
- O2: no automatic course enrolment (it would pause a learner's current course); the weekly task completes from the Level's own activities instead.
- RLS: not applied; the Prisma path with tenant filters is relied on, as elsewhere in the season module.

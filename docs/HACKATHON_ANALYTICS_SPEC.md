# Hackathon analytics — Specification

| | |
|---|---|
| Version | 1.0, 2026-12-22 |
| Trigger | Owner, 2026-12-22: "add analytics module also for hackathon build it" |
| Decisions | Built with defaults (no open decision blocked it): staff only; names shown to staff, as in People; days counted in India time (IST); a CSV download of the people table. |
| Builds on | `docs/HACKATHON_GUEST_SPEC.md` (members and guests), `docs/HACKATHON_SEASON_TEMPLATE_SPEC.md` (path, levels, activities), `docs/HACKATHON_SEASON_PROJECT_SPEC.md` (step proofs), `docs/HACKATHON_OPEN_SEASON_SPEC.md` (audience), the institution Analytics page `app/(app)/admin/page.tsx` |
| Code | `lib/domain/hackathonAnalyticsCore.ts` (new, pure), `lib/domain/hackathonAnalytics.ts` (new, loads data), `app/(app)/admin/hackathons/[id]/analytics/page.tsx` (new), `app/api/v1/hackathons/[id]/analytics/route.ts` (new), `app/(app)/admin/hackathons/page.tsx` (link) |
| Tests | `apps/web/test/hackathon-analytics-core.test.ts` (pure) |

---

## 1. Problem

Staff run hackathon seasons but cannot see how one is going: who started, where people drop off, which activities are too hard, whether the outside guests take part, and who has stopped. The institution Analytics page covers courses only.

## 2. Solution

A staff page per hackathon, **Analytics**, opened from the Hackathon builder. It reads the records the season already keeps (activity progress, step proofs, teams, entries, peer reviews, guests). It adds no table and no migration.

| Block | Shows |
|---|---|
| Headline | Taking part, started, active in the last 7 days, stuck, activities done, points given, proofs, first-try pass rate, teams, entries submitted |
| Members and guests | The same numbers split into institution members and hackathon guests |
| Level funnel | For each Level: started, finished, and a bar |
| Activities | For each activity: started, done, done %, proofs, pass rate, average tries; the 3 hardest are flagged |
| Daily | The last 14 days (IST): proofs, activities done, people active |
| People | Each person: member or guest, activities done, points, last active, status; CSV download |

## 3. Behaviour

1. **Who may see it.** Staff with `cohort:manage` or `analytics:read`. Guests and learners get 403. Another institution's hackathon is "not found".
2. **Who is counted** (the "taking part" list): active members whose role is learner or team lead and who can see the season (rule of `docs/HACKATHON_OPEN_SEASON_SPEC.md`: everyone in the institution for an `everyone` season, else the season's cohort), plus the hackathon's guests. Staff who preview the season are never counted.
3. **Started**: has at least one activity progress row or proof in this season. **Active (7 days)**: a progress change or a proof in the last 7 days. **Stuck**: started, not finished, nothing in the last 7 days. **Finished**: every activity of every Level done.
4. **Level funnel.** A Level is started by a person with any progress or proof on one of its activities, and finished when all its activities are done.
5. **Activities.** Pass rate = passed proofs ÷ all proofs. Average tries = proofs ÷ distinct (person, step) pairs. First-try pass rate = (person, step) pairs whose first proof passed ÷ all pairs. "Hardest" = the 3 lowest pass rates among activities with at least 5 proofs.
6. **Daily.** 14 days ending today, by IST calendar day; days with nothing show 0.
7. **People.** Sorted by points, then activities done, then name. Last active is the latest progress change or proof. Status: not started, active, stuck, finished.
8. **Empty states.** No season: "This hackathon has no season yet." Season with no path: "The season has no path yet." Nobody taking part: the headline shows zeros and the people table says "Nobody is taking part yet."
9. **No season data is changed** by this page. Rates with a zero denominator show "—", never a division error.
10. **CSV.** `GET /api/v1/hackathons/[id]/analytics?format=csv` downloads the people table (name, type, activities done, points, last active, status). Cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so a spreadsheet does not run them.

## 4. Data and API

- No migration. Reads: `hackathon_seasons`, `season_activity_progress`, `season_step_proofs`, `hackathon_guests`, `memberships`, `teams`, `hackathon_entries`, `peer_reviews`.
- `GET /api/v1/hackathons/[id]/analytics`: JSON of §2; `?format=csv`: the people table.
- RLS is not applied; every query filters by the caller's `tenantId`.

## 5. UI

`/admin/hackathons/[id]/analytics`, linked as **Analytics →** in the Hackathon builder list. Uses the same `kpis`, `card kpi`, `table` and `bar` styles as the institution Analytics page.

## 6. Acceptance criteria

- [x] AC-1: Given people with and without progress, when the headline is built, then taking part, started, active, stuck and finished follow rule 3, and staff previews are not counted.
- [x] AC-2: Given members and guests, when the split is built, then each person is counted once, in the right group.
- [x] AC-3: Given progress on several Levels, when the funnel is built, then started and finished per Level follow rule 4.
- [x] AC-4: Given proofs, when the activity table is built, then pass rate, average tries and first-try pass rate follow rule 5, and the hardest 3 ignore activities with fewer than 5 proofs.
- [x] AC-5: Given events across days, when the daily series is built, then it has 14 IST days ending today, zero-filled, with an event at 20:00 UTC counted on the next IST day.
- [x] AC-6: Given the people list, when it is sorted, then the order and status follow rule 7.
- [x] AC-7: Given zero denominators, when rates are computed, then they are null (shown as "—").
- [x] AC-8: Given names starting with `=`, `+`, `-` or `@`, or holding commas and quotes, when the CSV is built, then each is made safe and quoted correctly.
- [x] AC-9: Given a viewer, when access is checked, then only `cohort:manage` or `analytics:read` holders may open it.

## 7. Out of scope

- A leaderboard for participants (proposed separately, awaiting the owner).
- Comparing two hackathons, and exports other than the people CSV.
- Course (journey) analytics, which stay on the institution Analytics page.

## 8. Open questions

- None blocking. Suggested later: send a nudge to stuck people from this page.

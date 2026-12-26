# Individual Hackathon Projects — Specification

| | |
|---|---|
| Version | 1.0, 2026-12-26 |
| Trigger | Owner, 2026-12-26: "team with hackathon doesn't work, remove the team approach and make it individual projects" |
| Replaces | Team formation in `docs/BRDs/BRD-08`, decision 3 (team size) and the team rules of `docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md`, rule 7 of `docs/HACKATHON_GUEST_SPEC.md` |
| Code | `lib/domain/hackathon.ts`, `lib/domain/hackathonEntryCore.ts` (new, pure), `components/hackathon/HackathonPanels.tsx`, `app/(app)/hackathons/[slug]/page.tsx`, migration `0043_hackathon_individual` |
| Tests | `test/hackathon-entry-core.test.ts` (pure), `test/platform.test.ts`, `test/child-safety.test.ts`, `test/hackathon-ranks.test.ts` (database) |

## 1. Problem
A person could take part only through a team, and there was no way on screen to join one. Creating a team also failed in an institution without a cohort. No screen opened submissions or picked winners, so a hackathon could not be finished at all.

## 2. Rules
1. **One project per person per hackathon.** No team and no cohort is needed. Submitting again while submissions are open updates the same project.
2. **Who may submit:** learners, team leads and the hackathon's guests. A hackathon with a cohort takes that cohort (by membership or enrolment), or everyone in the institution when its published season is open to everyone.
3. **Under 18:** submitting needs guardian consent. Withdrawing consent takes the person's projects out of hackathons that are not closed; the work is kept.
4. **Peer review:** each project gets up to two reviewers who did not make it. Scores: problem, build, reflection. They never decide winners. Once the hackathon is closed, the project's owner reads the finished reviews, without the reviewers' names.
5. **Board:** project title and the person's name. Private and under-18 people show as "Anonymous learner"; a guest sees nobody else's name; staff see real names. Repository and demo links stay hidden until the hackathon closes, except to the owner and judges.
6. **Staff controls on the hackathon page:** organisers (`cohort:manage`) open the hackathon, open submissions and start the review. Judges (`review:decide`) pick first place and optionally second and third, which closes it. Each step asks once more, because statuses only move forward.
7. **Points:** 10 for every submitted project and 25 more for first place, once per person.
8. **Old teams:** nothing is deleted. A submitted team entry stays on the board under its team name and counts for its members, except a member with a project of their own. A team that never submitted is not shown. The two team endpoints stay and answer 410.

## 3. Data
Migration 0043, no deletions: `hackathon_entries.userId` (optional, unique with the hackathon) and `teamId` becomes optional.

## 4. Acceptance criteria
- [x] AC-1: a learner with no team and no cohort submits a project; no team row is created.
- [x] AC-2: submitting again updates the same project.
- [x] AC-3: the cohort rule follows rule 2.
- [x] AC-4: reviewers are never the owner; a second run adds none.
- [x] AC-5: names and links follow rule 5.
- [x] AC-6: a judge can publish a first place alone; a missing first place, a gap or a repeat is refused.
- [x] AC-7: points follow rule 7, old teams included.
- [x] AC-8: no screen or setting offers teams.
- [x] AC-9: migration 0043 removes nothing and can run twice.
- [x] AC-11: a learner sees the finished reviews of their own project only after it closes, with no reviewer named.
- [x] AC-10: in the browser, staff take a hackathon from draft to published results, and a learner submits and updates a project.

## 5. Out of scope
The unfinished challenge builder. The starter course content (`seed*.ts`) no longer mentions teams, but text already saved in a live database is not changed.

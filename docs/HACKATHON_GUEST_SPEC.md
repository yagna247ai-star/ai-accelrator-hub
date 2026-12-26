# Hackathon guests: outsiders see only the hackathon — Specification

| | |
|---|---|
| Version | 1.0, 2026-12-22 |
| Trigger | Owner, 2026-12-22: "when there is new person outside the organisation joins hackathon only need to view hackathon related modules only" |
| Decisions | Owner, 2026-12-22: (1) outsiders join **both** ways: a public join link per hackathon, and an email invitation from staff. (2) A guest sees **the hackathon pages plus Ranks**, with the basics (Help, Settings for profile and password, notifications). |
| Builds on | `docs/HACKATHON_OPEN_SEASON_SPEC.md`, `docs/HACKATHON_SEASON_PROJECT_SPEC.md`, `docs/ACCESS_MODULES_AND_NAV_SPEC.md`, `docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md` §4 (invitations), `docs/RANKS_UNIFIED_SPEC.md`, `docs/CHILD_SAFETY_POLICY.md` |
| Code | `lib/server/rbac.ts`, `lib/server/context.ts`, `lib/domain/hackathonGuestCore.ts` (new), `lib/domain/hackathonGuest.ts` (new), `lib/domain/hackathonSeasonCore.ts`, `lib/domain/hackathonSeason.ts`, `lib/domain/seasonPath.ts`, `lib/domain/hackathon.ts`, `lib/domain/invitations.ts`, `lib/domain/account.ts`, `lib/domain/ranks.ts`, `lib/domain/ranksCore.ts`, `app/(app)/layout.tsx`, `app/(auth)/join/hackathon/[code]/page.tsx` (new), `app/(auth)/register/page.tsx`, `app/api/v1/hackathons/join/route.ts` (new), `app/api/v1/hackathons/[id]/guests/route.ts` (new), `app/(app)/admin/hackathons/page.tsx`, `components/admin/HackathonGuests.tsx` (new), `packages/db/prisma/schema.prisma`, `packages/db/prisma/migrations/0042_hackathon_guests/migration.sql`, `packages/db/prisma/seed.ts` |
| Tests | `apps/web/test/hackathon-guest-core.test.ts` (pure) |

---

## 1. Problem

Today the only way into the Hub is as a member of an institution (learner, admin and so on). A learner sees every module: Journey, Feed, Career, Agent Lab, the Library and more. The owner wants to run hackathons that people from outside the institution can join. Those people must see the hackathon and nothing else of the institution: not its courses, its feed or its members' work.

## 2. Solution

A new role, **Hackathon Guest** (`hackathon_guest`). A guest is a member of the institution only for the hackathons they joined.

| Step | What happens |
|---|---|
| Staff open the door | In the Hackathon builder, staff turn on a **guest join link** for a hackathon, or **invite a guest by email**. |
| The outsider joins | They open the link (or the invitation), create an account or sign in, and press **Join**. They become a Hackathon Guest of that institution, for that hackathon. |
| What they see | Menu: Hackathons, Ranks, Help, Settings. The Hackathons page lists only the hackathons they joined. Every other page sends them to Hackathons; every other API answers 403. |
| Later | If the institution later invites them as a learner, accepting turns the guest into a learner. Joining a second hackathon by its link adds it to their list. |

## 3. Behaviour

1. **Role.** `hackathon_guest`, label "Hackathon Guest". Permissions: `learn:self` and `ai:use`, so the existing hackathon actions (teams, proofs, submit) work. It is not in the list of roles an admin can hand out in People.
2. **One gate.** `requireCtx()` refuses (403) a guest on any page or API whose path is not on the guest list (rule 3). The app layout sends a guest on any other page to `/hackathons`. Staff checks (`requirePerm`) stay as they are.
3. **Guest path list.** Pages: `/hackathons` and below, `/ranks`, `/help` and below, `/settings`, `/settings/profile`, `/settings/password`. APIs: `/api/v1/hackathons` and below (staff routes still need their permission), `/api/v1/notifications` and below, `/api/v1/me`, `/api/v1/me/password`, `/api/v1/me/avatar`, `/api/v1/me/tenant`, `/api/v1/me/tenants`, `/api/v1/profile` and below, `/api/v1/help` and below, `/api/v1/files` and below. A prefix matches only at a `/` boundary (`/hackathonsx` does not match `/hackathons`).
4. **Menu.** A guest's menu is exactly: Hackathons, Ranks, Help, Settings. No XP, streak, crown or course badge in the top bar.
5. **Which hackathons.** A guest sees only hackathons in their guest list. The list, the hackathon page, the season, the path, its activities, teams and submit all treat any other hackathon as not found.
6. **Season visibility.** For a guest, a season is visible when it is published and its hackathon is in their guest list, whatever its audience (`cohort` or `everyone`). Drafts stay hidden. Rules for everyone else do not change.
7. **Cohort scope.** A hackathon tied to a cohort lets its guests submit a project (docs/HACKATHON_INDIVIDUAL_SPEC.md) even though they are not in the cohort.
8. **Join link.** Staff with `cohort:manage` turn the link on (a random 24-character code), make a new one (the old link stops working), or turn it off. People who already joined stay. The link is `/join/hackathon/<code>`.
9. **Join page.** Open to anyone. It shows the hackathon title and the institution's name, and nothing else. Unknown or turned-off codes show "This join link does not work. Ask the organiser for a new one." Signed out: **Create an account** (to `/register?hackathon=<code>`) and **Sign in** (back to this page). Signed in: **Join this hackathon**.
10. **Joining when signed in** (`POST /api/v1/hackathons/join`):
    - no membership in that institution → a guest membership is created (no cohort, no course), with the guest row for this hackathon;
    - already a guest there → the hackathon is added to their list (joining twice does nothing more);
    - already a full member there (learner, staff) → nothing changes; they are sent to the hackathon, which they can already see if it is open to them;
    - suspended there → refused: "Your account in this institution is suspended."
    The institution switcher is set to that institution. Every change writes an audit row `hackathon.guest_joined`.
11. **Sign-up with a link.** The registration form carries the code. The same age rules apply (under 13 refused, under 18 needs a guardian email; under-18 guests have the same child-safety defaults as learners). The account becomes a guest of the hackathon's institution, with no course and no journey enrolment.
12. **Email invitation.** Staff with `cohort:manage` invite a guest by email from the Hackathon builder. The invitation has role `hackathon_guest` and the hackathon. Accepting it (signed in, or at sign-up) works as rule 10 or 11 and marks the invitation used. Email sending and its fallback (copy the link) are as for other invitations.
13. **Guest becomes learner.** Accepting a learner invitation while a guest of the same institution changes the role to learner and enrols them in the course, as for a new learner. Their guest rows stay, which does no harm.
14. **Ranks for guests.** A guest can open Ranks. To protect the institution's learners, every other person on the board and in Area crowns shows as "Anonymous learner" with no photo for a guest viewer.
15. **Staff view.** In the Hackathon builder each hackathon shows its guest count, the link controls and the invite form. In People a guest shows with the role "Hackathon Guest".

## 4. Data and API

Migration `0042_hackathon_guests` (additive, safe to run twice):

- `roles`: insert `hackathon_guest` / "Hackathon Guest" if missing (also added to `seed.ts`).
- New table `hackathon_guests`: `id`, `tenantId`, `hackathonId`, `userId`, `via` (`link` | `invite`), `createdAt`. Unique (`hackathonId`, `userId`); index (`tenantId`, `userId`).
- `hackathons.guestJoinCode TEXT NULL UNIQUE`.
- `invitations.hackathonId TEXT NULL`.

Routes:

- `POST /api/v1/hackathons/join` `{ code }`: signed in; rule 10. Rate limited.
- `GET /api/v1/hackathons/[id]/guests`: `cohort:manage`; link state, guest count, pending guest invitations.
- `POST /api/v1/hackathons/[id]/guests` `{ action: 'link_on' | 'link_new' | 'link_off' }` or `{ action: 'invite', email, name? }`: `cohort:manage`; audited (`hackathon.guest_link_changed`, `invitation.created`).
- `POST /api/v1/register` takes an optional `hackathonCode`.

RLS: not applied (`packages/db/pg/rls.sql` is reviewed, not applied). Tenant scope comes from the Prisma queries, which always filter by `tenantId`.

## 5. UI

- **Join page** `/join/hackathon/[code]`: title, institution, the buttons of rule 9, or the "does not work" message.
- **Register page**: with `?hackathon=<code>`, a line "You are joining <hackathon> at <institution>". The course picker and institution code are hidden.
- **Hackathon builder**: a **Guests** block on each hackathon: the link (copy button), New link, Turn off; an email box with Invite guest; the guest count.
- **Guest menu**: Hackathons, Ranks, Help, Settings.

## 6. Acceptance criteria

- [x] AC-1: Given the role list, when the guest role is read, then it is a known role with `learn:self` and `ai:use` and no staff permission, and it is not assignable in People.
- [x] AC-2: Given a guest, when they request a page or API path, then only the paths of rule 3 are allowed, a prefix matches only at a `/` boundary, and other paths are refused.
- [x] AC-3: Given any non-guest role, when the path check runs, then every path is allowed (the gate changes nothing for them).
- [x] AC-4: Given a guest, when the menu is built, then it is exactly Hackathons, Ranks, Help, Settings.
- [x] AC-5: Given a guest of hackathon H, when visibility is checked, then H's published season is visible whatever its audience, H's draft season is not, and a season of another hackathon is not.
- [x] AC-6: Given a non-guest learner, when visibility is checked, then the old rules apply unchanged.
- [x] AC-7: Given a guest, when the hackathon list is filtered, then only their hackathons remain; for staff and learners the list is unchanged.
- [x] AC-8: Given each starting state of rule 10 (no membership, guest, full member, suspended), when someone joins, then the plan is create, add, nothing, refused.
- [x] AC-9: Given a join code, when it is checked, then only a 24-character URL-safe code is accepted, and a new code is never the old one.
- [x] AC-10: Given a guest viewer on Ranks, when the board is built, then every other person is "Anonymous learner" with no photo, and the viewer sees their own name.
- [x] AC-11: Given a learner invitation accepted by a guest of the same institution, when the role is decided, then the guest becomes a learner; a guest invitation accepted by a full member changes nothing.
- [x] AC-12: Given the migration, when it is read, then it adds the role, the table, and the two columns, all with guards so a second run does nothing.

## 7. Out of scope

- A hackathon-only leaderboard (proposed separately on 2026-12-22, awaiting the owner). Until it exists, Ranks shows the institution's course ranks, anonymised for guests, so a guest may see an empty or unhelpful board.
- Removing a guest from one hackathon (staff can suspend the membership in People as today).
- Guests from one institution joining another institution's hackathon in one click; each institution is joined separately.
- Paid hackathons.

## 8. Open questions

- None blocking. Suggested later: show guests the hackathon leaderboard under Ranks once it is built.

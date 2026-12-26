# Hackathon Ranks — Specification

| | |
|---|---|
| Version | 1.0, 2026-12-26 |
| Trigger | Owner, 2026-12-26: "for the hackathon, create the ranks system" (proposed 2026-12-22 in the guest and analytics specs) |
| Decisions | Built with defaults: individual ranks; one board per hackathon on the existing `/ranks` page (no second ranking page); points come only from the XP ledger; Week 0 is not counted. |
| Builds on | `docs/RANKS_UNIFIED_SPEC.md`, `docs/HACKATHON_GUEST_SPEC.md`, `docs/HACKATHON_SEASON_TEMPLATE_SPEC.md`, `docs/HACKATHON_OPEN_SEASON_SPEC.md` |
| Code | `lib/domain/hackathonRanksCore.ts` (new, pure), `lib/domain/hackathonRanks.ts` (new, loads data), `components/ranks/RankBoardView.tsx` (the board, moved out of the Ranks page unchanged), `app/(app)/ranks/page.tsx`, `app/(app)/hackathons/[slug]/page.tsx` (link) |
| Tests | `apps/web/test/hackathon-ranks-core.test.ts` (pure), `apps/web/test/hackathon-ranks.test.ts` (database) |

---

## 1. Problem
Season activities give XP without a course level, so `/ranks` (course level XP only) never counted them. Learners earned hackathon points that appeared in no ranking, and guests, who have no course, had no useful board.

## 2. Rules
1. **Points** = this hackathon's XP ledger rows: Level activities (`season_activity`), the submitted team entry (10 each) and the win (25 each). The last two are given when judges decide.
2. **Week 0** never counts.
3. The **Level filter** keeps one Level's activity points, without the team entry.
4. **Order:** points, then the earliest to reach them, then name (the one rule in `pointsRule.ts`). Arrows show movement over 24 hours.
5. **Ranked:** active learners, team leads and hackathon guests with at least 1 point. Staff are never ranked.
6. **Who can open a board:** whoever can see the hackathon's published season; a decided hackathon without a season is open to the institution, as its page is. Guests see only hackathons they joined.
7. **Default:** course ranks, as before. A guest, or someone without a course, starts on their newest hackathon. `?hackathon=<slug>` opens one.
8. **Privacy:** private and under-18 people show as "Anonymous learner" to others. A guest sees nobody else's name or photo.
9. Reviewed weekly **course tasks** stay in the course ranks and are not added here, so the same XP is never counted on two boards.

## 3. Data and API
No schema change, no migration, no new API.

## 4. Acceptance criteria
- [x] AC-1: only this hackathon's activities, entry and win count.
- [x] AC-2: Week 0 never counts; a Level filter keeps only that Level.
- [x] AC-3: movement uses the points from 24 hours ago; ties go to the earliest.
- [x] AC-6: the default board follows rule 7.
- [x] AC-4: private and under-18 people are anonymous to others; a guest sees nobody else's name.
- [x] AC-5: drafts, hackathons a guest did not join, and other institutions' hackathons cannot be opened.

## 5. Out of scope
Team ranks, prizes, and city or state boards for hackathons.

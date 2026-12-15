# Skill Elevation Kit and Proof Page — Specification

| | |
|---|---|
| Version | 1.0, 2026-11-29 |
| Trigger | "Learners don't have LinkedIn or GitHub accounts. We help them build a LinkedIn profile from their skills, make their GitHub repos more visible, and make them visible on professional networks like DEV Community. Build a skill elevation tool and a shareable portfolio page for managers and recruiters, with evidence-based profiles." |
| Builds on | `docs/LEARNER_ENGAGEMENT_RESEARCH.md` §8, `docs/SHOWCASE_GITHUB_SPEC.md`, `docs/CHILD_SAFETY_POLICY.md`, `apps/web/lib/domain/talent.ts`, `apps/web/lib/domain/projects.ts` |
| Research | `docs/SKILL_ELEVATION_RESEARCH.md` |
| Decisions | (1) **Evidence, not hype:** every line the kit writes comes from what the platform recorded (approved levels, reviews, projects, badges). Anything it cannot know (numbers, employers, results) is left as a `[add your number]` placeholder, never invented. (2) **Honest labels:** a level reviewed by a person is "Mentor-reviewed"; one decided by the rubric template is "Rubric-reviewed". (3) **Guide, don't automate:** the app does not create LinkedIn accounts or post for anyone; it gives step-by-step guidance and copy-ready text. GitHub profile and repo help builds on the existing GitHub guide. (4) **Public by choice, adults only:** the Proof Page is private until the learner publishes it. Under-18 learners cannot publish. Search engines are told not to index it unless the learner opts in. Unpublishing takes effect on the next request. (5) **Where to be visible, in order:** LinkedIn and GitHub first (both are where recruiters look), then writing on DEV Community or Hashnode, Kaggle for data and ML work, Stack Overflow and GitHub Discussions for contributing. (6) **No outcome promises:** the Visibility Score measures profile completeness and evidence, and says so; it does not predict hiring. |
| Code | `apps/web/lib/domain/elevateCore.ts` (new, pure) · `apps/web/lib/domain/proofPage.ts` (new) · `apps/web/app/api/v1/proof-page/route.ts` (new) · `apps/web/app/(app)/career/elevate/page.tsx` + `apps/web/components/career/ElevateKit.tsx` (new) · `apps/web/app/p/[handle]/page.tsx` (new, public) · `apps/web/app/(app)/career/page.tsx` (one link) · `packages/db/prisma/schema.prisma` (`PublicProfile`) · migration `0028_proof_page` |
| Tests | `apps/web/test/skill-elevation.test.ts` (pure, in `test:pure`) · `apps/web/test/proof-page.test.ts` (DB) |

---

## 1. Problem
Many learners have no LinkedIn or GitHub account, and those who do have bare profiles. Recruiters scan a profile for seconds and look for a clear headline, relevant skills, real projects with a readable README, and evidence of results. The platform already records strong evidence (reviewed levels, projects, badges) but learners cannot show it to anyone outside the platform.

## 2. Solution

```
Evidence the platform already holds           Skill Elevation Kit (private)               Proof Page (public, opt-in)
approved levels + review verdicts   ──►   Visibility Score (what is missing)   ──►   /p/<handle>: name, headline, skills,
projects + repo links + tech        ──►   LinkedIn: headline, About, skills,         verified evidence, links to LinkedIn,
badges, XP, skills                  ──►     featured, project bullets, "Add to        GitHub, DEV, Kaggle
                                              profile" certificate links
learner's own links (LinkedIn,      ──►   GitHub: profile README, repo checklist
GitHub, DEV, Kaggle, blog)          ──►   Where to be seen: platform plan by track + post templates
```

## 3. Behaviour
1. **Evidence** is built for the signed-in person across all their institutions: approved levels (title, date, review kind and score), visible projects (title, problem, solution, tech, repo and live links), badges, XP and the skills on their talent profile. Only approved and visible items count.
2. **LinkedIn kit** produces, from the evidence only: a headline (at most 220 characters, standard job-title words, top skills, honest project count), an About text (at most 2,600 characters, first person, short paragraphs, placeholders for numbers), a skills list (at most 50, with the five to pin first, no duplicates, standard names), project bullets (two or three per project), and a "Featured" list of proof links. Each approved level and the track get an **Add to LinkedIn** certificate link (issuer "AI Accelerator Hub", credential link to the Proof Page when published).
3. **GitHub kit** produces: a profile README (a repository named exactly as their username, short and plain), the three to four repositories to pin (original, documented, with a demo or screenshots; never untouched forks or tutorials), a per-repo checklist (README with what it does, how to run it, screenshot or live link; topics; licence), and a reminder to commit real work rather than trivial daily edits.
4. **Where to be seen** lists two to four platforms by track with one first action each: LinkedIn (profile and a project launch post), GitHub, DEV Community or Hashnode (one write-up of a project), Kaggle for data and ML tracks, Stack Overflow or GitHub Discussions (answer or contribute once). Post templates are skeletons with placeholders: what I built, why, what I learned, link.
5. **Visibility Score** (0 to 100) is a checklist, each item marked **Verified** (the platform knows) or **You confirm** (the learner supplied it): Proof Page published 15 · at least one approved level 15 · at least two projects with a repo link 20 · at least one mentor-reviewed item 10 · GitHub username saved 10 · LinkedIn link saved 10 · at least eight skills 5 · headline of 40 or more characters 5 · a community post or blog link saved 10. Each missing item shows the one thing to do.
6. **Links the learner saves** (LinkedIn, DEV, Kaggle, blog, portfolio site) must be `https` and on the expected site (`linkedin.com/in/…`, `dev.to/…`, `hashnode.dev` or `hashnode.com/…`, `kaggle.com/…`; the blog may be any `https` site). GitHub uses the saved GitHub username.
7. **Handle**: lowercase letters, digits and hyphens, 3 to 30 characters, made from the name (`roopa-manidi`, then `roopa-manidi-2`), unique, changeable once published only by the owner.
8. **Publish**: needs the learner to tick that they understand the page is public, the handle, and at least one approved level or project. Refused for under-18 learners (any institution record with `ageBand = minor`) and for anyone with a deletion request. Audited as `proof_page.published` and `proof_page.unpublished`.
9. **Public page** `/p/<handle>`: shows name, headline, skills, evidence (levels with "Mentor-reviewed" or "Rubric-reviewed", projects with problem, solution, tech and links, badges), and links to the learner's LinkedIn, GitHub, DEV, Kaggle and blog. It shows no email, no institution internals, no scores of other people and no private notes. Unknown, unpublished, minor or deleted handles return 404 (no hint which). It sends `noindex` unless the learner opted in to search, and includes Open Graph tags so a LinkedIn share looks right.
10. **Permissions**: the kit and publishing need `learn:self`. The public page needs no sign-in. Nobody can publish for someone else.
11. **Never invented**: the kit never states an employer, a number of users, a percentage, or a result the platform did not record. Where a number would help it writes `[add your number]`.

## 4. Data and API
- `public_profiles` (new): `id`, `userId` (unique), `handle` (unique), `published` (bool), `searchable` (bool), `linkedinUrl`, `devUrl`, `kaggleUrl`, `blogUrl`, `publishedAt`, `updatedAt`. Migration `0028_proof_page`, safe to run twice.
- `GET /api/v1/proof-page` returns the evidence, the kit text, the score and the saved profile. `PUT /api/v1/proof-page` saves links and publishes or unpublishes (`{ published, searchable, linkedinUrl, devUrl, kaggleUrl, blogUrl, understandPublic }`).
- `GET /p/<handle>` is a public server-rendered page.

## 5. UI
- Career page: one link, "Elevate my profile".
- `/career/elevate`: Visibility Score with the missing items first; tabs or sections for LinkedIn, GitHub, Where to be seen, and Proof Page settings; each text block has a **Copy** button; step-by-step guidance for people with no account yet (create the account, photo, location, custom URL, "open to work", Featured). Existing card and button styles are reused.

## 6. Acceptance criteria
- [x] AC-1: Given evidence, when the LinkedIn headline is made, then it is at most 220 characters, contains only skills and counts from the evidence, and never an employer or number the evidence lacks.
- [x] AC-2: Given evidence, when the About text is made, then it is at most 2,600 characters, uses first person, and each missing number is a `[add your number]` placeholder.
- [x] AC-3: Given skills with duplicates and mixed case, when the skills list is made, then it has no duplicates, at most 50 items, and five pinned first.
- [x] AC-4: Given a level or track, when the Add to LinkedIn link is made, then it targets `linkedin.com/profile/add` with the certification task, the issuer and a URL-encoded credential link.
- [x] AC-5: Given a username, when the GitHub profile README is made, then it names the repo as the username, stays short, and lists three to four pinned projects from the evidence.
- [x] AC-6: Given a track, when the platform plan is made, then LinkedIn and GitHub come first, a data or ML track includes Kaggle, and every item has a first action.
- [x] AC-7: Given a learner's state, when the score is computed, then the weights above apply, the total is 0 to 100, and each item is labelled Verified or You confirm.
- [x] AC-8: Given a link, when validated, then only `https` links on the expected site pass; `javascript:` and other sites are refused.
- [x] AC-9: Given names, when handles are made, then they are lowercase, 3 to 30 characters, unique with a numeric suffix, and reject reserved words.
- [ ] AC-10: Given a learner under 18, when publishing, then it is refused; given an adult with at least one approved level or project and consent ticked, then it succeeds and is audited.
- [ ] AC-11: Given a published handle, when `/p/<handle>` is requested, then evidence shows with the correct review label and no email; given an unpublished, unknown, minor or deleted handle, then 404.
- [ ] AC-12: Given the page is not opted in to search, when rendered, then it carries `noindex`.

## 7. Out of scope
- Creating LinkedIn accounts, posting for the learner, or scraping LinkedIn (no supported way, and against its terms).
- One-click creation of the GitHub profile repository (needs the `repo` OAuth scope; follow-up, building on `lib/github/client.ts`).
- Recruiter search, messaging or outreach, and any prediction of hiring odds.
- A custom domain for the Proof Page, and a PDF résumé export (the page prints cleanly).

## 8. Open questions
1. Should Proof Pages of learners in an institution be visible to that institution's partners without being public? Default: no, public or private only.
2. Should the kit offer Telugu and Hindi versions of the About text? Default: English first; translation later.
3. The LinkedIn "Add to profile" parameters come from community documentation, not a LinkedIn developer page I could read. Default: ship it and re-check the link opens the pre-filled form after release.

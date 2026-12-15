# Customize: turn modules and sub-modules on or off for an institution

| | |
|---|---|
| Status | v0.2, 2026-12-01. Built locally, not deployed. Pure rules tested (7 tests); the screen was not yet checked in a browser. |
| Trigger | "Why is there no control of Super Admin on tools" and "let's have a Customize module built based on" a reference screenshot (a Settings → Customize page: a list of modules, each with an on/off switch, sub-modules shown as chips when a module is opened, required modules locked on, Reset and Save Changes). |
| Builds on | `docs/ACCESS_MODULES_AND_NAV_SPEC.md` (what people may do), `lib/tools/registry.ts` (the Tools list), `app/(app)/layout.tsx` (the menu), `lib/server/settingsNav.ts` (Settings pages) |

## 1. Problem
What a person sees in the menu is fixed in code. A Super Admin or Institution Admin cannot hide Tools, Hackathons, the Open-source Library or any other module for their institution, and cannot turn off one tool inside Tools. The only control today is Access, which decides what a person may *do*, not which modules the institution *offers*.

## 2. Solution
A new page, **Settings → Customize**, for a Super Admin and an Institution Admin (`institute:manage`).
- Every module is a row with a switch. Opening a row shows its sub-modules as chips; a chip is ticked when on. Everything is **on by default**.
- Turning a module off turns all its sub-modules off. Turning one sub-module off leaves the module on. Turning one sub-module of an off module back on turns the module on.
- **Required** modules are shown but locked on: Dashboard (Mission Control), Settings, People, Setup, Cohorts, Audit log. This stops an admin hiding the screen they need to undo the change.
- **Reset** returns the page to what is saved. **Save Changes** is disabled until something changes. The words and layout follow the reference; the look reuses the app's existing card, button and badge styles.
- The setting belongs to one institution. A Super Admin edits another institution by switching to it with the existing institution switcher. A platform-wide default is not in this version (section 8).

### 2a. What "off" does
1. The menu entry disappears for everyone in that institution, including the Super Admin while they are in it.
2. The pages under it redirect to the dashboard (learner) or Settings (staff). One check in the app layout does this, so no page needs its own code. The path is passed to the layout by `middleware.ts` in an `x-pathname` request header.
3. Data is never deleted. Turning a module back on restores it exactly as it was.
4. Settings pages are never hidden by Customize (only the modules listed in section 3 are).

### 2b. Modules and sub-modules
| Module (key) | Sub-modules (key → path) | Required |
|---|---|---|
| Mission Control (`dashboard`) | none | yes |
| Learning (`learn`) | `learn.journey` /levels · `learn.path` /onboarding · `learn.agent-lab` /agent-lab · `learn.hackathons` /hackathons · `learn.achievements` /achievements | no |
| Community (`community`) | `community.ranks` /ranks · `community.feed` /feed · `community.showcase` /showcase · `community.library` /library | no |
| AI Coaches (`coach`) | none (/coach) | no |
| Grow (`grow`) | `grow.career` /career · `grow.resources` /resources | no |
| Tools (`tools`, page /tools) | `tools.elevate` /career/elevate · `tools.profile-doctor` /tools/profile-doctor · `tools.profile-site` /tools/profile-site | no |
| Review (`review`) | `review.queue` /review · `review.agent-lab` /review/agent-lab · `review.help` /review/help | no |
| Content (`content`) | `content.materials` /admin/materials · `content.review` /admin/content · `content.journeys` /admin/journeys | no |
| Community admin (`community-admin`) | `community-admin.showcase` /admin/showcase · `community-admin.moderation` /admin/moderation · `community-admin.hackathons` /admin/hackathons | no |
| Talent (`talent`) | none (/settings/talent) | no |
| Analytics (`analytics`) | none (/admin) | no |
| People, Setup, Cohorts, Audit log, Settings | none | yes |

Turning the `tools` module off hides the Tools page and all its tools; turning off single tools keeps the page and hides only those cards. Path matching uses the longest prefix, so `/career/elevate` belongs to `tools.elevate`, not `grow.career`.

### 2c. Storage and who can do what
- Stored in the institution's settings as `hiddenModules: string[]` (keys of what is off). No migration. A missing list means everything is on.
- `GET /api/v1/settings/customize` returns the tree with each state. `PUT` replaces the list. Both need `institute:manage`.
- Unknown keys and required keys in a `PUT` are dropped, not errors, so an old page cannot lock anyone out.
- Each save writes `settings.customize` to the Audit log with the before and after lists.

## 3. Code and tests
| Piece | Where |
|---|---|
| Pure rules: module tree, `cleanHidden`, `isOff`, `pathModule`, `pathHidden`, `visibleNav` | `lib/domain/customizeCore.ts` |
| Read and save, with audit | `lib/domain/customize.ts` |
| API | `app/api/v1/settings/customize/route.ts` |
| Page and switches | `app/(app)/settings/customize/page.tsx`, `components/settings/CustomizeSettings.tsx` |
| Menu and redirect | `app/(app)/layout.tsx`, `middleware.ts` |
| Tools page respects tool switches | `app/(app)/tools/page.tsx` |
| Tests | `test/customize.test.ts` (pure) |

## 4. Acceptance criteria
- [x] AC-1: with nothing saved, every module and sub-module is on.
- [x] AC-2: turning a module off turns off every sub-module under it; turning on one sub-module of an off module turns the module on.
- [x] AC-3: a required module can never be saved as off (it is dropped), and shows locked.
- [x] AC-4: unknown keys are dropped; duplicates are removed; the saved list is stable (sorted).
- [x] AC-5: a path is matched to its module by the longest prefix; `/career/elevate` is `tools.elevate`, `/career` is `grow.career`, `/settings/people` is never hidden.
- [x] AC-6: a hidden module's menu entries are removed and a visit to its path redirects; other paths are untouched.
- [x] AC-7: Super Admin and Institution Admin can open and save Customize; every other role gets Forbidden.
- [x] AC-8: each save is in the Audit log with before and after.
- [x] AC-9: Tools shows only the tools that are on; with all tools off it says so and shows no cards.
- [x] AC-10: a Settings link "Customize" appears for those who may use it.

## 5. Not in this version
- A platform-wide default set once by the Super Admin for all institutions (section 8).
- Per-role visibility (hide a module only from learners). Access already covers what a role may do.
- Reordering or renaming modules.

## 8. Decisions taken (change on request)
1. **Per institution**, not platform-wide: it is the smallest thing that works and matches how every other institution setting is stored. A Super Admin reaches any institution through the switcher.
2. **Hidden for everyone** in the institution, not only learners.
3. **Required** list is the screens an admin needs to undo a change.

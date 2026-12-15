# AI Accelerator Hub — Front Page and Learner Login Redesign Specification

| | |
|---|---|
| Version | 1.0, 2026-12-09 |
| Trigger | Redesign the learner front page and login experience using the Freedom With AI dashboard as inspiration, not a template. |
| Size | M |
| Builds on | `apps/web/app/page.tsx`, `apps/web/app/(auth)/login/page.tsx`, `apps/web/components/auth/AuthCard.tsx`, `apps/web/app/styles/core.css`, `apps/web/app/layout.tsx`, AIAC branding kit, Freedom With AI and Agent Lab design exports, and `/Users/apple/.openmausbot/attachments/01ffcad7-929a-4c40-80d2-3b212ddd04df.png` (live login reference screenshot). |
| Code | Design-only mocks: `docs/specs/mocks/front.html`, `docs/specs/mocks/login.html`. Future implementation targets the current home and login routes; no application code changed. |
| Decisions | 2026-12-11 (user): this round is the **login page only** (front page later). Login **inherits the saved `aih_theme`/system theme**; no toggle on the page. Implementation: a login-only `LoginStage` layout (`apps/web/components/auth/LoginStage.tsx`); `AuthCard` and the other auth pages are unchanged. **Later the same day (user):** add a dotted world map behind the login headline, like the Freedom With AI reference, where points around the world are drawn into the Hub. This overrides §2's "do not copy the dotted world map": it is drawn in Hub gold on the ink stage, with gold streaks from learners' cities into Hyderabad (`components/auth/LoginWorld.tsx`, data `lib/ui/worldDots.ts`); motion only under `prefers-reduced-motion: no-preference`. Accessible names the e2e suite uses stay the same (labels "Email", "Password"; button "Sign in"). |
| Tests | Existing `apps/web/test/registration-home.test.ts`; add/extend Playwright checks in `apps/web/e2e/` for landing/login navigation, responsive layout, keyboard access and theme. |

---

## 1. Problem

The current public page communicates a product catalogue and feature claims, but does not make the learner’s next step feel vivid or immediate. Login is a compact functional form whose visual energy is disconnected from the public page. The Freedom With AI exports show an effective warm, spacious dashboard language; the supplied live login screenshot adds a bold promise and clear authentication hierarchy. The Hub needs its own more assertive expression, anchored to its brand and actual learner journey.

## 2. Solution

Create a high-energy, outcome-led front page and a focused login page with one visual system. Use AI Accelerator Hub’s ink, cream and gold identity, the Hub’s existing local fonts and theme variables, and cobalt only for interactive focus/action states. Use depth through layered panels, oversized type, precise motion and a 45-day progress motif. Do not copy Freedom With AI’s exact wording, violet palette, dotted world map, three floating benefit cards, or split-screen login composition.

### Design principles

1. **Lead with the learner outcome:** make a real project and visible proof the promise; avoid generic “future ready” copy as the main headline.
2. **One primary action:** “Start your 45-day path” leads to registration. Sign in remains a quieter, obvious secondary action.
3. **Show progress as a system:** previews of the 45-day path, levels, rank, coins and streak explain what the learner can do; label all sample values as illustrative and never imply earned user data.
4. **Use confidence, not inflated claims:** use no unverified graduate counts, job placement rates, enterprise guarantees, security certifications or live cohort availability.
5. **Make the brand own the mood:** ink `#0A0A0E`, paper `#F8F6F0`, gold `#C9A86A`; bring in current Hub navy/cobalt as structural and interactive colors. Avoid the reference’s violet/purple look.
6. **Motion explains progress:** use a slow, low-amplitude timeline reveal or layered depth on desktop. Motion must be optional, brief, and removed under `prefers-reduced-motion`.
7. **Keep the learner path legible:** use plain labels, high contrast, short sections and strong mobile stacking.

### Keep, change, add

| Keep | Change | Add |
|---|---|---|
| Hub name and “Learn · Build · Prove” intent; current routes `/login`, `/register`, `/dashboard`; local font loading; theme support; 45-day journey content already represented in the app; competence/proof-led positioning. | Replace current flat dark hero and long feature assertions with a bold outcome headline and proof-oriented visual; replace generic multi-link header emphasis with one dominant start action; align login mood and navigation with the new front page. | A 45-day visual path teaser; an illustrative rank/coins/streak cluster; social proof framed as learner artifacts or community activity with verified source data only; accessible theme control on login if it can reuse the saved theme preference; reduced-motion-safe depth. |

### Tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| Canvas | `#F8F6F0` | `#0A0A0E` | Brand paper / ink backgrounds |
| Surface | `#FFFFFF` | `#12182E` | Forms and content panels |
| Ink | `#11131A` | `#F1F4FB` | Primary text |
| Muted | `#596174` | `#A1ACC9` | Supporting text; verify contrast |
| Gold | `#C9A86A` | `#D4AC5E` | Brand highlight, earned progress, primary CTA fill with dark text |
| Hub blue | current `--primary` (`#2F55E0` light, `#3D63F0` dark) | same | Links, keyboard focus, selected controls; not the hero palette |
| Border | current `--border` | current `--border` | Panel edge and separators |
| Focus | current `--focus` | current `--focus` | Visible 2px minimum focus outline |
| Type | Inter + Plus Jakarta Sans (local app fonts) | same | Reuse `--font-sans` and `--font-display`; no remote font request |
| Spacing | 4px base: 4, 8, 12, 16, 24, 32, 48, 64 | same | 8px rhythm; 16px minimum mobile gutter |
| Corners | 12px controls, 20px cards, 28px hero panels | same | Keep controls and panels consistent with Hub |

Use semantic CSS variables from `apps/web/app/styles/core.css`; do not add another theme system. The brand kit lists Bebas Neue and Inter for its video identity; the website already ships local Inter and Plus Jakarta Sans. This spec keeps the shipped web fonts to avoid new downloads and preserve the existing Hub system.

### Front page section layout

1. **Header:** Hub mark and wordmark, compact “How it works” anchor, quiet “Sign in”, one gold “Start your 45-day path” CTA. At 360px, collapse navigation to a menu button or hide section links while retaining sign-in and the primary CTA.
2. **Hero:** oversized, assertive two-line headline such as “Build something with AI. Make the proof impossible to miss.” A single gold-highlighted phrase is allowed. Subhead explains the practical 45-day path in one sentence. Primary CTA: “Start your 45-day path”. Secondary text link: “Already learning? Sign in”. Right/under headline: an original depth composition of a project card, 45-day route, and rank/coins/streak preview; mark sample numbers “Preview”.
3. **Proof strip:** three concise proof types, not vanity metrics: “Build a working project”, “Get feedback on your work”, “Share a portfolio artifact”. If real learner examples are used, use consented, verified projects and attribution.
4. **45-day path:** show progressive steps from foundations to a shipped project using existing course structure; do not invent detailed day-by-day curriculum in the marketing page. Include a clear statement that dates and pacing may vary by cohort if that is confirmed by product.
5. **Progress mechanics:** explain levels, rank, coins/XP and streaks in simple words, with no claims that points equal employability or cash value. Use representative UI only.
6. **Learner work / community:** showcase approved projects, or a clearly labeled illustrative example until approved proof exists. No fabricated testimonials, faces, employer logos or outcomes.
7. **How it works:** Join → learn and build → submit proof → get feedback → share your work. Keep it to a readable sequence, not a dense card grid.
8. **Final CTA and footer:** repeat one “Start your 45-day path” CTA. Footer links to existing privacy/contact destinations only after routes are verified; do not promise “DPDP-ready”, “SOC2-aligned”, or regional hosting unless verified by current production evidence.

### Login page layout and states

1. Keep the existing `/login` route and credential flow. The current implementation uses email + password, a password visibility toggle, “Forgot password?”, registration link, `registered`/`reset` notices, CSRF retry messaging, temporary-lock messaging and server/network error handling. No Google sign-in or email magic-link provider was found in the checked login code; do not show those as working controls.
2. Carry over the new brand energy with a dark ink/blue depth field, gold accent and short message “Pick up where your proof is.” Use a compact course-progress motif rather than the reference’s dotted globe, floating benefit stack or split login layout.
3. Put the sign-in form first in reading order and visually dominant. Keep one column on mobile. On desktop, allow a restrained two-zone composition: a concise brand/learner statement beside a clean form panel, but avoid mirroring the reference composition.
4. Form order: email, password with show/hide, forgot-password link, primary “Sign in” button, “New here? Create an account”. Do not add Google or magic-link buttons unless authentication providers are implemented and verified.
5. Loading: disable form controls and show “Signing in…” while request is pending; expose `aria-busy=true` and avoid layout shift.
6. Inline errors: use a persistent text error adjacent to the form with `role=alert`, readable icon/label and a helpful next action. Support invalid email/password, expired CSRF/session, temporary lock and network/server failure. Do not expose whether an account exists.
7. Success notices: preserve separate “Account created” and “Password changed” states and focus the email field or page heading appropriately.
8. Theme: honor the saved `aih_theme`/system preference from the existing root layout. If a pre-login toggle is shown, it must update the same stored setting and have a text-accessible label; no separate theme preference may be introduced.
9. Language selector: preserve the existing `LanguageSwitcher` behavior.

### Mobile and accessibility

- At 360px CSS width, no horizontal page scroll, clipped text, overlapping controls or hover-only information. Primary actions are full-width where appropriate; touch targets are at least 44×44 CSS px.
- At 200% zoom, all content and form controls remain available without two-dimensional scrolling except genuinely tabular content (none on these pages).
- Use one `h1` per page and ordered headings; landmark `header`, `nav`, `main`, `section`, `footer` on landing; semantic `form` on login.
- Every input has a persistent label; errors are programmatically associated with fields; password visibility toggle announces pressed state.
- Text contrast ≥4.5:1 for normal text, ≥3:1 for large text and essential controls. Verify both themes and gold buttons use dark text.
- Keyboard-only test: visible focus, logical order, no traps, skip link on front page, and all anchors/buttons operable.
- Respect `prefers-reduced-motion`; do not animate rank/coins rapidly or make essential information depend on motion.
- Screen-reader review with VoiceOver or NVDA; automated axe scan has zero critical/serious violations.

## 3. Behaviour

1. Front page primary CTA navigates to `/register`; sign-in links navigate to `/login`.
2. Login form preserves the existing credentials authentication, safe `next` redirect handling, one CSRF retry, forgot password and account creation routes.
3. Landing page uses only verified Hub product facts or marks mock values/examples as illustrative; no invented metrics or customer proof.
4. All content remains readable with JavaScript disabled except nonessential mock interactions; app implementation must server-render the core copy and links.
5. Theme follows the Hub’s existing saved/system theme and does not flash a different palette on first paint.
6. Motion is decorative only and stops under reduced-motion preference.
7. At 360px, all CTA and login controls remain visible and usable without horizontal scrolling.
8. No third-party sign-in or email-link flow is presented unless backend support is confirmed and tested.

## 4. Data and API

No new API, database table, authentication provider, migration or analytics event is required by this design. Reuse existing routes and authentication behavior. If social proof later comes from learner projects, display only published/approved artifacts with existing consent and visibility rules. Do not embed private learner records in the public home page.

## 5. UI

- **Public front page:** responsive editorial landing page with original ink-and-gold art direction, progress teaser, proof strip, 45-day path, mechanics explanation, consented examples, CTA.
- **Learner login:** theme-aware existing credentials form with explicit busy, error and success notices; language switcher retained; no unsupported Google/magic-link options.
- **HTML mocks:** [front.html](mocks/front.html) and [login.html](mocks/login.html). They are standalone design prototypes and contain illustrative sample progress only.

## 6. Acceptance criteria

- [ ] AC-1: Given a visitor opens `/`, when the page loads, then the page shows one dominant “Start your 45-day path” CTA linked to `/register` and a clear `/login` link.
- [ ] AC-2: Given a visitor scans the first viewport, when they read the headline and subhead, then the offer communicates building a real AI project and showing proof without unverified employment, learner-count or certification claims.
- [ ] AC-3: Given the front page is viewed on desktop or mobile, when the hero loads, then it has a bold outcome headline, a visible 45-day path, rank/coins/streak teaser labeled as preview, depth/motion that respects reduced motion, and exactly one visually dominant registration CTA.
- [ ] AC-4: Given the progress teaser is visible, when rank, coins/XP or streak values appear, then they are labeled “Preview”/illustrative and are not represented as the visitor’s earned account data.
- [x] AC-5: Given a learner opens `/login`, when the form is rendered, then it uses existing email/password authentication and preserves password visibility, forgot-password, account creation, loading, registered/reset notices, CSRF error, generic credential/lockout error and network error states.
- [x] AC-6: Given the current app has no verified Google or magic-link provider in `apps/web/app/(auth)/login/page.tsx`, when the login redesign ships, then no nonfunctional Google or email-link control appears.
- [ ] AC-7: Given the learner uses either saved light or dark theme, when they open both pages, then colors follow the existing Hub theme and text/control contrast meets the specified ratios.
- [ ] AC-8: Given a learner uses a 360px viewport, when opening either page, then there is no horizontal scroll and all primary controls have at least 44px target size.
- [ ] AC-9: Given keyboard-only navigation, when moving through both pages, then every interactive control has a visible focus state and the login form has a logical reading/focus order.
- [x] AC-10: Given reduced motion is enabled, when pages load, then decorative motion is disabled and no content becomes unavailable.
- [ ] AC-11: Given automated and manual accessibility review, when axe and screen-reader checks run, then there are zero critical/serious axe findings and labels/errors are announced correctly.
- [ ] AC-12: Given a developer compares the redesign to the reference, when checking copy, layout and palette, then it uses Hub ink/cream/gold/cobalt and does not reproduce the reference headline, violet palette, dotted world map, stacked floating benefit cards or split-screen composition.
- [ ] AC-13: Given a developer compares front and login mocks, when checking brand continuity, then both use the same Hub wordmark, ink/gold/cream palette, local-font direction and energetic progress language while the login remains a centered single-column form, not a two-column copy of the supplied login.

### Progress (2026-12-11, login page)

- Built: `apps/web/components/auth/LoginStage.tsx`, `apps/web/app/(auth)/login/page.tsx`, the `login-redesign` block in `apps/web/app/styles/core.css`; test `apps/web/test/login-page.test.ts` (8 tests).
- Ticked: AC-5 (same flow and states), AC-6 (no Google or magic link), AC-10 (no motion at all).
- Login part done but not checked in a browser (no screenshot tool was connected; the server-rendered HTML was checked): AC-7 (contrast not measured), AC-8 (360px), AC-9 (keyboard order), AC-11 (axe and screen reader), AC-12 and AC-13 (visual comparison). Tick after a browser pass.
- Front page (AC-1 to AC-4): not started, by decision.

## 7. Out of scope

No application code, authentication-provider changes, Google OAuth, passwordless email link, course content rewrite, new gamification rules, public learner data API, real social-proof data pipeline, analytics tracking, or production claims review is included.

## 8. Open questions

1. **Freedom Mithya page:** no matching frontend or design file was found in the searched project/document folders. Is there a URL, repository, or screenshot to compare? Default: keep this spec grounded in the AI Accelerator Hub code and supplied Freedom With AI exports; revisit if Mithya reference is shared.
2. **Approved learner proof:** which published learner projects/testimonials can be shown publicly, and what consent is recorded? Default: show abstract “project proof” tiles without names, faces, metrics or fabricated testimonials.
3. **Final marketing headline:** approve the example “Build something with AI. Make the proof impossible to miss.” Default: use it in mock pending copy review.
4. **Theme control on login:** should login expose an explicit light/dark control or only inherit `aih_theme`/system? Default: inherit existing preference; show a toggle only if it reuses the existing theme setting.
5. **Navigation destinations:** confirm which existing public routes should be linked from header/footer beyond `/login` and `/register`. Default: keep navigation to on-page sections and verified auth routes.
6. **Provider expansion:** should Google sign-in or email sign-in links be considered in a separate auth spec? Default: no; preserve the current credentials-only flow.

## 9. 10/10 checklist

- Checked: current homepage, login form, auth card, theme tokens, fonts and logo kit inspected; supplied login screenshot reviewed; Freedom With AI and Agent Lab PDF exports visually inspected.
- Checked: mocks use Hub branding, a more assertive first-page message, a 45-day path teaser, rank/coins/streak previews, one primary CTA and matching login energy; reference composition/copy/palette are not copied.
- Not checked: live Mithya site/repository, actual production auth provider configuration, final copy approval, social-proof consent, runtime theme persistence in browser, final screenshots at all target widths.
- Open questions: Mithya reference, approved customer/learner proof, final headline, explicit theme toggle, public navigation destinations, possible future auth options.
- Decisions asked: approve headline and public proof policy; confirm theme toggle behavior and whether future Google/passwordless auth merits separate discovery.

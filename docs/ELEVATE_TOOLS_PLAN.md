# "Tools to Elevate Your Skills": module plan

| | |
|---|---|
| Date | 2026-11-29 |
| Trigger | "Learners can give their resume and their public LinkedIn profile. We need to analyse both, and convert the LinkedIn profile into a highlighted web page. Think about this type of tool, and a separate module, 'Tools to Elevate the Skills', where we put our tools." |
| Status | Plan only. Nothing here is built. Builds on `docs/SKILL_ELEVATION_SPEC.md` (the Elevation Kit and Proof Page already exist) |
| Evidence rule | **medium** = official documentation or several consistent sources; **weak** = vendor blogs. Gaps are named. |

## 1. Two facts that change the design

**1. We cannot fetch a LinkedIn profile from a link.**
- A public LinkedIn link cannot be read by our server in a way we can rely on. Fetching and scraping profiles breaches LinkedIn's terms. The hiQ v. LinkedIn case ran for six years; a court found scraping public pages is not a federal computer-crime, but LinkedIn still won on its contract claims (IAPP; the sources disagree on who "won"). It is also unreliable, because LinkedIn shows a sign-in wall to most automated requests.
- **What we do instead:** the learner gives us their own profile content. Three ways, none of which touch LinkedIn's servers: paste the text; upload the PDF from LinkedIn's own "Save to PDF" on their profile; or upload the CSV files from LinkedIn's "Get a copy of your data" export. I could not confirm LinkedIn's exact export steps from search, so the guidance text must be checked against LinkedIn's help pages before release.
- If a learner only pastes a link, we save the link (it goes on their Proof Page) and tell them to paste the profile text to get it analysed.

**2. Two of our own rules shape how the tools work.**
- **PDFs are refused in production until a virus scanner is attached** (`lib/domain/uploadPolicy.ts`). So resume and profile PDFs are read **in the learner's browser**; only the extracted text goes to the server, and no file is stored.
- **Learner AI is off by default** (`packages/ai-governance`, deny by default). So version 1 is **rule-based and deterministic**: fast, free, explainable and testable. AI rewriting is an optional extra, switched on per institution under the governance policy.

## 2. The module

A new menu item, **Tools to Elevate Your Skills** (`/tools`), a card grid. **Elevate my profile** (built) becomes the first card, so nothing moves for learners who already use it.

A tool is one entry in a registry (`lib/tools/registry.ts`, proposed): id, title, one-line promise, who may use it, whether it needs AI, and its page. New tools plug in without touching the menu. Shared building blocks:

| Block | What it does |
|---|---|
| **Intake** | Paste text, read a PDF or DOCX in the browser, or read LinkedIn's CSV export. Output is one common profile shape (the open **JSON Resume** schema, which has 50+ themes and any renderer can read). |
| **Analysis engine** | Pure rules, no database, each with a plain explanation and a fix. |
| **Evidence link** | Joins the learner's pasted profile to what the platform recorded: "You completed Level 3 and built a SQL project, but your resume doesn't mention either." |
| **Privacy** | Nothing is stored unless the learner clicks Save. Saved text can be deleted at any time. Not offered to learners under 18, following the Career page. |
| **Governance** | Any AI step asks the governance policy first and falls back to the rule-based answer. |

## 3. The tools, in priority order for working professionals and career switchers

| # | Tool | What the learner gets | Needs AI? | Evidence |
|---|---|---|---|---|
| 1 | **Profile Doctor**: analyse a resume and a LinkedIn profile | A score and a fix list: missing sections, non-standard headings, length, contact and links, weak verbs, bullets with no numbers, keywords missing for the target role, resume vs LinkedIn mismatches (titles, dates, skills), and **evidence gaps** against the platform record. | No | ATS guidance is consistent across sources: conventional headings, single column, keywords in context, quantified results. Checkers' scoring is not documented, so ours is stated plainly as a checklist. |
| 2 | **Profile to Web Page** | A clean, highlighted one-page site built from the same profile data, with three themes, print-to-PDF, and a downloadable self-contained HTML file ready for GitHub Pages. Optionally shown at their Proof Page. | No | JSON Resume themes are an established open format. I found **no existing tool that converts LinkedIn to JSON Resume**, so the data comes from the learner's paste or export. |
| 3 | **Job Fit** | Paste a job description; see which of its skills the learner already evidences, which are missing, and which platform levels or projects would close each gap. | No | Recruiters search by role titles, tools and skills (weak sources). |
| 4 | **Bullet Booster** | Three guided questions (what you did, how, what changed) produce a strong bullet with a number to fill in. | Optional | Quantified results are the most repeated advice (weak sources). |
| 5 | **Skill Gap Plan** | A weekly plan sized to the learner's free hours that produces reviewed evidence for the missing skills fastest. | No | Time is the main barrier for working learners (provider data). |
| 6 | **Post Studio** | A project or finished level turned into a LinkedIn post and a DEV Community article skeleton, plus a four-week "learning in public" calendar. | Optional | Built partly: the post templates exist in the Elevation Kit. |
| 7 | **Recruiter View** | Shows the profile the way a recruiter sees it in the first seconds: photo, headline, current role, top skills, with what is missing highlighted. | No | The "few seconds" claim is an unsourced estimate; we do not quote a number. |
| 8 | **Interview Story Bank** | Turns projects into short problem, action, result stories and likely questions. | Optional | Later. |

**Why Profile Doctor and Profile to Web Page first:** they answer the owner's request directly, share the same intake and profile shape, work without AI, and give learners something they can use the same day. Everything else reuses them.

## 4. Rules the tools follow
1. **Honest, never invented.** Suggestions use only what the learner supplied or the platform recorded; missing numbers are placeholders.
2. **Explain every point.** Each finding says what was found, why it matters (one line) and how to fix it.
3. **No hiring promises.** Scores measure completeness and evidence, not hiring odds.
4. **Learner owns the data.** Pasted content is processed in the request and discarded unless saved; saved content can be deleted; nothing is shared without a publish action.
5. **Accessible and light.** Works on a phone, no heavy libraries on the server.

## 5. What I need decided
1. Which tool to build first (see the question asked with this plan).
2. Should the web page tool also be offered to learners without any platform evidence yet? Default: yes, it is also the hook that brings people into the programme.
3. Should Profile Doctor be usable by visitors who are not members (a free taster, no sign-in)? Default: not in version 1; it would need rate limits, abuse protection and a privacy notice.

## 6. Getting LinkedIn information: every route checked (2026-11-29)

The owner asked for alternatives to reading a LinkedIn page, including our own scraper or the Playwright MCP. **Decision: we do not scrape LinkedIn, with our own code, Playwright or a vendor, in production.**

**Why not**
- LinkedIn's User Agreement (section 8.2) bans scraping or copying profiles by crawlers, browser plugins and add-ons or other technology; LinkedIn's help page warns that users of such tools risk account restriction or shutdown. In *hiQ v. LinkedIn* the court found hiQ **breached the User Agreement** by scraping, even though scraping public pages is not a federal computer crime. (The exact current wording must be read on LinkedIn's own page; the sources here are secondary.)
- LinkedIn enforces: it sued Proxycurl in January 2025 for fake accounts and scraping, Proxycurl shut down in July 2025, and LinkedIn sued ProAPIs in October 2025. Vendors that still sell scraped profiles carry the same risk, and a customer's data would pass through them.
- It would use someone's logged-in LinkedIn account, which can be banned, and it would collect other people's personal data from a source that did not consent (DPDP).
- It is fragile: LinkedIn shows a sign-in wall to most automated requests, and the page layout changes.
- The Playwright MCP is fine for testing our own screens. It must not be pointed at LinkedIn.

**Routes that are allowed**
| # | Route | What we get | Effort | Notes |
|---|---|---|---|---|
| 1 | **Learner copies their own profile page** (open profile, select all, copy, paste) | Everything on the page | Works today | Needs a parser that ignores page noise ("Show all", "Connect", follower counts). This is the learner's own data. |
| 2 | **Profile PDF** (More, Save to PDF) read in the browser | Name, headline, About, experience, education, skills | Medium | Needs `pdfjs-dist` (Mozilla) in the browser; no file is uploaded or stored. |
| 3 | **Data export** ("Get a copy of your data": Profile, Positions, Education, Skills CSV files) | Complete, structured | Medium | Arrives in about 10 minutes to 24 hours; read in the browser. Settings path confirmed by guides; check on LinkedIn's help page. |
| 4 | **Quick glimpse form** (60 seconds: headline, current role and company, top five skills, one achievement) | Enough for headline, About and skills advice | Small | Needs no LinkedIn at all; works for learners who have no profile yet. |
| 5 | **Sign in with LinkedIn** (OpenID Connect) | Name, photo, verified email only | Small, needs LinkedIn app credentials | **No experience or skills.** Useful only to prefill identity. |
| 6 | **Member Data Portability API** | Full snapshot | Large | **Only members located in the EU, EEA or Switzerland**, so useless for India. |
| 7 | **Browser extension that reads the learner's open LinkedIn page** | Everything | Medium | LinkedIn lists browser extensions among prohibited tools; learners risk their accounts. Not recommended. |
| 8 | Data vendors and scrapers | Everything | Paid | Legal risk (see above). Not recommended. |

**Where the value really comes from.** The resume plus the platform's own record of the learner's reviewed work carry the value; LinkedIn input is an optional second source. For learners with no LinkedIn profile, the larger win is *generating* one (the Elevation Kit), not analysing one.

## Sources
- LinkedIn: [Prohibited software and extensions](https://www.linkedin.com/help/linkedin/answer/a1341387), [Sign In with LinkedIn using OpenID Connect](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2), [Member Data Portability APIs](https://learn.microsoft.com/en-us/linkedin/dma/member-data-portability), [Member portability APIs (help)](https://www.linkedin.com/help/linkedin/answer/a6214075), [Get a copy of your data (help)](https://www.linkedin.com/help/linkedin/answer/50191)
- Enforcement: [Proskauer: hiQ breached LinkedIn's terms](https://newmedialaw.proskauer.com/2022/11/11/court-finds-hiq-breached-linkedins-terms-prohibiting-scraping-but-in-mixed-ruling-declines-to-grant-summary-judgment-to-either-party-as-to-certain-key-issues/), [LinkedIn: legal win to protect member data (Proxycurl)](https://news.linkedin.com/2025/LinkedInWinsLegalBattleToProtectMemberData), [Social Media Today: LinkedIn wins case against scrapers](https://www.socialmediatoday.com/news/linkedin-wins-legal-case-data-scrapers-proxycurl/756101/), [StartupHub: Proxycurl shuts down](https://www.startuphub.ai/ai-news/startup-news/2025/the-1-linkedin-scraping-startup-proxycurl-shuts-down), [Bloomberg Law: LinkedIn's war against bot scrapers](https://news.bloomberglaw.com/artificial-intelligence/linkedins-war-against-bot-scrapers-ramps-up-as-ai-gets-smarter)
- [IAPP: LinkedIn prevails in six-year lawsuit against data scraper](https://iapp.org/news/a/linkedin-prevails-in-six-year-lawsuit-against-data-scraper), [Columbia GFoE: hiQ Labs v. LinkedIn](https://globalfreedomofexpression.columbia.edu/cases/hiq-labs-v-linkedin), [Law.com: what the rulings say about scraping](https://www.law.com/therecorder/2022/12/22/what-recent-rulings-in-hiq-v-linkedin-and-other-cases-say-about-the-legality-of-data-scraping/)
- ATS and resume guidance: [Enhancv](https://enhancv.com/blog/create-ATS-friendly-resume/), [Toptal](https://www.toptal.com/resume/career-center/ats-friendly-resumes-formatting-examples-and-common-mistakes), [Jobscan](https://jobscan.co/blog/20-ats-friendly-resume-templates/), [Simplify](https://simplify.jobs/blog/how-to-write-ats-resume-2026)
- Resume as a web page: [JSON Resume](https://jsonresume.org/), [JSON Resume themes](https://docs.jsonresume.org/themes), [jkga/me portfolio template](https://www.github.com/jkga/me)
- Earlier research: `docs/SKILL_ELEVATION_RESEARCH.md`, `docs/LEARNER_ENGAGEMENT_RESEARCH.md`
- Not found: LinkedIn's current User Agreement wording and its data-export steps (the search returned only the hiQ case), India-specific fresher resume mistakes, and any LinkedIn-to-JSON-Resume converter.

## 7. Held back: Sign in with LinkedIn (decision 2026-11-29)
Built later, not now, because it returns only name, photo and verified email (no experience or skills), it needs credentials only the owner can create, and it changes the sign-in code every user passes through (`apps/web/lib/auth.ts`), which cannot be tested here without a database.
Steps when wanted: (1) the owner creates a LinkedIn developer app and requests the "Sign In with LinkedIn using OpenID Connect" product; (2) add `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET` to the environment and `docs/ENVIRONMENT_VARIABLES.md`; (3) add the LinkedIn provider next to the GitHub one, only when both variables exist, as GitHub is done today; (4) link by verified email using the any-email lookup in `lib/domain/identity.ts` so it never creates a second account; (5) use it only to prefill name and photo and to show "LinkedIn verified". Test with a real LinkedIn account before release.
## 8. Built (2026-11-29, `docs/PROFILE_TOOLS_SPEC.md` §3a)
Smarter paste, PDF reading in the browser, LinkedIn data export (.zip or CSV), and the 60-second form. Not tested in a real browser: the PDF worker loading and the zip reader's use of the browser's decompression. The pure parts and the library's text output were checked.

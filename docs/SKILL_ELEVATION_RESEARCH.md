# Skill elevation: what recruiters look at and where learners should be visible

| | |
|---|---|
| Date | 2026-11-29 |
| Purpose | Evidence behind `docs/SKILL_ELEVATION_SPEC.md`, kept for later work. |
| Evidence rule | **medium** = official documentation or several consistent sources; **weak** = practitioner blogs or vendor marketing. Almost everything here is **weak to medium**: there is little independent research on what gets people hired, and the spec says so. |

## 1. LinkedIn: what recruiters scan
| Finding | Evidence | Used in |
|---|---|---|
| Recruiters decide in seconds; they see photo, headline, current or recent role and About first. | Weak: several career blogs; "5 to 10 seconds" is an unsourced estimate | A clear headline and a short, first-person About. |
| Skills act as search filters; padding dilutes focus; names should match job postings. | Weak: guides | Standard skill names, de-duplicated, five pinned first. |
| Recruiters search by job titles, tools and skills; standard titles beat invented ones. | Weak | Headline uses ordinary role words. |
| Recruiters want measurable results and scope, not duties. | Weak | `[add your number]` placeholders, never invented figures. |
| Portfolio of work is the top hiring signal for 45% of employers and candidates (NIIT 2026). | Medium: one report by a training provider | Proof Page and Featured links. |
| Claims that an AI first pass ranks profiles, or that profiles get "40x more InMails", could not be traced to LinkedIn. | Not used | Not used. |

## 2. LinkedIn "Add to profile" for certificates
Community pages and vendors document `https://www.linkedin.com/profile/add?startTask=CERTIFICATION_NAME` with `name`, `organizationName` (or `organizationId`), `issueYear`, `issueMonth`, `certUrl`, URL-encoded. LinkedIn's own help article for providers was not readable in my search, so parameter details are community-derived. **Re-check the link after release.** Nothing was found on `share-offsite` or Featured-section links, so the kit tells learners to add Featured items by hand.

## 3. GitHub: what recruiters open
- A profile README shows only from a public repository named exactly as the username, with `README.md` at the root (GitHub docs).
- Pin three to four original, documented projects (GitHub allows six); each README says what it does and how to run it, with a screenshot or live link. Avoid untouched forks and tutorial copies. Do not game the contribution graph: recruiters recognise low-signal daily commits. Sources are mostly practitioner posts plus GitHub's own guide.

## 4. Where else to be visible
| Platform | Role | Evidence |
|---|---|---|
| DEV Community | Conversation and quick audience; "build in public" posts | Weak: listicles and comparisons |
| Hashnode | Writing on a custom domain, which builds your own search presence | Weak |
| Kaggle | Visibility for data and ML work through notebooks and competitions | Weak |
| Stack Overflow, GitHub Discussions | Answering and contributing makes a name | Weak |
Advice common to the sources: pick one or two communities and contribute rather than only read. **Not found:** India-specific data on which platforms Indian recruiters use, and any evidence that writing articles leads to being hired. So the kit asks for one write-up, not a posting routine.

## 5. What this means for the build
Evidence-led, honest, short, copy-ready, with the learner in control of what is public. No prediction of hiring odds; the score measures completeness and evidence.

## Sources
- [GitHub Docs: using your profile to enhance your résumé](https://docs.github.com/en/account-and-profile/tutorials/using-your-github-profile-to-enhance-your-resume)
- GitHub profile advice: [DEV: the README that gets juniors past the recruiter scan](https://dev.to/pickuma/the-github-readme-that-gets-junior-developers-past-the-recruiter-scan-4c6a), [DEV: what recruiters look for in a GitHub profile](https://dev.to/hexshift/what-recruiters-look-for-in-a-github-profile-and-how-to-optimize-yours-j0e), [GitHub profile polish: pinned repos and READMEs](https://www.techinterview.org/post/3233474626/github-profile-engineers/), [Underdog: make your GitHub more impressive to employers](https://underdog.io/blog/how-to-make-your-github-more-impressive-to-employers)
- LinkedIn profile advice: [Workable: what your LinkedIn profile reveals to a recruiter](https://resources.workable.com/career-center/6-things-your-linkedin-profile-reveals-to-a-recruiter/), [IQ Partners: what recruiters see](https://www.iqpartners.com/blog/what-recruiters-see-when-they-look-at-your-linkedin-profile/), [LinkedIn profile optimization for engineers](https://www.techinterview.org/post/3233474625/linkedin-profile-engineers/?format=md), [Jobrise: how recruiters search LinkedIn](https://jobrise.io/en/blog/how-recruiters-search-linkedin-2026/)
- Add to profile: [addtoprofile.linkedin.com](https://addtoprofile.linkedin.com), [LinkedIn help: Add to Profile button](https://www.linkedin.com/help/linkedin/answer/53128), [URL builder (community)](https://cert.secoval.it/linkedin-add-to-profile-url-builder)
- Communities: [HackerNoon: 10 tech communities](https://hackernoon.com/10-tech-communities-every-developer-should-join-in-2025), [DEV: comparing DEV, Hashnode and Medium](https://dev.to/rb_36f3afb77d0780/comparing-developer-publishing-platforms-and-blogs-dev-community-hashnode-medium-in-plain-3796), [The CTO Club: best developer communities](https://thectoclub.com/career/best-developer-communities/)
- Hiring signals: [NIIT India Skills Gap Report 2026](https://www.niit.com/authoring/Documents/Corporate%20Governance/NIIT%20India%20Skills%20Gap%20Report%202026..pdf), [Nasscom-Indeed: skills over degrees](https://cxotoday.com/research/skills-over-degrees-nasscom-indeed-report-reveals-indias-evolving-ai-hiring-landscape/)

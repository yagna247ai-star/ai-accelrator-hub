# Resources module: standards and learning-science research

| | |
|---|---|
| Date | 2026-11-29 |
| Purpose | Evidence behind `docs/RESOURCES_MODULE_SPEC.md`. Search results only; I did not open the papers, so effect sizes are as reported by the search summaries and should be checked before being quoted outside this repo. |

## 1. Standards for learning records
- **xAPI (Experience API, IEEE 9274.1.1-2023):** records learning experiences as actor-verb-object statements in JSON, sent to a Learning Record Store; it has statement, query and state APIs. A strict LRS has no built-in reporting, so reporting is ours to build. *Used for:* the shape of `learning_events` and the export.
- **Open Badges 3.0 and 1EdTech CLR 2.0:** verifiable digital credentials in JSON-LD aligned with W3C Verifiable Credentials; the Comprehensive Learner Record wraps many achievements and is itself verifiable. The relationship between CLR and xAPI was not covered by the results. *Used for:* the P4 export target; no design change needed now.
- **IMS Caliper:** an alternative learning-analytics standard; not chosen, because xAPI fits the actor-verb-object model and is more widely documented.

## 2. Learning science
| Claim | Evidence (as reported) | Used for |
|---|---|---|
| Retrieval practice improves retention | Meta-analyses report g about 0.50 (Rowland 2014) and 0.70 (Adesope 2017) | The Revisit queue asks learners to recall first |
| Spaced practice beats massed practice | A 2021 meta-analysis reports g about 0.74; expanding vs uniform schedules differ little (g about 0.03) | A simple fixed schedule is enough; no model needed |
| Limits | Smaller effects in mathematics; retrieval without feedback can backfire | Revisit always shows the answer after the attempt |
| Reflection journals | Students improve at self-reflection, but evidence of better grades is thin or theoretical | Reflection is optional and short; we do not promise grade gains |
| Learning portfolios | Benefits are reflection and self-efficacy; implementation evidence is mostly theoretical (DCU integrative review) | Portfolio value is mainly personal and for jobs |

## 3. How people use their own notes
- Search is reactive; **resurfacing** is proactive, and most tools build only search. Learners want a "recent" home, "this day in past years", similar notes, and "what do I know about X?". Plain Markdown portability matters to developers. (Practitioner posts, weak evidence.)
- **Not found:** surveys of what learners want from a learning log, and anything on "today I learned" logs. So version 1 is small and measured.

## Sources
- [ADL: xAPI](https://adlnet.gov/projects/xapi), [xAPI specification (GitHub)](https://github.com/adlnet/xAPI-Spec/blob/1.0.2/xAPI.md), [Learning Record Store (Wikipedia)](https://en.wikipedia.org/wiki/Learning_Record_Store)
- [1EdTech CLR 2.0 implementation guide](https://www.imsglobal.org/spec/clr/v2p0/impl/), [Open Badges (Dublin Core)](https://msi.dublincore.org/standards/open-badges), [Open Badges xAPI vocabulary](https://www.imsglobal.org/sites/default/files/Badges/OBv2p0Final/xapi/index.html)
- [Learning portfolios in higher education (DCU, 2018)](https://www.dcu.ie/sites/default/files/editor/2024-10/learning-portfolios-in-higher-education-2018.pdf), [reflective journals study (ERIC EJ938108)](https://eric.ed.gov/?id=EJ938108), [retrieval and spacing review (Springer, Educational Psychology Review)](https://link.springer.com/10.1007/s10648-020-09572-8)
- Notes and resurfacing: [PKM apps need to get better at resurfacing](https://ankursethi.com/blog/pkm-apps-need-to-get-better-at-resurfacing-information/), [Resurfacing notes](https://medium.com/@viggyvig/resurfacing-notes-dc4d8e59859a), [Architecting a second brain (developers)](https://arpitbhayani.me/videos/architecting-a-second-brain-developer-productivity)

/**
 * Profile Doctor and Profile to Web Page (docs/PROFILE_TOOLS_SPEC.md). Pure rules: no database, no network, no AI.
 * Text in, structured profile out; analysis is a plain checklist; the web page is built from escaped text only.
 */

export type Work = { title: string; company: string; dates: string; bullets: string[] };
export type ProfileDoc = {
  name: string; headline: string; location: string | null; email: string | null; phone: string | null; linkedin: string | null; github: string | null;
  summary: string; sections: string[]; skills: string[]; bullets: string[]; work: Work[]; projects: { name: string; bullets: string[] }[];
  education: { institution: string; detail: string }[]; certs: string[]; raw: string; words: number;
};

const MAX_CHARS = 60_000, MIN_CHARS = 80;
export function checkProfileText(text: string): string | null {
  const t = text.trim();
  if (t.length < MIN_CHARS) return `Paste at least ${MIN_CHARS} characters of your resume or profile so there is something to check.`;
  if (t.length > MAX_CHARS) return 'That is too long. The limit is 60,000 characters; paste just the resume or profile text.';
  return null;
}

import { cleanProfileText } from './intake';

/* ───────── parsing ───────── */
type Sec = 'summary' | 'experience' | 'projects' | 'education' | 'skills' | 'certs' | 'contact' | 'other';
const HEADINGS: Record<string, Sec> = {
  summary: 'summary', about: 'summary', profile: 'summary', objective: 'summary', 'career objective': 'summary', 'professional summary': 'summary',
  experience: 'experience', 'work experience': 'experience', 'work history': 'experience', employment: 'experience', 'professional experience': 'experience', work: 'experience', internships: 'experience',
  projects: 'projects', 'academic projects': 'projects', 'personal projects': 'projects',
  education: 'education', academics: 'education', 'academic background': 'education',
  skills: 'skills', 'top skills': 'skills', 'technical skills': 'skills', 'key skills': 'skills', 'core skills': 'skills',
  certifications: 'certs', certificates: 'certs', 'licenses & certifications': 'certs', courses: 'certs',
  contact: 'contact', hobbies: 'other', interests: 'other', languages: 'other', declaration: 'other', 'personal details': 'other', 'personal information': 'other',
};
const BULLET = /^\s*[-•*–·▪●■]\s+/;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const URLISH = /(https?:\/\/|www\.)\S+/i;
const LINKEDIN = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w%.-]+\/?/i;
const GITHUB = /(?:https?:\/\/)?(?:www\.)?github\.com\/[\w-]+/i;
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const DATE_LINE = new RegExp(`^(?:${MONTH}\\s+)?(?:19|20)\\d{2}\\s*(?:-|–|—|to)\\s*(?:present|current|now|(?:${MONTH}\\s+)?(?:19|20)\\d{2})`, 'i');
const SKIP_NAME = /^(resume|curriculum vitae|cv|biodata|bio-data)$/i;
const heading = (line: string): Sec | null => { const k = line.trim().replace(/:$/, '').toLowerCase(); return k.length <= 30 ? HEADINGS[k] ?? null : null; };
const withHttps = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`).replace(/\/$/, '');
// One skill per line (LinkedIn) is kept whole; one or two lines of comma-separated skills (a resume) are split.
const splitSkills = (lines: string[]) => [...new Set(lines.flatMap(l => (lines.length <= 2 ? l.replace(BULLET, '').split(/[,;|•·]/) : [l.replace(BULLET, '')])).map(s => s.trim().replace(/\.$/, '')).filter(s => s.length >= 2 && s.length <= 40))];
const isContactLine = (l: string) => EMAIL.test(l) || URLISH.test(l) || /linkedin|github/i.test(l) || (/\d/.test(l) && l.replace(/\D/g, '').length >= 9);

export function parseProfileText(text: string): ProfileDoc {
  const cleaned = cleanProfileText(text);
  const lines = cleaned.split('\n').map(l => l.replace(/\s+$/, ''));
  const raw = cleaned.trim();
  const buckets: Record<Sec, string[]> = { summary: [], experience: [], projects: [], education: [], skills: [], certs: [], contact: [], other: [] };
  const found: Sec[] = []; const header: string[] = [];
  let cur: Sec | 'header' = 'header'; let blockEnds = false;
  for (const line of lines) {
    const h = heading(line);
    if (h) { cur = h; blockEnds = h === 'contact' || /^top skills$/i.test(line.trim()); if (!found.includes(h)) found.push(h); continue; }
    if (!line.trim()) { if (blockEnds && cur !== 'header') { cur = 'header'; blockEnds = false; } continue; } // LinkedIn's Contact and Top Skills blocks end at a blank line
    (cur === 'header' ? header : buckets[cur]).push(line.trim());
  }
  const cand = header.filter(l => !isContactLine(l) && !SKIP_NAME.test(l) && l.length <= 60);
  const name = cand[0] ?? '';
  const rest = cand.slice(1);
  const looksLocation = (l: string) => /,/.test(l) && l.split(/\s+/).length <= 5 && !/\bat\b|\|/.test(l);
  const locs = rest.filter(looksLocation);
  const location = locs[locs.length - 1] ?? null; // when two lines look like places, the last is the location and the earlier one is the headline
  const headline = rest.find(l => l !== location) ?? '';

  const email = raw.match(EMAIL)?.[0] ?? null;
  const li = raw.match(LINKEDIN)?.[0]; const gh = raw.match(GITHUB)?.[0];
  const phoneM = [...raw.matchAll(/\+?\d[\d\s().-]{8,}\d/g)].map(m => m[0].trim()).find(p => (p.startsWith('+') || p.replace(/\D/g, '').length === 10) && !/^\d{4}\s\d{4}\s\d{4}$/.test(p));

  // experience: header lines then a date line make one job; bullets and short sentences after it belong to that job
  const work: Work[] = []; let pending: string[] = []; let job: Work | null = null;
  const closeJob = (dates: string) => {
    const [a, b] = pending.length >= 2 ? [pending[0], pending[1]] : [pending[0] ?? '', ''];
    let title = '', company = '';
    if (b && /\s·\s/.test(b)) { title = a; company = b.split(/\s·\s/)[0].trim(); } // LinkedIn page: the title, then "Company · Full-time"
    else if (b) { company = a; title = b; }
    else { const m = a.split(/,\s*|\s+at\s+|\s+@\s+|\s+\|\s+/); title = m[0]?.trim() ?? ''; company = m.slice(1).join(', ').trim(); }
    job = { title, company, dates, bullets: [] }; work.push(job); pending = [];
  };
  for (const l of buckets.experience) {
    if (BULLET.test(l)) { if (!job || pending.length) { if (pending.length) closeJob(''); else { job = { title: '', company: '', dates: '', bullets: [] }; work.push(job); } } job!.bullets.push(l.replace(BULLET, '').trim()); }
    else if (DATE_LINE.test(l)) closeJob(l);
    else if (job && (job as Work).dates && !(job as Work).bullets.length && !pending.length && looksLocation(l)) continue; // the place line under a job's dates
    else if (job && !pending.length && (/[.!]$/.test(l) || l.length > 60) && job.bullets.length < 12) job.bullets.push(l);
    else pending.push(l);
  }
  if (pending.length) closeJob('');
  if (job && !(job as Work).title && !(job as Work).company && !(job as Work).bullets.length) work.pop();

  const projects: { name: string; bullets: string[] }[] = [];
  for (const l of buckets.projects) { if (BULLET.test(l)) { (projects[projects.length - 1] ?? (projects[0] = { name: '', bullets: [] })).bullets.push(l.replace(BULLET, '').trim()); } else projects.push({ name: l, bullets: [] }); }

  const education: { institution: string; detail: string }[] = [];
  for (let i = 0; i < buckets.education.length; i++) {
    const l = buckets.education[i]; const n = buckets.education[i + 1];
    if (!/[,\d]/.test(l) && n && !/[,\d]/.test(n) && !BULLET.test(n)) { education.push({ institution: l, detail: n }); i++; } else education.push({ institution: l.replace(BULLET, ''), detail: '' });
  }
  const skills = splitSkills(buckets.skills);
  const bullets = [...work.flatMap(w => w.bullets), ...projects.flatMap(p => p.bullets)];
  return {
    name, headline, location, email, phone: phoneM ?? null, linkedin: li ? withHttps(li) : null, github: gh ? withHttps(gh) : null,
    summary: buckets.summary.join(' ').trim(), sections: found.filter(s => s !== 'contact'), skills, bullets, work, projects, education,
    certs: buckets.certs.map(c => c.replace(BULLET, '')), raw, words: raw.split(/\s+/).filter(Boolean).length,
  };
}

/* ───────── analysis ───────── */
export type Finding = { id: string; severity: 'fix' | 'tip'; found: string; why: string; fix: string };
export type Check = { id: string; label: string; weight: number; earned: number };
export type TargetRole = 'data' | 'agents' | 'genai' | 'ml';
export const TARGET_ROLES: Record<TargetRole, { label: string; skills: string[] }> = {
  data: { label: 'Data Analyst', skills: ['SQL', 'Python', 'Excel', 'Power BI', 'Tableau', 'Statistics', 'Data cleaning', 'Dashboards', 'pandas'] },
  agents: { label: 'AI Agent Developer', skills: ['Python', 'LLM', 'RAG', 'LangChain', 'LangGraph', 'Prompt Engineering', 'APIs', 'Agents', 'Git'] },
  genai: { label: 'GenAI Developer', skills: ['Python', 'LLM', 'Prompt Engineering', 'RAG', 'APIs', 'Git', 'FastAPI', 'Docker'] },
  ml: { label: 'Machine Learning Engineer', skills: ['Python', 'Machine Learning', 'scikit-learn', 'pandas', 'NumPy', 'SQL', 'Statistics', 'Git'] },
};
export type Evidence = { levels: string[]; projects: string[]; tools: string[] };
export type Analysis = {
  score: number; checks: Check[]; findings: Finding[]; strengths: string[];
  evidenceGaps: { item: string; line: string }[];
  stats: { words: number; bullets: number; bulletsWithNumbers: number; skills: number };
};

const WEAK = /^(responsible for|worked on|helped( with| the)?|assisted( with| in)?|was part of|were part of|involved in|duties included|tasked with|handled)\b/i;
const STRONG = new Set(['built', 'designed', 'analysed', 'analyzed', 'led', 'reduced', 'increased', 'automated', 'developed', 'created', 'delivered', 'improved', 'implemented', 'managed', 'launched', 'cut', 'wrote', 'optimised', 'optimized', 'trained', 'deployed', 'migrated', 'organised', 'organized', 'negotiated', 'mentored', 'shipped', 'presented', 'cleaned', 'modelled', 'modeled', 'reviewed', 'sold', 'grew', 'saved']);
const goodOpener = (b: string) => { const w = b.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, '') ?? ''; return !WEAK.test(b.trim()) && (STRONG.has(w) || /(ed)$/.test(w)); };
const hasNumber = (b: string) => /\d/.test(b);
const has = (hay: string, needle: string) => hay.toLowerCase().includes(needle.toLowerCase());

export function analyzeProfile(doc: ProfileDoc, opts: { targetRole?: TargetRole; extraKeywords?: string[]; evidence?: Evidence }): Analysis {
  const raw = doc.raw; const lower = raw.toLowerCase();
  const target = opts.targetRole ? TARGET_ROLES[opts.targetRole] : null;
  const keywords = target ? [...new Set([...target.skills, ...(opts.extraKeywords ?? []).map(k => k.trim()).filter(Boolean)])] : [];
  const W = target ? { contact: 15, sections: 15, length: 10, 'weak-openers': 15, numbers: 15, skills: 10, sensitive: 10, keywords: 10 } : { contact: 17, sections: 17, length: 11, 'weak-openers': 17, numbers: 17, skills: 11, sensitive: 10, keywords: 0 };
  const findings: Finding[] = []; const strengths: string[] = []; const checks: Check[] = [];
  const add = (id: keyof typeof W, label: string, ratio: number, f?: Omit<Finding, 'id'>, good?: string) => {
    if (!W[id]) return; const r = Math.max(0, Math.min(1, ratio));
    checks.push({ id, label, weight: W[id], earned: Math.round(W[id] * r * 100) / 100 });
    if (r < 1 && f) findings.push({ id, ...f }); else if (r >= 1 && good) strengths.push(good);
  };

  // contact and links
  const contact: [string, boolean][] = [['email', !!doc.email], ['phone', !!doc.phone], ['LinkedIn link', !!doc.linkedin], ['GitHub link', !!doc.github]];
  const missingContact = contact.filter(([, ok]) => !ok).map(([n]) => n);
  add('contact', 'Contact and links', contact.filter(([, ok]) => ok).length / 4, { severity: 'fix', found: `Missing: ${missingContact.join(', ')}.`, why: 'Recruiters need a way to reach you and a place to see your work; a missing link is a missed click.', fix: 'Put email, phone, your LinkedIn link and your GitHub link on the first lines.' }, 'Email, phone and profile links are all there.');

  // sections
  const want: [string, boolean][] = [['a summary', doc.sections.includes('summary')], ['experience or projects', doc.sections.includes('experience') || doc.sections.includes('projects')], ['education', doc.sections.includes('education')], ['skills', doc.sections.includes('skills')]];
  const missingSec = want.filter(([, ok]) => !ok).map(([n]) => n);
  add('sections', 'Standard sections', want.filter(([, ok]) => ok).length / 4, { severity: 'fix', found: `No heading found for ${missingSec.join(', ')}.`, why: 'Screening software and recruiters look for ordinary headings such as Summary, Experience, Education and Skills.', fix: `Add clear headings for ${missingSec.join(', ')}. Avoid creative heading names.` }, 'All the standard sections are present.');

  // length
  const w = doc.words; const lenRatio = w >= 150 && w <= 900 ? 1 : w >= 100 && w < 150 || w > 900 && w <= 1300 ? 0.5 : 0;
  add('length', 'Sensible length', lenRatio, { severity: 'tip', found: `About ${w} words.`, why: 'Too short gives little to judge; too long is skimmed.', fix: w < 150 ? 'Add your strongest projects and results, with the tools used.' : 'Trim to the most relevant work, about one to two pages.' }, 'The length is about right.');

  // bullets
  const bl = doc.bullets; const weak = bl.filter(b => WEAK.test(b.trim())); const good = bl.filter(goodOpener);
  add('weak-openers', 'Action verbs, no weak openers', bl.length ? good.length / bl.length : 0,
    { severity: 'fix', found: bl.length ? `${weak.length} of ${bl.length} bullets start weakly${weak[0] ? `, for example "${weak[0].slice(0, 60)}"` : ''}.` : 'No bullet points found under experience or projects.', why: 'Opening with what you did ("Built", "Cut", "Analysed") shows ownership; "responsible for" only lists duties.', fix: 'Start each bullet with a verb for what you did, then what changed.' }, 'Bullets start with strong action verbs.');
  const withNum = bl.filter(hasNumber);
  add('numbers', 'Results with numbers', bl.length ? Math.min(1, withNum.length / bl.length / 0.4) : 0,
    { severity: 'fix', found: bl.length ? `${withNum.length} of ${bl.length} bullets include a number.` : 'There are no bullets to carry numbers.', why: 'A number (hours saved, rows analysed, users reached) turns a duty into a result a recruiter can weigh.', fix: 'Add a real figure to at least 4 in 10 bullets. If you do not have one, estimate honestly and say "about".' }, 'Many bullets carry numbers.');

  // skills
  const n = new Set(doc.skills.map(s => s.toLowerCase())).size;
  add('skills', 'Skills list', n >= 8 && n <= 30 ? 1 : n >= 4 && n < 8 || n > 30 ? 0.5 : 0, { severity: 'tip', found: `${n} skills listed.`, why: 'Skills act as search words; too few are missed, a very long list loses focus.', fix: n < 8 ? 'List the tools you have really used, 8 to 20 of them, with standard names.' : 'Keep the 20 to 30 most relevant skills.' }, 'The skills list is the right size.');

  // sensitive details
  const sens: string[] = [];
  if (/\b(?<![+\d])\d{4}\s\d{4}\s\d{4}\b/.test(raw) || /aadhaar|aadhar/i.test(raw)) sens.push('an Aadhaar-like number');
  if (/date of birth|\bd\.?o\.?b\b/i.test(raw)) sens.push('date of birth');
  if (/marital status/i.test(raw)) sens.push('marital status');
  if (/\breligion\b/i.test(raw)) sens.push('religion');
  if (/father'?s name|mother'?s name/i.test(raw)) sens.push('parents\' names');
  add('sensitive', 'No sensitive extras', sens.length ? 0 : 1, { severity: 'fix', found: `Contains ${sens.join(', ')}.`, why: 'These add identity-theft risk and invite bias, and employers do not need them to shortlist you.', fix: 'Remove them. Give them only if an employer asks later.' }, 'No sensitive personal details.');

  // target role keywords
  if (target) {
    const missing = keywords.filter(k => !has(lower, k));
    add('keywords', `Keywords for ${target.label}`, (keywords.length - missing.length) / keywords.length, { severity: 'fix', found: `Not found in your text: ${missing.join(', ')}.`, why: 'Recruiters search by tools and skills; a skill you have but did not write is invisible.', fix: 'Add each one you have really used, ideally inside a bullet that shows how.' }, `You cover the common ${target.label} keywords.`);
  }

  // evidence gaps
  const ev = opts.evidence; const evidenceGaps: Analysis['evidenceGaps'] = [];
  if (ev) {
    for (const l of ev.levels) { const t = l.includes(':') ? l.split(':').slice(1).join(':').trim() : l; if (t && !has(lower, t)) evidenceGaps.push({ item: l, line: `Completed "${t}" in the AI Accelerator Hub programme, with the work reviewed.` }); }
    for (const p of ev.projects) if (p && !has(lower, p)) evidenceGaps.push({ item: p, line: `${p}: [one line on what it does and the result, with a number].` });
    for (const t of ev.tools) if (t && !has(lower, t)) evidenceGaps.push({ item: t, line: `Add "${t}" to your skills, and to a bullet showing where you used it.` });
  }
  const score = Math.round(checks.reduce((s, c) => s + c.earned, 0));
  return { score, checks, findings, strengths, evidenceGaps, stats: { words: w, bullets: bl.length, bulletsWithNumbers: withNum.length, skills: n } };
}

/* ───────── resume vs LinkedIn ───────── */
export function compareProfiles(resume: ProfileDoc, linkedin: ProfileDoc) {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const only = (a: string[], b: string[]) => { const set = new Set(b.map(norm)); return [...new Set(a.filter(x => x && !set.has(norm(x))))]; };
  const co = (d: ProfileDoc) => d.work.map(w => w.company).filter(Boolean); const ti = (d: ProfileDoc) => d.work.map(w => w.title).filter(Boolean);
  return {
    companiesOnlyInResume: only(co(resume), co(linkedin)), companiesOnlyInLinkedin: only(co(linkedin), co(resume)),
    titlesOnlyInResume: only(ti(resume), ti(linkedin)), titlesOnlyInLinkedin: only(ti(linkedin), ti(resume)),
    skillsOnlyInResume: only(resume.skills, linkedin.skills), skillsOnlyInLinkedin: only(linkedin.skills, resume.skills),
  };
}

/* ───────── JSON Resume ───────── */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function isoStart(dates: string): string | undefined {
  const m = dates.match(new RegExp(`^(?:(${MONTH})\\s+)?((?:19|20)\\d{2})`, 'i')); if (!m) return undefined;
  const mi = m[1] ? MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1 : 0; return mi ? `${m[2]}-${String(mi).padStart(2, '0')}` : m[2];
}
export type JsonResume = {
  basics: { name: string; label: string; email: string; phone: string; summary: string; location: { city: string }; profiles: { network: string; url: string }[] };
  work: { name: string; position: string; startDate?: string; summary: string; highlights: string[] }[];
  education: { institution: string; area: string }[]; skills: { name: string; keywords: string[] }[]; projects: { name: string; highlights: string[] }[];
};
export function toJsonResume(d: ProfileDoc): JsonResume {
  const profiles = [d.linkedin ? { network: 'LinkedIn', url: d.linkedin } : null, d.github ? { network: 'GitHub', url: d.github } : null].filter((x): x is { network: string; url: string } => !!x);
  return {
    basics: { name: d.name || 'Your name', label: d.headline, email: d.email ?? '', phone: d.phone ?? '', summary: d.summary, location: { city: d.location ?? '' }, profiles },
    work: d.work.map(w => ({ name: w.company, position: w.title, startDate: isoStart(w.dates), summary: w.dates, highlights: w.bullets })),
    education: d.education.map(e => ({ institution: e.institution, area: e.detail })),
    skills: d.skills.length ? [{ name: 'Skills', keywords: d.skills }] : [],
    projects: d.projects.filter(p => p.name || p.bullets.length).map(p => ({ name: p.name, highlights: p.bullets })),
  };
}

/* ───────── web page ───────── */
export const THEMES = ['clean', 'spotlight', 'compact'] as const;
export type Theme = (typeof THEMES)[number];

/** Escape, then defang anything that still looks like script or an event handler, so even a misread cannot run. */
const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  .replace(/javascript:/gi, 'javascript&#58;').replace(/(\s)(on[a-z]+)(\s*=)/gi, '$1$2&#61;');
const safeHref = (u: string): string | null => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'mailto:' ? x.href : null; } catch { return null; } };

const CSS: Record<Theme, string> = {
  clean: 'body{font:16px/1.55 Georgia,serif;color:#1f2937;max-width:760px;margin:40px auto;padding:0 20px}h1{margin:0;font-size:32px}h2{font-size:15px;letter-spacing:.08em;text-transform:uppercase;border-bottom:1px solid #d1d5db;padding-bottom:4px;margin-top:28px}a{color:#1d4ed8}.label{color:#4b5563;margin:2px 0 10px}ul{padding-left:20px}.chips span{display:inline-block;margin:2px 6px 2px 0}',
  spotlight: 'body{font:16px/1.6 system-ui,sans-serif;color:#111827;max-width:820px;margin:0 auto;padding:0 20px 40px;background:#fff}header{background:linear-gradient(135deg,#1e3a8a,#2563eb);color:#fff;margin:0 -20px;padding:36px 28px;border-radius:0 0 18px 18px}header a{color:#bfdbfe}h1{margin:0;font-size:34px}.label{font-size:19px;margin:6px 0 10px;color:#dbeafe}h2{font-size:14px;letter-spacing:.1em;text-transform:uppercase;color:#1e3a8a;margin-top:30px}.stats{display:flex;gap:12px;margin:18px 0;flex-wrap:wrap}.stats div{flex:1 1 120px;background:#eff6ff;border-radius:12px;padding:12px;text-align:center}.stats b{display:block;font-size:24px;color:#1e3a8a}.chips span{display:inline-block;background:#dbeafe;color:#1e3a8a;border-radius:999px;padding:3px 12px;margin:3px 6px 3px 0;font-size:14px}a{color:#1d4ed8}ul{padding-left:20px}',
  compact: 'body{font:14px/1.45 system-ui,sans-serif;color:#111;max-width:720px;margin:20px auto;padding:0 16px}h1{margin:0;font-size:24px}h2{font-size:12px;letter-spacing:.1em;text-transform:uppercase;margin:16px 0 4px;color:#374151}.label{margin:0 0 6px;color:#374151}ul{margin:4px 0;padding-left:18px}a{color:#1d4ed8}.chips span{display:inline-block;margin:0 8px 0 0}',
};

export function renderResumeSite(r: JsonResume, theme: Theme): string {
  const t: Theme = (THEMES as readonly string[]).includes(theme) ? theme : 'clean';
  const b = r.basics; const name = b.name || 'Your name';
  const links = [...b.profiles.map(p => ({ text: p.network, href: safeHref(p.url) })), b.email ? { text: b.email, href: safeHref(`mailto:${b.email}`) } : null].filter((x): x is { text: string; href: string | null } => !!x)
    .map(l => (l.href ? `<a href="${esc(l.href)}" rel="noopener noreferrer nofollow">${esc(l.text)}</a>` : esc(l.text)));
  const list = (items: string[]) => (items.length ? `<ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '');
  const sections = [
    b.summary ? `<section><h2>Summary</h2><p>${esc(b.summary)}</p></section>` : '',
    r.skills.length ? `<section><h2>Skills</h2><div class="chips">${r.skills.flatMap(s => s.keywords).map(k => `<span>${esc(k)}</span>`).join('')}</div></section>` : '',
    r.work.length ? `<section><h2>Experience</h2>${r.work.map(w => `<div><b>${esc(w.position || w.name)}</b>${w.position && w.name ? `, ${esc(w.name)}` : ''}${w.summary ? ` <small>· ${esc(w.summary)}</small>` : ''}${list(w.highlights)}</div>`).join('')}</section>` : '',
    r.projects.length ? `<section><h2>Projects</h2>${r.projects.map(p => `<div><b>${esc(p.name)}</b>${list(p.highlights)}</div>`).join('')}</section>` : '',
    r.education.length ? `<section><h2>Education</h2>${list(r.education.map(e => [e.institution, e.area].filter(Boolean).join(': ')))}</section>` : '',
  ].join('');
  const stats = t === 'spotlight' ? `<div class="stats"><div><b>${r.work.length}</b>roles</div><div><b>${r.projects.length}</b>projects</div><div><b>${r.skills.flatMap(s => s.keywords).length}</b>skills</div></div>` : '';
  const head = `<h1>${esc(name)}</h1>${b.label ? `<p class="label">${esc(b.label)}</p>` : ''}${b.location.city ? `<div>${esc(b.location.city)}</div>` : ''}<div>${links.join(' · ')}</div>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>${esc(name)}: Resume</title>
<style>${CSS[t]}@media print{a{color:inherit;text-decoration:none}body{margin:0;max-width:none}header{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head>
<body>${t === 'spotlight' ? `<header>${head}</header>${stats}` : `<header>${head}</header>`}${sections}</body></html>`;
}

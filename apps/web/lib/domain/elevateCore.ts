/**
 * Skill Elevation Kit (docs/SKILL_ELEVATION_SPEC.md): pure rules, no database.
 * Everything is written from evidence the platform recorded. Anything it cannot know is a placeholder, never an invention.
 */

export type EvidenceLevel = { idx: number; title: string; verdict: string; review: 'mentor' | 'rubric'; score: number | null; approvedAt: string };
export type EvidenceProject = { title: string; problem: string; solution: string; tech: string[]; repoUrl: string | null; liveUrl: string | null };
export type Evidence = {
  name: string; track: string; xp: number; skills: string[];
  levels: EvidenceLevel[]; projects: EvidenceProject[]; badges: string[];
  links: { github: string | null; linkedin: string | null; dev: string | null; kaggle: string | null; blog: string | null };
  proofPageUrl: string | null;
};

const ROLE: Record<string, string> = { data: 'Data Analyst', agents: 'AI Agent Developer', genai: 'GenAI Developer', ml: 'Machine Learning Engineer' };
const roleOf = (track: string) => ROLE[track] ?? 'AI and Data Practitioner';
const CANON: Record<string, string> = { python: 'Python', sql: 'SQL', 'power bi': 'Power BI', powerbi: 'Power BI', pandas: 'pandas', excel: 'Excel', tableau: 'Tableau', git: 'Git', github: 'GitHub', javascript: 'JavaScript', typescript: 'TypeScript', react: 'React', 'machine learning': 'Machine Learning', llm: 'LLM', rag: 'RAG', api: 'API', apis: 'APIs', numpy: 'NumPy', 'scikit-learn': 'scikit-learn', postgresql: 'PostgreSQL', mysql: 'MySQL', langchain: 'LangChain', prompt: 'Prompt Engineering', 'prompt engineering': 'Prompt Engineering' };
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Standard names, no duplicates (any case), at most 50. */
export function cleanSkills(raw: string[]): string[] {
  const seen = new Set<string>(); const out: string[] = [];
  for (const r of raw) {
    const t = oneLine(r); if (!t) continue;
    const k = t.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    out.push(CANON[k] ?? (t === t.toLowerCase() ? t.charAt(0).toUpperCase() + t.slice(1) : t));
  }
  return out.slice(0, 50);
}

export function linkedinSkills(ev: Evidence): { all: string[]; pinned: string[] } {
  const fromProjects = ev.projects.flatMap(p => p.tech);
  const all = cleanSkills([...fromProjects, ...ev.skills]); // skills used in real projects come first
  return { all, pinned: all.slice(0, 5) };
}

export function linkedinHeadline(ev: Evidence): string {
  const role = roleOf(ev.track); const skills = linkedinSkills(ev).all;
  const n = ev.projects.length; const mentor = ev.levels.some(l => l.review === 'mentor');
  for (let k = Math.min(3, skills.length); k >= 0; k--) {
    const parts = [ev.levels.length || n ? role : `${role} in training`];
    if (k) parts.push(skills.slice(0, k).join(', '));
    parts.push(n ? `${n} hands-on project${n === 1 ? '' : 's'} with code on GitHub${mentor ? ', mentor-reviewed' : ''}` : 'Building my first projects');
    const h = parts.join(' | ');
    if (h.length <= 220) return h;
  }
  return clip(`${role} | Building my first projects`, 220);
}

export function projectBullets(p: EvidenceProject): string[] {
  const out = [`Solved: ${clip(oneLine(p.problem), 160)}`, `Built: ${clip(oneLine(p.solution), 200)}${p.tech.length ? ` using ${p.tech.slice(0, 6).join(', ')}` : ''}`];
  if (p.repoUrl) out.push(`Code and README: ${p.repoUrl}`); else if (p.liveUrl) out.push(`Live demo: ${p.liveUrl}`);
  return out;
}

export function linkedinAbout(ev: Evidence): string {
  const role = roleOf(ev.track); const skills = linkedinSkills(ev).all;
  const mentor = ev.levels.filter(l => l.review === 'mentor').length;
  const built = ev.projects.slice(0, 4).map(p => `• ${p.title}: ${clip(oneLine(p.problem), 160)} ${clip(oneLine(p.solution), 200)} Result: [add your number].`).join('\n');
  const parts = [
    `I'm ${ev.name}, a ${role.toLowerCase()} who learns by building real projects. [Add one line about your background or what you want to do next.]`,
    built ? `What I've built (replace each [add your number] with a real result, such as hours saved, rows analysed or people reached)\n${built}` : `What I'm building\nMy first projects are in progress. [Add what you are building and why.]`,
    skills.length ? `What I work with\n${skills.slice(0, 12).join(', ')}.` : '',
    ev.levels.length ? `How my work has been checked\nI have completed ${ev.levels.length} level${ev.levels.length === 1 ? '' : 's'} of the AI Accelerator Hub programme${mentor ? `, ${mentor} reviewed by a mentor` : ''}, and my code is on GitHub.` : '',
    `Open to: [internships / jobs / freelance: choose]. See my work: ${ev.proofPageUrl ?? '[add your Proof Page link]'}`,
  ].filter(Boolean);
  return clip(parts.join('\n\n'), 2600);
}

export function addCertificationUrl(c: { name: string; year: number; month: number; credentialUrl?: string | null }): string {
  const q = new URLSearchParams({ startTask: 'CERTIFICATION_NAME', name: c.name, organizationName: 'AI Accelerator Hub', issueYear: String(c.year), issueMonth: String(c.month) });
  if (c.credentialUrl) q.set('certUrl', c.credentialUrl);
  return `https://www.linkedin.com/profile/add?${q.toString()}`;
}

export function githubProfileReadme(ev: Evidence): { repoName: string | null; readme: string; pin: string[] } {
  const user = ev.links.github?.trim() || null;
  const withRepo = ev.projects.filter(p => p.repoUrl).slice(0, 4);
  const built = withRepo.map(p => `- [${p.title}](${p.repoUrl}): ${clip(oneLine(p.solution), 120)}`).join('\n');
  const readme = [
    `# Hi, I'm ${ev.name}`,
    `${roleOf(ev.track)} learning in public. [Add one line about what you are working towards.]`,
    built ? `## What I've built\n${built}` : `## What I'm building\n[Add your first project here once it has a README.]`,
    linkedinSkills(ev).all.length ? `## Tools I use\n${linkedinSkills(ev).all.slice(0, 10).join(', ')}` : '',
    `## Find me\n- LinkedIn: ${ev.links.linkedin ?? '[add your link]'}\n- Portfolio: ${ev.proofPageUrl ?? '[add your Proof Page link]'}`,
  ].filter(Boolean).join('\n\n');
  return { repoName: user, readme, pin: withRepo.map(p => p.title) };
}

export type PlatformStep = { platform: string; why: string; firstAction: string; url: string };
export function platformPlan(track: string): PlatformStep[] {
  const plan: PlatformStep[] = [
    { platform: 'LinkedIn', why: 'Where recruiters and managers search and look first.', firstAction: 'Create your profile, paste the headline and About from this kit, and add your best two projects to Featured.', url: 'https://www.linkedin.com/' },
    { platform: 'GitHub', why: 'Where hiring managers open your code and README files.', firstAction: 'Create a repository named exactly like your username with the short README from this kit, and pin your best three projects.', url: 'https://github.com/signup' },
    { platform: 'DEV Community', why: 'A friendly place to write up what you built and meet other developers. Hashnode works too if you want your own domain.', firstAction: 'Write one post about a project you finished: the problem, what you built, what you learned, with the GitHub link.', url: 'https://dev.to/' },
  ];
  plan.push(track === 'data' || track === 'ml'
    ? { platform: 'Kaggle', why: 'Shows data and machine learning work through notebooks and competitions.', firstAction: 'Publish one notebook with a clear title, a short write-up and your result.', url: 'https://www.kaggle.com/' }
    : { platform: 'Stack Overflow or GitHub Discussions', why: 'Helping others in public makes your name known.', firstAction: 'Answer one question you can answer well, or help on a discussion in a tool you use.', url: 'https://stackoverflow.com/' });
  return plan;
}

export function postTemplate(p: EvidenceProject, platform: 'linkedin' | 'dev'): string {
  const link = p.repoUrl ?? p.liveUrl ?? '[add your link]';
  const body = `I built ${p.title}.\n\nThe problem: ${oneLine(p.problem)}\nWhat I made: ${oneLine(p.solution)}${p.tech.length ? `\nBuilt with: ${p.tech.join(', ')}` : ''}\nWhat I learned: [add one honest lesson]\nResult: [add your number]\n\nCode: ${link}`;
  return platform === 'dev' ? `# ${p.title}: what I built and what I learned\n\n${body}` : `${body}\n\nFeedback welcome. #learninginpublic`;
}

export type ScoreItem = { id: string; label: string; weight: number; done: boolean; verified: boolean; fix: string };

/** A completeness-and-evidence checklist, not a prediction of hiring. */
export function visibilityScore(ev: Evidence, s: { published: boolean; headline: string }): { score: number; items: ScoreItem[] } {
  const skills = cleanSkills(ev.skills).length;
  const items: ScoreItem[] = [
    { id: 'published', label: 'Proof Page published', weight: 15, done: s.published, verified: true, fix: 'Review the page, tick the consent box and publish it.' },
    { id: 'levels', label: 'At least one approved level', weight: 15, done: ev.levels.length >= 1, verified: true, fix: 'Complete and submit a level so it can be reviewed.' },
    { id: 'repos', label: 'Two or more projects with a code link', weight: 20, done: ev.projects.filter(p => p.repoUrl).length >= 2, verified: true, fix: 'Add a GitHub link to your projects in the showcase.' },
    { id: 'mentor', label: 'Work reviewed by a mentor', weight: 10, done: ev.levels.some(l => l.review === 'mentor'), verified: true, fix: 'Submit a level for mentor review.' },
    { id: 'github', label: 'GitHub username saved', weight: 10, done: !!ev.links.github, verified: true, fix: 'Create a GitHub account (see the GitHub guide) and save your username.' },
    { id: 'linkedin', label: 'LinkedIn link saved', weight: 10, done: !!ev.links.linkedin, verified: false, fix: 'Create your LinkedIn profile with this kit and paste its link.' },
    { id: 'skills', label: 'Eight or more skills listed', weight: 5, done: skills >= 8, verified: false, fix: 'Add the tools you used to your talent profile.' },
    { id: 'headline', label: 'A clear headline (40+ characters)', weight: 5, done: s.headline.trim().length >= 40, verified: false, fix: 'Use the headline from this kit and edit it to be true for you.' },
    { id: 'community', label: 'A write-up, notebook or blog link saved', weight: 10, done: !!(ev.links.dev || ev.links.kaggle || ev.links.blog), verified: false, fix: 'Write one post about a project on DEV Community or Hashnode and save the link.' },
  ];
  return { score: items.reduce((n, i) => n + (i.done ? i.weight : 0), 0), items };
}

export type LinkKind = 'linkedin' | 'dev' | 'kaggle' | 'blog';
const HOSTS: Record<LinkKind, (h: string, path: string) => boolean> = {
  linkedin: (h, p) => (h === 'linkedin.com' || h.endsWith('.linkedin.com')) && p.startsWith('/in/'),
  dev: (h) => h === 'dev.to' || h === 'www.dev.to' || h === 'hashnode.com' || h === 'www.hashnode.com' || h.endsWith('.hashnode.dev'),
  kaggle: (h) => h === 'kaggle.com' || h === 'www.kaggle.com',
  blog: () => true,
};
/** Only https links on the expected site. Empty clears the link. */
export function validateLink(kind: LinkKind, raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const v = raw.trim();
  if (!v) return { ok: true, url: '' };
  if (v.length > 300) return { ok: false, error: 'That link is too long.' };
  let u: URL; try { u = new URL(v); } catch { return { ok: false, error: 'Enter a full link starting with https://' }; }
  if (u.protocol !== 'https:') return { ok: false, error: 'The link must start with https://' };
  if (!HOSTS[kind](u.hostname.toLowerCase(), u.pathname)) return { ok: false, error: kind === 'linkedin' ? 'Use your LinkedIn profile link (linkedin.com/in/…).' : kind === 'dev' ? 'Use a link on dev.to or hashnode.' : kind === 'kaggle' ? 'Use a link on kaggle.com.' : 'Enter a valid link.' };
  return { ok: true, url: v };
}

const RESERVED = new Set(['admin', 'api', 'p', 'www', 'settings', 'login', 'register', 'about', 'help', 'support', 'root', 'null', 'undefined', 'aihub', 'privacy', 'terms', 'me', 'new']);
/** A public address from the name: lowercase letters, digits, hyphens, 3 to 30 characters, unique, never reserved. */
export function makeHandle(name: string, taken: ReadonlySet<string>): string {
  let base = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');
  if (base.length < 3) { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; base = `learner-${h.toString(36)}`.slice(0, 30); }
  if (RESERVED.has(base)) base = `${base}-learner`.slice(0, 30);
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) { const suf = `-${n}`; const c = `${base.slice(0, 30 - suf.length)}${suf}`; if (!taken.has(c)) return c; }
  return `${base.slice(0, 20)}-${Date.now().toString(36)}`.slice(0, 30);
}

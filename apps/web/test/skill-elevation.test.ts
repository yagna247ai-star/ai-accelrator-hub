// docs/SKILL_ELEVATION_SPEC.md: pure rules (no database).
import { describe, it, expect } from 'vitest';
import { linkedinHeadline, linkedinAbout, linkedinSkills, projectBullets, addCertificationUrl, githubProfileReadme, platformPlan, visibilityScore, validateLink, makeHandle, type Evidence } from '@/lib/domain/elevateCore';

const ev = (o: Partial<Evidence> = {}): Evidence => ({
  name: 'Roopa Manidi', track: 'data', xp: 640, skills: ['python', 'SQL', 'Python', 'Power BI', 'pandas', 'Excel', 'Data cleaning', 'Dashboards', 'Tableau'],
  levels: [{ idx: 1, title: 'Data Foundations', verdict: 'approved', review: 'mentor', score: 86, approvedAt: '2026-10-02' }, { idx: 2, title: 'SQL for Analysis', verdict: 'approved', review: 'rubric', score: 78, approvedAt: '2026-10-20' }],
  projects: [{ title: 'Retail Sales Dashboard', problem: 'Store managers could not see weekly sales by category.', solution: 'A Power BI dashboard fed by cleaned SQL tables.', tech: ['SQL', 'Power BI'], repoUrl: 'https://github.com/roopa/retail-dashboard', liveUrl: null }, { title: 'Churn Notebook', problem: 'Which customers leave?', solution: 'A logistic regression baseline.', tech: ['Python', 'pandas'], repoUrl: 'https://github.com/roopa/churn', liveUrl: null }],
  badges: ['First Build'], links: { github: 'roopa', linkedin: null, dev: null, kaggle: null, blog: null }, proofPageUrl: null, ...o,
});

describe('skill elevation rules', () => {
  it('AC-1: the headline is short, evidence-only and never invents an employer or number', () => {
    const h = linkedinHeadline(ev());
    expect(h.length).toBeLessThanOrEqual(220);
    expect(h).toMatch(/Data/i); expect(h).toMatch(/Python/); expect(h).toMatch(/2 (hands-on )?projects?/i);
    expect(h).not.toMatch(/\bat\b .*(Google|Microsoft|Amazon)/i);
    expect(linkedinHeadline(ev({ projects: [], levels: [], skills: [] })).length).toBeGreaterThan(0);
    expect(linkedinHeadline(ev({ skills: Array.from({ length: 60 }, (_, i) => `Skill${i}`) })).length).toBeLessThanOrEqual(220);
  });

  it('AC-2: the About text is first person, within the limit, and marks missing numbers', () => {
    const a = linkedinAbout(ev());
    expect(a.length).toBeLessThanOrEqual(2600);
    expect(a).toMatch(/\bI\b/);
    expect(a).toContain('[add your number]');
    expect(a).toContain('Retail Sales Dashboard');
    expect(a).not.toMatch(/\d+%/); // no invented percentages
  });

  it('AC-3: skills are de-duplicated with standard casing, capped at 50, and five are pinned', () => {
    const s = linkedinSkills(ev());
    expect(s.all.filter(x => x.toLowerCase() === 'python')).toHaveLength(1);
    expect(s.all).toContain('SQL');
    expect(s.pinned).toHaveLength(5);
    expect(linkedinSkills(ev({ skills: Array.from({ length: 80 }, (_, i) => `Tool${i}`) })).all).toHaveLength(50);
  });

  it('project bullets are two or three plain lines from the project', () => {
    const b = projectBullets(ev().projects[0]);
    expect(b.length).toBeGreaterThanOrEqual(2); expect(b.length).toBeLessThanOrEqual(3);
    expect(b.join(' ')).toMatch(/Power BI/);
  });

  it('AC-4: the Add to LinkedIn link is a pre-filled certification with an encoded credential link', () => {
    const u = new URL(addCertificationUrl({ name: 'AI Accelerator Hub: Level 2 SQL for Analysis', year: 2026, month: 10, credentialUrl: 'https://aiachub.example/p/roopa-manidi?x=1&y=2' }));
    expect(u.origin + u.pathname).toBe('https://www.linkedin.com/profile/add');
    expect(u.searchParams.get('startTask')).toBe('CERTIFICATION_NAME');
    expect(u.searchParams.get('organizationName')).toBe('AI Accelerator Hub');
    expect(u.searchParams.get('certUrl')).toBe('https://aiachub.example/p/roopa-manidi?x=1&y=2');
    expect(u.searchParams.get('issueYear')).toBe('2026'); expect(u.searchParams.get('issueMonth')).toBe('10');
  });

  it('AC-5: the GitHub profile README is short, names the repo, and pins three or four projects', () => {
    const r = githubProfileReadme(ev());
    expect(r.repoName).toBe('roopa');
    expect(r.readme.length).toBeLessThan(1800);
    expect(r.readme).toContain('Retail Sales Dashboard');
    expect(r.pin.length).toBeGreaterThanOrEqual(2); expect(r.pin.length).toBeLessThanOrEqual(4);
    expect(githubProfileReadme(ev({ links: { github: null, linkedin: null, dev: null, kaggle: null, blog: null } })).repoName).toBeNull();
  });

  it('AC-6: the platform plan starts with LinkedIn and GitHub; data tracks add Kaggle; every item has a first action', () => {
    const p = platformPlan('data');
    expect(p.slice(0, 2).map(x => x.platform)).toEqual(['LinkedIn', 'GitHub']);
    expect(p.map(x => x.platform)).toContain('Kaggle');
    expect(platformPlan('agents').map(x => x.platform)).not.toContain('Kaggle');
    expect(p.every(x => x.firstAction.length > 10)).toBe(true);
  });

  it('AC-7: the visibility score uses the agreed weights and labels each item', () => {
    const empty = visibilityScore(ev({ levels: [], projects: [], skills: [], links: { github: null, linkedin: null, dev: null, kaggle: null, blog: null } }), { published: false, headline: '' });
    expect(empty.score).toBe(0);
    const full = visibilityScore(ev({ links: { github: 'roopa', linkedin: 'https://www.linkedin.com/in/roopa', dev: 'https://dev.to/roopa', kaggle: null, blog: null } }), { published: true, headline: 'Data analyst building SQL and Power BI dashboards' });
    expect(full.score).toBe(100);
    expect(full.items.reduce((n, i) => n + i.weight, 0)).toBe(100);
    expect(full.items.find(i => i.id === 'published')?.verified).toBe(true);
    expect(full.items.find(i => i.id === 'linkedin')?.verified).toBe(false);
    const part = visibilityScore(ev(), { published: false, headline: '' });
    expect(part.score).toBe(15 + 20 + 10 + 10 + 5);   // levels, 2 repos, mentor-reviewed, github, 8 skills
    expect(part.items.filter(i => !i.done).every(i => i.fix.length > 5)).toBe(true);
  });

  it('AC-8: links must be https and on the expected site', () => {
    expect(validateLink('linkedin', 'https://www.linkedin.com/in/roopa-manidi/')).toEqual({ ok: true, url: 'https://www.linkedin.com/in/roopa-manidi/' });
    expect(validateLink('linkedin', 'https://evil.com/in/x').ok).toBe(false);
    expect(validateLink('linkedin', 'javascript:alert(1)').ok).toBe(false);
    expect(validateLink('linkedin', 'http://www.linkedin.com/in/x').ok).toBe(false);
    expect(validateLink('dev', 'https://dev.to/roopa').ok).toBe(true);
    expect(validateLink('dev', 'https://hashnode.com/@roopa').ok).toBe(true);
    expect(validateLink('kaggle', 'https://www.kaggle.com/roopa').ok).toBe(true);
    expect(validateLink('blog', 'https://roopa.example.com/posts').ok).toBe(true);
    expect(validateLink('blog', 'ftp://roopa.example.com').ok).toBe(false);
    expect(validateLink('linkedin', '').ok).toBe(true); // empty clears it
  });

  it('AC-9: handles are lowercase, 3 to 30 characters, unique and not reserved', () => {
    expect(makeHandle('Roopa Manidi', new Set())).toBe('roopa-manidi');
    expect(makeHandle('Roopa Manidi', new Set(['roopa-manidi']))).toBe('roopa-manidi-2');
    expect(makeHandle('Roopa Manidi', new Set(['roopa-manidi', 'roopa-manidi-2']))).toBe('roopa-manidi-3');
    expect(makeHandle('Ó  Zoë!!', new Set())).toMatch(/^[a-z0-9-]{3,30}$/);
    expect(makeHandle('Admin', new Set())).not.toBe('admin');
    expect(makeHandle('x'.repeat(80), new Set()).length).toBeLessThanOrEqual(30);
    expect(makeHandle('??', new Set())).toMatch(/^learner-[a-z0-9]+$/);
  });
});

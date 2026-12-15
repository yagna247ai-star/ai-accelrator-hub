// docs/PROFILE_TOOLS_SPEC.md: pure rules (no database).
import { describe, it, expect } from 'vitest';
import { parseProfileText, analyzeProfile, compareProfiles, toJsonResume, renderResumeSite, checkProfileText, THEMES } from '@/lib/tools/profileCore';

const RESUME = `Roopa Manidi
Hyderabad, India
roopa@example.com | +91 98765 43210 | https://www.linkedin.com/in/roopa-manidi | https://github.com/roopa

Summary
Analyst who learns by building dashboards and SQL reports.

Experience
Business Analyst, Acme Retail
Jan 2021 - Present
- Built a Power BI dashboard that cut weekly reporting time by 6 hours
- Responsible for sales reports
- Analysed 2 million rows of sales data using SQL and Python

Projects
Retail Sales Dashboard
- Designed a SQL model and Power BI report for store managers

Education
B.Com, Osmania University, 2019

Skills
Python, SQL, Power BI, Excel, pandas, Data cleaning, Dashboards, Tableau`;

const LINKEDIN = `Contact
roopa@example.com
www.linkedin.com/in/roopa-manidi (LinkedIn)

Top Skills
Data Analysis
SQL
Power BI

Roopa Manidi
Data Analyst at Globex Ltd
Hyderabad, Telangana, India

Summary
I turn messy data into decisions.

Experience
Globex Ltd
Data Analyst
March 2022 - Present (3 years)
Built reports in Power BI.

Education
Osmania University
Bachelor of Commerce`;

const BAD = `RESUME
Ravi Kumar
Father's name: Suresh Kumar
Date of Birth: 12/03/1998
Marital status: Single
Aadhaar: 1234 5678 9012

Work
Company X
- Responsible for tasks
- Worked on many things
- Helped the team with work
- Was part of a project

Hobbies
cricket`;

describe('profile parsing', () => {
  it('AC-1: finds name, contact, sections, skills and bullets in a resume', () => {
    const d = parseProfileText(RESUME);
    expect(d.name).toBe('Roopa Manidi');
    expect(d.email).toBe('roopa@example.com');
    expect(d.phone).toMatch(/98765/);
    expect(d.linkedin).toContain('linkedin.com/in/roopa-manidi'); expect(d.github).toContain('github.com/roopa');
    expect(d.sections).toEqual(expect.arrayContaining(['summary', 'experience', 'projects', 'education', 'skills']));
    expect(d.skills).toEqual(expect.arrayContaining(['Python', 'SQL', 'Power BI']));
    expect(d.bullets.length).toBe(4);
    expect(d.work[0]).toMatchObject({ title: expect.stringMatching(/Business Analyst/), company: expect.stringMatching(/Acme/) });
  });

  it('AC-2: reads LinkedIn Save-to-PDF text (Contact, Top Skills, Summary, Experience, Education)', () => {
    const d = parseProfileText(LINKEDIN);
    expect(d.sections).toEqual(expect.arrayContaining(['summary', 'experience', 'education', 'skills']));
    expect(d.skills).toEqual(expect.arrayContaining(['SQL', 'Power BI']));
    expect(d.summary).toMatch(/messy data/);
    expect(d.linkedin).toContain('linkedin.com/in/roopa-manidi');
  });
});

describe('profile doctor', () => {
  it('AC-3: weak resumes get specific findings with what, why and fix, and a lower score', () => {
    const good = analyzeProfile(parseProfileText(RESUME), {});
    const bad = analyzeProfile(parseProfileText(BAD), {});
    expect(bad.score).toBeLessThan(good.score);
    const ids = bad.findings.map(f => f.id);
    expect(ids).toEqual(expect.arrayContaining(['contact', 'weak-openers', 'numbers', 'sensitive']));
    for (const f of bad.findings) { expect(f.found.length).toBeGreaterThan(3); expect(f.why.length).toBeGreaterThan(8); expect(f.fix.length).toBeGreaterThan(8); }
    expect(bad.findings.find(f => f.id === 'sensitive')?.found).toMatch(/Aadhaar|date of birth|marital/i);
  });

  it('AC-4: a clean resume scores high; the weights add to 100 with and without a target role', () => {
    const a = analyzeProfile(parseProfileText(RESUME), {});
    expect(a.score).toBeGreaterThanOrEqual(70);
    expect(a.checks.reduce((n, c) => n + c.weight, 0)).toBe(100);
    const b = analyzeProfile(parseProfileText(RESUME), { targetRole: 'data' });
    expect(b.checks.reduce((n, c) => n + c.weight, 0)).toBe(100);
    expect(b.checks.some(c => c.id === 'keywords')).toBe(true);
    expect(a.checks.some(c => c.id === 'keywords')).toBe(false);
  });

  it('AC-5: a target role lists the skills the resume is missing', () => {
    const a = analyzeProfile(parseProfileText(RESUME), { targetRole: 'agents' });
    const f = a.findings.find(x => x.id === 'keywords');
    expect(f?.found).toMatch(/LLM|RAG|agent/i);
    expect(analyzeProfile(parseProfileText(RESUME), { targetRole: 'data', extraKeywords: ['Looker'] }).findings.find(x => x.id === 'keywords')?.found).toMatch(/Looker/);
  });

  it('AC-6: a resume and a LinkedIn profile that disagree are compared', () => {
    const c = compareProfiles(parseProfileText(RESUME), parseProfileText(LINKEDIN));
    expect(c.companiesOnlyInResume.join(' ')).toMatch(/Acme/);
    expect(c.companiesOnlyInLinkedin.join(' ')).toMatch(/Globex/);
    expect(c.skillsOnlyInResume).toEqual(expect.arrayContaining(['Python']));
    expect(c.skillsOnlyInLinkedin).toEqual(expect.arrayContaining(['Data Analysis']));
  });

  it('AC-7: things the platform recorded but the resume omits become gaps with a ready line', () => {
    const a = analyzeProfile(parseProfileText(RESUME), { evidence: { levels: ['Level 2: SQL for Analysis', 'Level 7: Agent Architectures'], projects: ['Retail Sales Dashboard', 'Churn Notebook'], tools: ['SQL', 'LangGraph'] } });
    const gaps = a.evidenceGaps.map(g => g.item);
    expect(gaps).toEqual(expect.arrayContaining(['Churn Notebook', 'Level 7: Agent Architectures', 'LangGraph']));
    expect(gaps).not.toContain('Retail Sales Dashboard'); // already on the resume
    expect(a.evidenceGaps.every(g => g.line.length > 10)).toBe(true);
  });
});

describe('profile to web page', () => {
  it('AC-8: converts to a JSON Resume object', () => {
    const j = toJsonResume(parseProfileText(RESUME));
    expect(j.basics.name).toBe('Roopa Manidi'); expect(j.basics.email).toBe('roopa@example.com');
    expect(j.basics.profiles.map(p => p.network)).toEqual(expect.arrayContaining(['LinkedIn', 'GitHub']));
    expect(j.work[0].name).toMatch(/Acme/); expect(j.skills[0].keywords).toContain('SQL'); expect(j.education.length).toBe(1); expect(j.projects.length).toBeGreaterThanOrEqual(1);
  });

  it('AC-9: hostile text never becomes executable markup; only https and mailto links', () => {
    const evil = `Eve <script>alert(1)</script>
eve@example.com
Summary
<img src=x onerror=alert(1)> hello "quoted" & more
Skills
<b>Python</b>, JS
Experience
Role, Co
- built <svg onload=alert(1)> things https://good.example/x javascript:alert(1)
Projects
P1
- see [link](javascript:alert(2))`;
    for (const theme of THEMES) {
      const html = renderResumeSite(toJsonResume(parseProfileText(evil)), theme);
      expect(html).not.toMatch(/<script/i); expect(html).not.toMatch(/<img/i); expect(html).not.toMatch(/<svg/i); expect(html).not.toMatch(/\son\w+\s*=/i);
      expect(html).not.toMatch(/javascript:/i); expect(html).not.toMatch(/src\s*=\s*["']?https?:/i); expect(html).not.toMatch(/<link[^>]+href/i);
      expect(html).toContain('&lt;script&gt;');
      for (const m of html.matchAll(/href="([^"]*)"/g)) expect(m[1]).toMatch(/^(https:|mailto:)/);
    }
  });

  it('AC-10: every theme is a complete HTML document with the name and a print style', () => {
    for (const theme of THEMES) {
      const html = renderResumeSite(toJsonResume(parseProfileText(RESUME)), theme);
      expect(html.startsWith('<!doctype html>')).toBe(true); expect(html).toContain('<title>'); expect(html).toContain('Roopa Manidi'); expect(html).toContain('@media print'); expect(html).toContain('Content-Security-Policy');
    }
    expect(THEMES).toEqual(['clean', 'spotlight', 'compact']);
  });

  it('AC-11: text that is too short or too long is refused with a clear message', () => {
    expect(checkProfileText('hi')).toMatch(/at least 80/);
    expect(checkProfileText('x'.repeat(60_001))).toMatch(/60,000/);
    expect(checkProfileText(RESUME)).toBeNull();
  });
});

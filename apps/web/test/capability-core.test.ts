/** Capability claims, pure rules (docs/CAPABILITY_CLAIMS_SPEC.md §3). No database. */
import { describe, it, expect } from 'vitest';
import { SKILLS, levelSkillMap, parseResumeSkills, claimRows, resumeProblem, MAX_RESUME_CHARS } from '@/lib/domain/capabilityCore';

// The nine Data Analytics levels: code, title and topics as seeded in packages/db/prisma/seed-data-analytics.ts.
const DA_LEVELS = [
  { code: 'DA01_FUNDAMENTALS', title: 'Data Analytics Fundamentals', topics: ['What data is', 'Types of data', 'The analytics lifecycle', 'Domains, Excel and CSV'] },
  { code: 'DA02_SQL', title: 'SQL for Data Analytics', topics: ['Databases and keys', 'SELECT, WHERE, ORDER BY', 'Operators and NULL', 'Aggregates and GROUP BY', 'Joins', 'Subqueries, CTEs, CASE', 'Window functions'] },
  { code: 'DA03_PYTHON_FUNDAMENTALS', title: 'Python Fundamentals', topics: ['Variables and types', 'Conditionals', 'Loops', 'Data structures', 'Functions, exceptions and files'] },
  { code: 'DA04_PYTHON_ANALYTICS', title: 'Python for Data Analytics', topics: ['NumPy', 'pandas and reading files', 'Data inspection', 'Data cleaning', 'Filter, groupby and merge', 'Dates, strings and EDA'] },
  { code: 'DA05_POWER_BI', title: 'Power BI', topics: ['Power BI Desktop and Service', 'Power Query', 'Star schema', 'DAX measures', 'Dashboard design'] },
  { code: 'DA06_AI_FOR_ANALYTICS', title: 'AI for Data Analytics', topics: ['GenAI and LLMs in analytics', 'Prompting for SQL and Python', 'AI-assisted cleaning and insight', 'AI reports, hallucinations and privacy'] },
  { code: 'DA07_MACHINE_LEARNING', title: 'Machine Learning', topics: ['AI vs ML', 'Features, labels and splits', 'Linear regression', 'Classification metrics', 'Clustering'] },
  { code: 'DA08_ETL_DATA_QUALITY', title: 'ETL and Data Quality', topics: ['ETL and ELT pipelines', 'Extraction', 'Transformation', 'Loading, facts and dimensions', 'Data quality and reconciliation'] },
  { code: 'DA09_CAPSTONE_READINESS', title: 'Capstone and Industry Readiness', topics: ['Problem definition', 'Data preparation', 'Analysis and dashboard', 'Presentation, viva and interviews'] },
];

describe('skill list', () => {
  it('has the nine fixed skills', () => {
    expect(SKILLS).toHaveLength(9);
    expect(SKILLS).toContain('SQL');
    expect(SKILLS).toContain('Data fundamentals');
  });
});

describe('AC-1: automatic skill-to-level map', () => {
  it('AC-1: every Data Analytics level gets at least one required skill', () => {
    const { map } = levelSkillMap(DA_LEVELS);
    for (const l of DA_LEVELS) expect(map[l.code].length, l.code).toBeGreaterThan(0);
  });

  it('AC-1: the obvious levels map to their skills', () => {
    const { map } = levelSkillMap(DA_LEVELS);
    expect(map['DA02_SQL']).toContain('SQL');
    expect(map['DA03_PYTHON_FUNDAMENTALS']).toContain('Python');
    expect(map['DA05_POWER_BI']).toContain('Visualisation');
    expect(map['DA05_POWER_BI']).toContain('Data modelling and pipelines');
    expect(map['DA07_MACHINE_LEARNING']).toContain('Machine learning');
  });

  it('AC-1: any topic that matches no skill is listed as unmapped, with its level', () => {
    const { unmapped } = levelSkillMap(DA_LEVELS);
    expect(Array.isArray(unmapped)).toBe(true);
    for (const u of unmapped) {
      expect(u.levelCode).toBeTruthy();
      expect(u.topic).toBeTruthy();
    }
  });
});

describe('AC-2: parse a resume into claimed skills', () => {
  it('AC-2: primary terms become claimed skills', () => {
    const parsed = parseResumeSkills('Built pandas pipelines and wrote SQL joins for sales reports.');
    expect(parsed).toContainEqual({ skill: 'Python', status: 'claimed' });
    expect(parsed).toContainEqual({ skill: 'SQL', status: 'claimed' });
  });

  it('AC-2: each claimed skill is expanded to the levels that require it', () => {
    const { map } = levelSkillMap(DA_LEVELS);
    const rows = claimRows(parseResumeSkills('pandas and SQL joins'), map);
    expect(rows).toContainEqual({ skill: 'SQL', levelCode: 'DA02_SQL', status: 'claimed' });
    expect(rows).toContainEqual({ skill: 'Python', levelCode: 'DA03_PYTHON_FUNDAMENTALS', status: 'claimed' });
    expect(rows).toContainEqual({ skill: 'Python', levelCode: 'DA04_PYTHON_ANALYTICS', status: 'claimed' });
  });
});

describe('AC-3: uncertain matches are kept as unconfirmed', () => {
  it('AC-3: a secondary term alone gives an unconfirmed skill', () => {
    const parsed = parseResumeSkills('I clean reports for the team.');
    expect(parsed).toContainEqual({ skill: 'Data cleaning', status: 'unconfirmed' });
  });

  it('AC-3: a skill with both primary and secondary hits is claimed', () => {
    const parsed = parseResumeSkills('Data cleaning in pandas. I clean files.');
    expect(parsed).toContainEqual({ skill: 'Data cleaning', status: 'claimed' });
  });
});

describe('AC-4: no matches, no rows', () => {
  it('AC-4: text with no skill terms gives no skills and no rows', () => {
    const parsed = parseResumeSkills('I enjoy hiking, cooking and reading.');
    expect(parsed).toEqual([]);
    const { map } = levelSkillMap(DA_LEVELS);
    expect(claimRows(parsed, map)).toEqual([]);
  });
});

describe('AC-5: only mapped claims leave the parser', () => {
  it('AC-5: the output holds skill names and statuses, never the input text', () => {
    const text = 'Senior analyst. pandas, SQL joins, Power BI dashboards. Email me at someone@example.com';
    const parsed = parseResumeSkills(text);
    const json = JSON.stringify(parsed);
    expect(json).not.toContain('someone@example.com');
    expect(json).not.toContain('Senior analyst');
    for (const p of parsed) {
      expect((SKILLS as readonly string[])).toContain(p.skill);
      expect(['claimed', 'unconfirmed']).toContain(p.status);
    }
  });
});

describe('AC-10: input limit', () => {
  it('AC-10: text over the limit is rejected before parsing', () => {
    expect(resumeProblem('x'.repeat(MAX_RESUME_CHARS + 1))).toBe('too_long');
    expect(resumeProblem('pandas')).toBeNull();
    expect(resumeProblem('   ')).toBe('empty');
  });
});

describe('AC-11: deterministic', () => {
  it('AC-11: the same text always gives the same rows', () => {
    const { map } = levelSkillMap(DA_LEVELS);
    const text = 'Power BI dashboards, DAX, pandas, SQL window functions, linear regression.';
    const a = claimRows(parseResumeSkills(text), map);
    const b = claimRows(parseResumeSkills(text), map);
    expect(a).toEqual(b);
  });
});

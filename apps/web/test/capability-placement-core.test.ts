/** Capability placement, pure rules (docs/CAPABILITY_PLACEMENT_SPEC.md). No database. */
import { describe, it, expect } from 'vitest';
import {
  SKILLS, ratingRows, PLACEMENT_BANK, placementQuestions, gradePlacement, nextPlacementAt, PLACEMENT_COOLDOWN_MS,
  skillScores, resumeBySkill, defaultTemplate, templateFrom, decideTier, hardenLesson, hardenStep, PLAN_LINE, ALL_RULES,
  learnerMayChoose, TIER_NAMES, type TierTemplate,
} from '@/lib/domain/capabilityPlacementCore';
import type { GuidedStep } from '@/lib/domain/guidedSteps';

const right = (skill: (typeof SKILLS)[number]) => PLACEMENT_BANK[skill].map(q => q.answer);

describe('capability placement rules', () => {
  it('AC-1: ratings become 0, 33, 67 or 100; unrated skills give no row; bad input is refused', () => {
    const r = ratingRows({ SQL: 3, Python: 0, 'Data cleaning': 1, Visualisation: 2, Communication: null });
    expect('rows' in r && r.rows).toEqual([
      { skill: 'SQL', score: 100 }, { skill: 'Python', score: 0 }, { skill: 'Data cleaning', score: 33 }, { skill: 'Visualisation', score: 67 },
    ]);
    expect(ratingRows({ Cooking: 2 })).toHaveProperty('problem');
    expect(ratingRows({ SQL: 4 })).toHaveProperty('problem');
    expect(ratingRows({ SQL: 1.5 })).toHaveProperty('problem');
    expect(ratingRows(null)).toHaveProperty('problem');
  });

  it('AC-2: every skill has four questions, and what the browser gets carries no answers', () => {
    for (const s of SKILLS) {
      expect(PLACEMENT_BANK[s]).toHaveLength(4);
      PLACEMENT_BANK[s].forEach(q => expect(q.answer).toBeLessThan(q.choices.length));
      const out = placementQuestions(s);
      expect(out).toHaveLength(4);
      expect(JSON.stringify(out)).not.toContain('"answer":');
      out.forEach(q => expect(Object.keys(q).sort()).toEqual(['choices', 'q']));
    }
  });

  it('AC-3: the score is the share correct; a wrong-length or malformed list is refused', () => {
    expect(gradePlacement('SQL', right('SQL'))).toEqual({ score: 100, correct: 4, total: 4 });
    const twoWrong = right('SQL').map((a, i) => (i < 2 ? (a + 1) % 4 : a));
    expect(gradePlacement('SQL', twoWrong)).toEqual({ score: 50, correct: 2, total: 4 });
    expect(gradePlacement('SQL', [0, 1, 2])).toBeNull();
    expect(gradePlacement('SQL', [0, 1, 2, 9])).toBeNull();
    expect(gradePlacement('SQL', ['a', 1, 2, 3])).toBeNull();
    expect(gradePlacement('SQL', 'x')).toBeNull();
  });

  it('AC-4: a check taken less than 24 hours ago is closed until 24 hours have passed', () => {
    const now = new Date('2026-12-17T10:00:00Z');
    expect(nextPlacementAt(null, now)).toBeNull();
    const last = new Date(now.getTime() - 60 * 60 * 1000);
    expect(nextPlacementAt(last, now)?.getTime()).toBe(last.getTime() + PLACEMENT_COOLDOWN_MS);
    expect(nextPlacementAt(new Date(now.getTime() - PLACEMENT_COOLDOWN_MS - 1), now)).toBeNull();
  });

  it('AC-5: score = round(0.7 placement + 0.2 resume + 0.1 self); claimed 100, unconfirmed 50, missing 0', () => {
    const s = skillScores({ placement: { SQL: 75 }, resume: { SQL: 'claimed', Python: 'unconfirmed' }, self: { SQL: 67, Python: 100 } });
    expect(s.find(x => x.skill === 'SQL')!.score).toBe(Math.round(0.7 * 75 + 0.2 * 100 + 0.1 * 67));
    expect(s.find(x => x.skill === 'Python')!.score).toBe(Math.round(0.2 * 50 + 0.1 * 100));
    expect(s.find(x => x.skill === 'Visualisation')).toMatchObject({ score: 0, placement: null, resume: null, self: null });
    // Without a placement check the default threshold cannot be reached.
    expect(skillScores({ placement: {}, resume: { SQL: 'claimed' }, self: { SQL: 100 } })[0].score).toBe(30);
    expect(resumeBySkill([{ skill: 'SQL', status: 'unconfirmed' }, { skill: 'SQL', status: 'claimed' }, { skill: 'Python', status: 'unconfirmed' }, { skill: 'Cooking', status: 'claimed' }]))
      .toEqual({ SQL: 'claimed', Python: 'unconfirmed' });
  });

  it('AC-6: the default tier comes from the title skill, else the first mapped skill; none without a mapped skill', () => {
    expect(defaultTemplate({ code: 'a', title: 'SQL for Data Analytics', topics: [] }, ['Data fundamentals', 'SQL']))
      .toEqual({ name: 'Advanced SQL Analyst', skill: 'SQL', threshold: 70, rules: ALL_RULES, active: true });
    expect(defaultTemplate({ code: 'b', title: 'Module four', topics: [] }, ['Visualisation'])?.name).toBe(TIER_NAMES.Visualisation);
    expect(defaultTemplate({ code: 'c', title: 'Welcome', topics: [] }, [])).toBeNull();
  });

  it('AC-7: advanced when the template is on and the main skill meets the threshold, else standard', () => {
    const t: TierTemplate = { name: 'Advanced SQL Analyst', skill: 'SQL', threshold: 70, rules: ALL_RULES, active: true };
    const at = (n: number) => skillScores({ placement: { SQL: n }, resume: { SQL: 'claimed' }, self: { SQL: 100 } });
    expect(decideTier(t, at(100))).toBe('advanced'); // 70 + 20 + 10 = 100
    expect(decideTier(t, at(50))).toBe('standard'); // 35 + 20 + 10 = 65, below 70
    expect(decideTier({ ...t, threshold: 65 }, at(50))).toBe('advanced'); // exactly at the threshold
    expect(decideTier({ ...t, active: false }, at(100))).toBe('standard');
    expect(decideTier(null, at(100))).toBe('standard');
  });

  it('AC-10: a learner may only choose the standard tier', () => {
    expect(learnerMayChoose('standard')).toBe(true);
    expect(learnerMayChoose('advanced')).toBe(false);
    expect(learnerMayChoose(undefined)).toBe(false);
  });

  it('AC-11: plans become one line; code, fixes and samples go; shell commands and the check stay', () => {
    const body = ['# Day 6', '## The big idea', 'Filter rows.', "## Let's solve it", 'Step by step:', '```sql', 'SELECT 1;', '## not a heading inside code', '```', 'More plan.', '## Your turn', '1. Do it.'].join('\n');
    const hard = hardenLesson(body, ALL_RULES);
    expect(hard).toContain("## Let's solve it\n" + PLAN_LINE);
    expect(hard).not.toContain('SELECT 1;');
    expect(hard).not.toContain('More plan.');
    expect(hard).toContain('## Your turn\n1. Do it.');
    expect(hard).toContain('Filter rows.');
    expect(hardenLesson(body, { ...ALL_RULES, plans: false })).toBe(body);

    const step: GuidedStep = {
      title: 'Run it', concept: 'Why.', minutes: 5,
      do: ['Open the editor.', { text: 'Install', cmd: 'pip install pandas', lang: 'sh' }, { text: 'Query', cmd: 'SELECT * FROM t;', lang: 'sql' }, { text: 'Win', cmd: 'py -V', lang: 'ps' }],
      code: { lang: 'python', text: 'print(1)' },
      see: [{ text: 'A table', sample: 'a|b' }], fix: [{ problem: 'Error', solution: 'Retry' }],
      check: { kind: 'paste', prompt: 'Paste it', pattern: 'a', fail: 'No' },
    };
    const h = hardenStep(step, ALL_RULES);
    expect(h.code).toBeUndefined(); expect(h.fix).toBeUndefined(); expect(h.see).toBeUndefined();
    expect(h.do).toEqual(['Open the editor.', { text: 'Install', cmd: 'pip install pandas', lang: 'sh' }, { text: 'Query' }, { text: 'Win', cmd: 'py -V', lang: 'ps' }]);
    expect(h.check).toEqual(step.check);
    expect(step.code).toBeDefined(); // the stored step is not changed
    const onlyFixes = hardenStep(step, { plans: false, code: false, fixes: true, samples: false });
    expect(onlyFixes.code).toEqual(step.code); expect(onlyFixes.see).toEqual(step.see); expect(onlyFixes.fix).toBeUndefined();
  });

  it('AC-13: a template with a bad name, skill, threshold or rules is refused', () => {
    const ok = { name: 'Advanced SQL Analyst', skill: 'SQL', threshold: 70, rules: ALL_RULES, active: true };
    expect(templateFrom(ok)).toEqual({ template: ok });
    expect(templateFrom({ ...ok, name: 'ab' })).toHaveProperty('problem');
    expect(templateFrom({ ...ok, name: 'x'.repeat(61) })).toHaveProperty('problem');
    expect(templateFrom({ ...ok, skill: 'Cooking' })).toHaveProperty('problem');
    expect(templateFrom({ ...ok, threshold: 0 })).toHaveProperty('problem');
    expect(templateFrom({ ...ok, threshold: 101 })).toHaveProperty('problem');
    expect(templateFrom({ ...ok, threshold: 50.5 })).toHaveProperty('problem');
    expect(templateFrom({ ...ok, rules: { plans: true } })).toHaveProperty('problem');
    expect(templateFrom({ ...ok, active: 'yes' })).toHaveProperty('problem');
  });
});

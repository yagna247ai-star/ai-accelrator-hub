/** Learner day view: no answer key, no worked code, no expected output (lib/domain/dayLearnerView.ts, guidedSteps.learnerStep). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { splitDayForLearner, planFromCode } from '@/lib/domain/dayLearnerView';
import { learnerStep, validateStep, PASTE_FAIL, type GuidedStep } from '@/lib/domain/guidedSteps';

const DOC = resolve(process.cwd(), '../../docs/data-analytics-journey/days/D34-linear-regression.md');
const day34 = readFileSync(DOC, 'utf8');

describe('day body for the learner', () => {
  const { learner, reviewer } = splitDayForLearner(day34);

  it('removes the answer key from the learner text and keeps it for reviewers', () => {
    expect(learner).not.toMatch(/answer key/i);
    expect(learner).not.toMatch(/Expected:/);
    expect(reviewer).toMatch(/Check yourself \(trainer's answer key\)/);
    expect(reviewer).toMatch(/Expected:/);
  });

  it('removes the worked code and gives the code comments as a plan', () => {
    expect(learner).not.toContain('LinearRegression().fit');
    expect(learner).not.toContain('train_test_split(');
    expect(learner).toMatch(/Write the code yourself/);
    expect(learner).toMatch(/1\. the clues/);
    expect(learner).toMatch(/2\. what we want to predict/);
    expect(learner).toMatch(/3\. draw the best line/);
  });

  it('keeps the problem, the idea and the task', () => {
    expect(learner).toMatch(/## The problem/);
    expect(learner).toMatch(/## The big idea/);
    expect(learner).toMatch(/## Your turn/);
    expect(learner).toMatch(/Fit the model on the 52 weeks/);
    expect(learner).toMatch(/## Why this helps your job/);
  });

  it('keeps the full solution for reviewers', () => {
    expect(reviewer).toContain('LinearRegression().fit');
  });
});

describe('plan from code', () => {
  it('takes the comment lines in order and drops the code', () => {
    const plan = planFromCode(['X = weekly[["footfall"]]     # the clues', 'model.fit(X, y)   # draw the best line.', 'print(3)']);
    expect(plan).toEqual(['the clues', 'draw the best line']);
  });
  it('returns nothing when there are no comments', () => {
    expect(planFromCode(['print(3)'])).toEqual([]);
  });
});

describe('guided step view', () => {
  const step: GuidedStep = {
    title: 'Test the edges', concept: 'Bugs hide at the edges.', do: ['Read the five grade lines.'],
    check: { kind: 'paste', prompt: 'Paste the five grade lines', pattern: '49\\.5[^\\n]*Fail', sample: '85 A', fail: 'Expected: 85 A, 49.5 Fail.' } as GuidedStep['check'],
    see: [{ text: 'Exactly these grades.', sample: '85 A\n84.9 B' }],
    minutes: 5,
  } as GuidedStep;

  it('removes the regex, the sample and the expected text from the learner step', () => {
    const v = learnerStep(step);
    const json = JSON.stringify(v);
    expect(json).not.toContain('49\\\\.5');
    expect(json).not.toContain('85 A');
    expect(json).not.toContain('Expected');
    expect(v.check.prompt).toBe('Paste the five grade lines');
    expect(v.see?.[0].text).toBe('Exactly these grades.');
  });

  it('a wrong paste gets the generic reason, never the expected output', () => {
    const r = validateStep(step, { paste: 'something else' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe(PASTE_FAIL);
      expect(r.reason).not.toContain('Expected');
    }
  });

  it('the server still accepts the correct output', () => {
    expect(validateStep(step, { paste: '85 A\n84.9 B\n49.5 Fail' })).toEqual({ ok: true });
  });
});

describe('lesson programs the learner writes from a plan', () => {
  it("day 12 and day 13 ship no program code to the browser", async () => {
    const { GENERIC_GUIDED } = await import('@/lib/domain/genericGuided/days');
    for (const day of [12, 13]) {
      const json = JSON.stringify(GENERIC_GUIDED[day]);
      expect(json).not.toContain('float(input(');
      expect(json).not.toContain('def grade(avg)');
      expect(json).not.toContain('for avg in');
      expect(json).toContain('Plan 1:');
      for (const s of GENERIC_GUIDED[day]) expect((s as { code?: unknown }).code).toBeUndefined();
    }
  });
});

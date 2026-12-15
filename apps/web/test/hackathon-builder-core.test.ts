/** Hackathon Builder pure rules (docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md §2a, §10 AC-3, AC-4, AC-12, decisions 3 and 7). */
import { describe, it, expect } from 'vitest';
import {
  TEAM_SIZE, teamSizeProblem, worksheetProblems, publishProblems, learnerChallenges, isReleased,
  type Worksheet, type TemplateParts, type ChallengeDraft,
} from '@/lib/hackathon/templateCore';

const goodWorksheet: Worksheet = {
  subQuestions: ['Which customers churned?', 'Where is the revenue?', 'What changed last month?'],
  assumptions: [
    { text: 'Customer IDs are unique', kind: 'fact' },
    { text: 'Refunds are recorded as negative rows', kind: 'assumption', riskiest: true },
    { text: 'Dates use one timezone', kind: 'assumption' },
  ],
  experiments: [
    { tried: 'Counted duplicate IDs', result: 'None found' },
    { tried: 'Checked refund sign', result: 'Two rows positive' },
  ],
};

const T0 = new Date('2027-01-01T00:00:00+05:30');
const challenge = (over: Partial<ChallengeDraft> = {}): ChallengeDraft => ({
  id: 'c1', day: 1, position: 1, kind: 'sql', title: 'Count customers', bodyMd: 'Count them.', points: 10,
  releaseAt: T0, answerKey: { value: 42 }, ...over,
});
const parts = (challenges: ChallengeDraft[] = [challenge()], ws: Worksheet = goodWorksheet): TemplateParts => ({
  problem: { statement: 'Find the churn cause.', judgingCriteria: ['Clear decomposition', 'Honest assumptions'] },
  approach: { worksheet: ws },
  build: { challenges },
  showcase: { demoMinutes: 5, deliverables: ['Repository', 'Insight memo'], scoringTable: ['Challenges 60'] },
});
const reviewed = { reviewedBy: 'SLN mentor', reviewedAt: new Date('2026-12-20') };

describe('team size (decision 3, AC-12)', () => {
  it('accepts every whole number from the minimum to the maximum', () => {
    for (let n = TEAM_SIZE.min; n <= TEAM_SIZE.max; n++) expect(teamSizeProblem(n)).toBeNull();
  });
  it('refuses zero, six, fractions and non-numbers', () => {
    for (const n of [0, 6, 2.5, -1, Number.NaN]) expect(teamSizeProblem(n)).not.toBeNull();
  });
});

describe('worksheet automatic checks (§2a)', () => {
  it('passes a complete worksheet', () => {
    expect(worksheetProblems(goodWorksheet)).toEqual([]);
  });
  it('needs at least 3 sub-questions', () => {
    expect(worksheetProblems({ ...goodWorksheet, subQuestions: ['One', '  ', 'Two'] })[0]).toMatch(/3 sub-questions/);
  });
  it('needs at least 3 assumptions marked fact or assumption', () => {
    const ws = { ...goodWorksheet, assumptions: [{ text: 'a', kind: 'fact' as const }, { text: 'b', kind: 'assumption' as const }] };
    expect(worksheetProblems(ws).some(m => m.includes('3 assumptions'))).toBe(true);
  });
  it('needs at least 2 experiments that record a result', () => {
    const ws = { ...goodWorksheet, experiments: [{ tried: 'x', result: 'y' }, { tried: 'z', result: '  ' }] };
    expect(worksheetProblems(ws).some(m => m.includes('2 experiments'))).toBe(true);
  });
});

describe('publish gate (decision 7, §2a)', () => {
  it('passes a complete, reviewed template', () => {
    expect(publishProblems(parts(), reviewed)).toEqual([]);
  });
  it('blocks publish until a named reviewer signs off', () => {
    expect(publishProblems(parts(), { reviewedBy: null, reviewedAt: null }).join(' ')).toMatch(/reviewer/);
    expect(publishProblems(parts(), { reviewedBy: 'Mentor', reviewedAt: null }).join(' ')).toMatch(/reviewer/);
  });
  it('blocks publish without an answer key, points or a challenge', () => {
    expect(publishProblems(parts([challenge({ answerKey: null })]), reviewed).join(' ')).toMatch(/answer key/);
    expect(publishProblems(parts([challenge({ points: 0 })]), reviewed).join(' ')).toMatch(/points above zero/);
    expect(publishProblems(parts([]), reviewed).join(' ')).toMatch(/at least one challenge/);
  });
  it('reports every problem at once', () => {
    const bad = { ...parts([]), problem: { statement: ' ', judgingCriteria: [] } };
    expect(publishProblems(bad, { reviewedBy: null, reviewedAt: null }).length).toBeGreaterThanOrEqual(4);
  });
});

describe('learner view (AC-3, AC-4)', () => {
  it('never includes an answer key', () => {
    const [view] = learnerChallenges([challenge()], T0);
    expect(view).toBeDefined();
    expect(JSON.stringify(view)).not.toContain('answerKey');
    expect(JSON.stringify(view)).not.toContain('42');
  });
  it('hides a challenge until its release time', () => {
    const later = challenge({ id: 'day2', day: 2, releaseAt: new Date(T0.getTime() + 86_400_000) });
    expect(learnerChallenges([later], T0)).toEqual([]);
    expect(learnerChallenges([later], new Date(T0.getTime() + 86_400_000))).toHaveLength(1);
  });
  it('isReleased is inclusive of the exact release moment', () => {
    expect(isReleased(challenge(), T0)).toBe(true);
    expect(isReleased(challenge(), new Date(T0.getTime() - 1))).toBe(false);
  });
  it('orders challenges by day, then position', () => {
    const list = [
      challenge({ id: 'b', day: 1, position: 2 }),
      challenge({ id: 'a', day: 1, position: 1 }),
    ];
    expect(learnerChallenges(list, T0).map(c => c.id)).toEqual(['a', 'b']);
  });
});

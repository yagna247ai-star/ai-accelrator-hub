// One real project, built by doing: pure rules (docs/HACKATHON_SEASON_PROJECT_SPEC.md). No database.
import { describe, it, expect } from 'vitest';
import {
  checkPath, flatSteps, flowCounts, activityTotal, fill, fillShown, needsOwnValues, EXAMPLE_VALUES, keysIn, FILL_IN, MAX_VALUE_CHARS, parseValues, mergeValues, askAnswers, jsonIn, aiValues,
  generatePrompt, proofRules, proofPrompt, proofVerdict, istDayStart, PROOF_PASS, proofForAi, withinTime, PROOF_AI_CHARS, PROOF_AI_MS, type PathStep,
} from '@/lib/domain/seasonPathCore';
import { pathTemplate } from '@/lib/domain/seasonPathTemplates';
import { NICHE_EXAMPLES, NICHE_FIRST, MORE_NICHES_PROMPT, nicheExample, workedOutputs } from '@/lib/domain/nicheExamples';
import { SLN_PROJECT_PATH } from '@/lib/domain/seasonProjectTemplate';

const level = (week: number, activities: unknown[]) => ({ week, title: `Level ${week}`, activities });
const steps = (flow: unknown[], extra = {}) => ({ key: 'act', title: 'Act', kind: 'steps', flow, ...extra });
const path = (levels: unknown[]) => ({ template: 't', levels });
const ask = { kind: 'ask', title: 'About you', fields: [{ key: 'city', label: 'City' }, { key: 'goal', label: 'Goal', kind: 'choice', options: ['Client', 'Job'] }, { key: 'note', label: 'Note', required: false }] } as const;
const proofStep = (o: Record<string, unknown> = {}) => ({ kind: 'proof', title: 'Proof', checklist: ['Shows the repo'], ...o });

describe('AC-1: step activities are parsed and checked', () => {
  it('AC-1: each step kind keeps its fields', () => {
    const r = checkPath(path([level(0, [steps([{ name: 'Go', steps: [
      { kind: 'read', title: 'R', body: 'b', takeaway: 't', code: 'SELECT 1' },
      { kind: 'do', title: 'D', instructions: ['one'], link: { label: 'Open', url: 'https://sheets.new' } },
      { kind: 'prompt', title: 'P', prompt: 'Hi {{niche}}' },
      { kind: 'check', title: 'C', items: ['a', 'b'] },
      ask,
      { kind: 'generate', title: 'G', instruction: 'Make it', outputs: [{ key: 'niche', label: 'Niche' }] },
      proofStep({ hosts: ['github.com'] }),
    ] }], { whereYouAre: 'Start', nextUp: 'Next', referenceUrl: 'https://github.com/x/y' })])]), 6);
    expect(r.problems).toEqual([]);
    const a = r.path!.levels[0].activities[0];
    const flat = flatSteps(a);
    expect(flat.map(f => f.step.kind)).toEqual(['read', 'do', 'prompt', 'check', 'ask', 'generate', 'proof']);
    expect(flat[6].step).toMatchObject({ proofKind: 'link', hosts: ['github.com'], minChars: 20 });
    expect(a).toMatchObject({ whereYouAre: 'Start', nextUp: 'Next' });
    expect(activityTotal(a)).toBe(7);
  });
  it('AC-1: a step missing a required field is listed with its Level, activity and step', () => {
    const r = checkPath(path([level(1, [steps([{ name: 'Go', steps: [{ kind: 'read', title: 'ok' }, { kind: 'prompt', title: 'P' }, { kind: 'proof', title: 'X', checklist: [] }, { kind: 'generate', title: 'G', instruction: 'x', outputs: [] }] }])])]), 6);
    expect(r.path).toBeNull();
    const where = r.problems.map(p => p.where);
    expect(where.some(w => w.includes('Level 1') && w.includes('Activity 1') && w.includes('Step 2'))).toBe(true);
    expect(where.some(w => w.includes('Step 3'))).toBe(true);
    expect(where.some(w => w.includes('Step 4'))).toBe(true);
  });
  it('AC-1: a steps activity with no stages, a bad value key, and a task in Week 0 are refused', () => {
    expect(checkPath(path([level(1, [steps([])])]), 6).problems.some(p => /steps activity needs/.test(p.message))).toBe(true);
    expect(checkPath(path([level(1, [steps([{ name: 'Go', steps: [{ ...ask, fields: [{ key: 'Bad Key', label: 'x' }] }] }])])]), 6).path).toBeNull();
    const w0 = checkPath(path([level(0, [steps([{ name: 'Go', steps: [{ kind: 'read', title: 'R' }] }]), { key: 'build-task', title: 'B', kind: 'task' }])]), 6);
    expect(w0.problems.some(p => /Week 0 has no build task/.test(p.message))).toBe(true);
  });
  it('steps are numbered across stages and counted per stage', () => {
    const a = { flow: [{ name: 'A', steps: [{ kind: 'read', title: '1' }, { kind: 'read', title: '2' }] }, { name: 'B', steps: [{ kind: 'read', title: '3' }] }] as { name: string; steps: PathStep[] }[] };
    expect(flatSteps(a).map(f => [f.index, f.stage, f.inStage])).toEqual([[0, 0, 0], [1, 0, 1], [2, 1, 0]]);
    expect(flowCounts(a, [0, 2])).toEqual([{ name: 'A', read: 1, total: 2, first: 0 }, { name: 'B', read: 1, total: 1, first: 2 }]);
  });
});

describe('AC-2: project values fill every step', () => {
  it('AC-2: {{key}} becomes the value; a missing or blank one shows FILL IN', () => {
    expect(fill('Clinics in {{city}} for {{ niche }}', { city: 'Pune', niche: 'no-shows' })).toBe('Clinics in Pune for no-shows');
    expect(fill('Price {{price}} / {{kpi}}', { kpi: '  ' })).toBe(`Price ${FILL_IN} / ${FILL_IN}`);
    expect(fill('{{Not A Key}} stays', {})).toBe('{{Not A Key}} stays');
    expect(keysIn('{{city}} and {{niche}} and {{city}}')).toEqual(['city', 'niche']);
  });
  it('AC-2: on screen a missing value shows the worked micro-niche example as [e.g. …]; a key with no example shows FILL IN', () => {
    expect(fillShown('For {{client}} in {{city}}', { city: 'Pune' })).toBe(`For [e.g. ${EXAMPLE_VALUES.client}] in Pune`);
    expect(fillShown('Number: {{kpi}}', { kpi: '  ' })).toBe(`Number: [e.g. ${EXAMPLE_VALUES.kpi}]`);
    expect(fillShown('{{made_up}}', {})).toBe(FILL_IN);
    expect(needsOwnValues(fillShown('{{client}}', {}))).toBe(true);
    expect(needsOwnValues(fillShown('{{client}}', { client: 'A gym in Pune' }))).toBe(false);
    // The text sent to the AI never carries the example: generate and proof prompts use fill, which shows FILL IN.
    expect(fill('{{client}}', {})).toBe(FILL_IN);
    // Every value the SLN template uses has an example, so a participant never sees a bare FILL IN there.
    for (const k of ['niche', 'client', 'city', 'problem', 'why_you', 'solution', 'kpi', 'dataset', 'price', 'reach']) expect(EXAMPLE_VALUES[k]).toBeTruthy();
  });
  it('stored values are read safely', () => {
    expect(parseValues('{"city":"Pune","BAD":"x","n":3}')).toEqual({ city: 'Pune' });
    expect(parseValues('not json')).toEqual({});
    expect(parseValues(null)).toEqual({});
  });
});

describe('AC-4: answers and values', () => {
  it('AC-4: answers keep only the step\'s fields; a required empty field and an unknown choice are refused', () => {
    const s = ask as unknown as Extract<PathStep, { kind: 'ask' }>;
    const fields = s.fields.map(f => Object.assign({ kind: 'text', options: [], required: true }, f));
    const st = { ...s, fields } as Extract<PathStep, { kind: 'ask' }>;
    expect(askAnswers(st, { city: ' Pune ', goal: 'Job', extra: 'x' })).toEqual({ answers: { city: 'Pune', goal: 'Job', note: '' }, problems: [] });
    const bad = askAnswers(st, { city: '', goal: 'Fame' });
    expect(bad.answers).toBeNull();
    expect(bad.problems).toHaveLength(2);
  });
  it('AC-4: values merge over old ones; bad keys, long text and more than 40 keys are refused', () => {
    expect(mergeValues({ city: 'Pune', niche: 'a' }, { niche: ' b ' })).toEqual({ values: { city: 'Pune', niche: 'b' }, problem: null });
    expect(mergeValues({}, { 'Bad Key': 'x' }).values).toBeNull();
    expect(mergeValues({}, { city: 'x'.repeat(601) }).values).toBeNull();
    const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`k${i}`, 'v']));
    expect(mergeValues(many, { extra: 'v' }).values).toBeNull();
    expect(mergeValues(many, { k1: 'changed' }).values?.k1).toBe('changed');
  });
});

describe('AC-5: AI generate', () => {
  const outputs = [{ key: 'niche', label: 'Niche' }, { key: 'price', label: 'Price' }];
  it('AC-5: only the step\'s output keys are taken, from JSON even inside a code fence', () => {
    expect(aiValues('```json\n{"niche":"Clinics in Pune","price":15000,"hack":"x"}\n```', outputs)).toEqual({ niche: 'Clinics in Pune', price: '15000' });
    expect(jsonIn('Sure! {"a":1} hope that helps')).toEqual({ a: 1 });
  });
  it('AC-5: a reply missing a key, or not JSON, gives nothing (the participant types instead)', () => {
    expect(aiValues('{"niche":"x"}', outputs)).toBeNull();
    expect(aiValues('I cannot help with that', outputs)).toBeNull();
    expect(aiValues('[1,2]', outputs)).toBeNull();
  });
  it('the generate prompt carries the participant\'s values and the exact keys', () => {
    const p = generatePrompt({ kind: 'generate', title: 'G', instruction: 'Niche for {{city}}', outputs: outputs.map(o => ({ ...o, long: false })) } as Extract<PathStep, { kind: 'generate' }>, { city: 'Pune' });
    expect(p.user).toContain('Niche for Pune');
    expect(p.user).toContain('"niche" (Niche)');
    expect(p.system).toMatch(/JSON/);
  });
});

describe('AC-6, AC-7: proof checks', () => {
  const link = { kind: 'proof', title: 'Repo', checklist: ['A repo'], proofKind: 'link', hosts: ['github.com'], minChars: 20 } as Extract<PathStep, { kind: 'proof' }>;
  const text = { ...link, proofKind: 'text', hosts: [], minChars: 50 } as Extract<PathStep, { kind: 'proof' }>;
  it('AC-6: a link must be https and from an allowed host; text must be long enough', () => {
    expect(proofRules(link, 'http://github.com/a/b')[0]).toMatch(/https/);
    expect(proofRules(link, 'https://gitlab.com/a/b')[0]).toMatch(/github\.com/);
    expect(proofRules(link, 'https://github.com/a/client-insight-kit')).toEqual([]);
    expect(proofRules({ ...link, hosts: ['google.com'] }, 'https://lookerstudio.google.com/r/1')).toEqual([]);
    expect(proofRules({ ...link, hosts: ['google.com'] }, 'https://evilgoogle.com/x')).toHaveLength(1);
    expect(proofRules(text, 'too short')[0]).toMatch(/50/);
    expect(proofRules(text, 'x'.repeat(50))).toEqual([]);
  });
  it('AC-7: the AI verdict is read and clamped; 6/10 is the pass mark; at most 3 fixes', () => {
    expect(proofVerdict('{"score": 7.4, "summary": "Good", "fixes": ["a","b","c","d"]}')).toEqual({ score: 7, summary: 'Good', fixes: ['a', 'b', 'c'] });
    expect(proofVerdict('{"score": 14}')!.score).toBe(10);
    expect(proofVerdict('{"summary":"no score"}')).toBeNull();
    expect(PROOF_PASS).toBe(6);
  });
  it('the proof prompt includes the checklist with values filled and the proof', () => {
    const p = proofPrompt({ ...link, checklist: ['Repo for {{client}}'] }, { client: 'Pune clinics' }, 'https://github.com/a/b');
    expect(p.user).toContain('1. Repo for Pune clinics');
    expect(p.user).toContain('https://github.com/a/b');
  });
  it('the daily try limit resets at midnight India time', () => {
    expect(istDayStart(new Date('2027-01-05T20:00:00Z')).toISOString()).toBe('2027-01-05T18:30:00.000Z');
    expect(istDayStart(new Date('2027-01-05T17:00:00Z')).toISOString()).toBe('2027-01-04T18:30:00.000Z');
  });
});

describe('AC-9: the SLN real-project template', () => {
  const t = pathTemplate('sln-da-real-project-v1')!;
  const checked = checkPath(t.path, 6);
  it('AC-9: it passes the path check and has Levels 0 to 6', () => {
    expect(checked.problems).toEqual([]);
    expect(checked.path!.levels.map(l => l.week)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  it('AC-9: Week 0 has ask, generate and proof steps and no build task', () => {
    const w0 = checked.path!.levels[0];
    const kinds = w0.activities.flatMap(a => flatSteps(a).map(f => f.step.kind));
    expect(kinds).toEqual(expect.arrayContaining(['ask', 'generate', 'proof']));
    expect(w0.activities.some(a => a.kind === 'task')).toBe(false);
  });
  it('AC-9: every Level 1–6 has a steps activity with a proof step, and a weekly build task', () => {
    for (const l of checked.path!.levels.filter(l => l.week > 0)) {
      expect(l.activities.some(a => a.kind === 'steps' && flatSteps(a).some(f => f.step.kind === 'proof'))).toBe(true);
      expect(l.activities.filter(a => a.kind === 'task')).toHaveLength(1);
    }
    expect(t.tasks.map(x => x.week)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('AC-9: every {{value}} the template uses is set by a Week 0 or earlier step', () => {
    const levels = checked.path!.levels;
    const set = new Set<string>();
    for (const l of levels) for (const a of l.activities) for (const f of flatSteps(a)) {
      const s = f.step;
      const used = keysIn(JSON.stringify(s));
      for (const k of used) expect(set.has(k) || (s.kind === 'generate' && s.outputs.some(o => o.key === k)), `${l.week}/${a.key}/${f.index} uses {{${k}}} before it is set`).toBe(true);
      if (s.kind === 'ask') s.fields.forEach(x => set.add(x.key));
      if (s.kind === 'generate') s.outputs.forEach(x => set.add(x.key));
    }
  });
});

describe('AC-12: worked micro-niches on the niche step', () => {
  const nicheStep = (SLN_PROJECT_PATH as unknown as { levels: { activities: { flow?: { steps: { kind: string; outputs?: { key: string }[] }[] }[] }[] }[] }).levels
    .flatMap(l => l.activities).flatMap(a => a.flow ?? []).flatMap(f => f.steps)
    .find(st => st.kind === 'generate' && st.outputs?.some(o => o.key === 'niche'))!;
  it('AC-12: every example fills every output of the SLN niche step, within the saved-value limit', () => {
    expect(nicheStep).toBeTruthy();
    expect(NICHE_EXAMPLES.length).toBeGreaterThan(NICHE_FIRST);
    for (const ex of NICHE_EXAMPLES) for (const o of nicheStep.outputs!) {
      const v = (ex.values as Record<string, string>)[o.key];
      expect(v?.trim(), `${ex.id}.${o.key}`).toBeTruthy();
      expect(v.length).toBeLessThanOrEqual(MAX_VALUE_CHARS);
    }
  });
  it('AC-12: examples are distinct micro-niches, each with a number to improve', () => {
    expect(new Set(NICHE_EXAMPLES.map(x => x.id)).size).toBe(NICHE_EXAMPLES.length);
    expect(new Set(NICHE_EXAMPLES.map(x => x.values.niche)).size).toBe(NICHE_EXAMPLES.length);
    for (const ex of NICHE_EXAMPLES) expect(ex.values.price).toMatch(/₹/);
  });
  it('AC-12: the find-more prompt uses only Week 0 answers', () => {
    expect(keysIn(MORE_NICHES_PROMPT).sort()).toEqual(['city', 'industry', 'reach']);
  });
});

describe('AC-13: worked examples on later levels', () => {
  it('AC-13: the Level 5 offer step gets worked lines built from the participant\'s own niche', () => {
    const v = nicheExample('salon-annanagar')!.values;
    const w = workedOutputs(['offer', 'opening'], v)!;
    expect(w.offer).toContain(v.client);
    expect(w.offer).toContain(v.kpi);
    expect(w.opening).toContain(v.kpi);
    expect(w.offer.length).toBeLessThanOrEqual(MAX_VALUE_CHARS);
    expect(workedOutputs(['offer', 'something_else'], v)).toBeNull();
    expect(workedOutputs([], v)).toBeNull();
  });
  it('AC-13: every SLN generate step after Week 0 has a worked example', () => {
    const gens = (SLN_PROJECT_PATH as unknown as { levels: { week: number; activities: { flow?: { steps: { kind: string; outputs?: { key: string }[] }[] }[] }[] }[] }).levels
      .filter(l => l.week > 0).flatMap(l => l.activities).flatMap(a => a.flow ?? []).flatMap(f => f.steps).filter(st => st.kind === 'generate');
    expect(gens.length).toBeGreaterThan(0);
    for (const g of gens) expect(workedOutputs(g.outputs!.map(o => o.key), EXAMPLE_VALUES)).not.toBeNull();
  });
});

describe('AC-14: thinking stages inside each build, not a separate design activity', () => {
  const t = pathTemplate('sln-da-real-project-v1')!;
  const levels = checkPath(t.path, 6).path!.levels;
  const build: Record<number, string> = { 0: 'talk-to-ai', 1: 'first-answers', 2: 'clean-data', 3: 'weekly-report', 4: 'live-dashboard', 5: 'ai-assistant', 6: 'ship-demo' };
  const act = (week: number) => levels.find(l => l.week === week)!.activities.find(a => a.key === build[week])!;
  const stepsOf = (week: number) => flatSteps(act(week)).map(f => f.step as PathStep & Record<string, string & string[]>);
  it('AC-14: no separate system design season, no design activity, and learners never see the word "design" as a label', () => {
    expect(pathTemplate('sln-system-design-v1')).toBeNull();
    for (const l of levels) {
      expect(l.activities.some(a => a.key.startsWith('design-')), `week ${l.week}`).toBe(false);
      for (const a of l.activities) expect(JSON.stringify([a.title, a.purpose, a.whereYouAre, a.nextUp, a.flow.map(s => s.name), flatSteps(a).map(f => f.step.title)])).not.toMatch(/design it first|system design|designer/i);
    }
  });
  it('AC-14: each build starts by thinking it through with a step-by-step prompt; Levels 1–6 end with explaining it to an AI interviewer', () => {
    for (const l of levels) expect(stepsOf(l.week).some(s => s.kind === 'prompt' && /think step by step/i.test(s.prompt)), `week ${l.week}`).toBe(true);
    for (const w of [1, 2, 3, 4, 5]) expect(act(w).flow[0].name, `week ${w}`).toBe('Think it through');
    for (const w of [1, 2, 3, 4, 5, 6]) {
      const last = act(w).flow[act(w).flow.length - 1];
      const iv = flatSteps(act(w)).map(f => f.step as PathStep & Record<string, string>).filter(s => s.kind === 'prompt' && /ONE AT A TIME/.test(s.prompt));
      expect(iv, `week ${w}`).toHaveLength(1);
      for (const habit of ['vague problem', 'technical depth', 'explaining clearly', 'taking hints']) expect(iv[0].prompt).toContain(habit);
      expect(last.steps[last.steps.length - 1].kind).toBe('proof');
    }
  });
  it('AC-14: Levels 1, 3, 4 and 5 each have a Colab lab before the build: code, experiments and a shared-notebook proof', () => {
    for (const w of [1, 3, 4, 5]) {
      const s = stepsOf(w);
      const lab = s.find(x => x.kind === 'read' && /^Lab [A-D] code$/.test(x.title))!;
      expect(lab, `week ${w}`).toBeTruthy();
      expect(lab.code.length).toBeGreaterThan(400);
      expect(lab.code).not.toContain('{{');
      expect(s.some(x => x.kind === 'do' && x.title === 'Experiments')).toBe(true);
      expect(s.some(x => x.kind === 'proof' && x.hosts.includes('colab.research.google.com'))).toBe(true);
      expect(act(w).flow.findIndex(st => st.name.startsWith('Try it: Lab'))).toBeLessThan(3);
    }
  });
});

describe('AC-15: a long pasted answer is checked quickly', () => {
  const chatgpt = ('**Step 1: Understand the data**\r\n\r\n\r\n   The   clinic   has   visits.   \n' + 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(40) + '\n\n\n\n').repeat(6) + 'FINAL ANSWER: repeat visits rose 12%.';
  it('AC-15: the AI sees a compact copy: blank runs and extra spaces squeezed, at most PROOF_AI_CHARS, start and end kept', () => {
    const s = proofForAi(chatgpt);
    expect(s.length).toBeLessThanOrEqual(PROOF_AI_CHARS + 80);
    expect(s).not.toMatch(/\n{3,}/);
    expect(s).not.toMatch(/ {2,}/);
    expect(s.startsWith('**Step 1: Understand the data**')).toBe(true);
    expect(s).toContain('FINAL ANSWER: repeat visits rose 12%.');
    expect(s).toMatch(/characters cut/);
    expect(proofForAi('  short answer  ')).toBe('short answer');
  });
  it('AC-15: the proof prompt carries the compact copy, not the whole paste', () => {
    const p = proofPrompt({ kind: 'proof', title: 'T', body: 'B', checklist: ['x'], proofKind: 'text', hosts: [], minChars: 20 } as unknown as Extract<PathStep, { kind: 'proof' }>, {}, chatgpt);
    expect(p.user.length).toBeLessThan(PROOF_AI_CHARS + 600);
  });
  it('AC-15: a slow AI check gives up within the time budget, well under the browser\'s 30 seconds', async () => {
    expect(PROOF_AI_MS).toBeLessThanOrEqual(20_000);
    expect(await withinTime(Promise.resolve('ok'), 50)).toBe('ok');
    expect(await withinTime(new Promise(r => setTimeout(() => r('late'), 200)), 20)).toBeNull();
    expect(await withinTime(Promise.reject(new Error('down')), 50)).toBeNull();
  });
});

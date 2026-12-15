// docs/RESOURCES_MODULE_SPEC.md: Recall Cards (pure rules and the PDF; no database).
import { describe, it, expect } from 'vitest';
import { buildLevelPack, buildActivityPack, packWordCount, type LevelFacts, type ActivityFact } from '@/lib/resources/packCore';
import { renderLevelPdf } from '@/lib/resources/pdf';

const quiz = (n: number) => Array.from({ length: n }, (_, i) => ({ q: `Question ${i + 1} about classes?`, options: ['right', 'wrong'], answer: 0, why: 'Because.' }));
const act = (idx: number, kind: string, title: string, state: ActivityFact['state'], data: Record<string, unknown>, cfg: Record<string, unknown> = {}): ActivityFact => ({ idx, kind, title, state, data, cfg: { estMinutes: 20, ...cfg }, minutesSpent: null });

function facts(over: Partial<LevelFacts> = {}): LevelFacts {
  return {
    learner: 'Roopa Manidi', journey: 'Presentations', levelIdx: 1, levelTitle: 'Framing the Story', levelState: 'approved',
    activities: [
      act(1, 'briefing', 'Mission Briefing', 'completed', { choice: 1 }, { check: { answer: 1 } }),
      act(2, 'learn', 'Learn', 'completed', { score: 70 }, { passPct: 60, quiz: quiz(5), lessons: [{ title: 'Audience first', body: 'Know who is listening.' }, { title: 'One idea per slide', body: 'Keep it simple.' }, { title: 'Show, do not tell', body: 'Use visuals.' }] }),
      act(3, 'explore', 'Explore', 'completed', { right: 1, attested: true }, { questions: quiz(3), passMin: 1, repo: { fullName: 'acme/slides' } }),
      act(4, 'build', 'Build: your first deck outline', 'completed', { brief: { tool: 'ChatGPT', iterations: [{ prompt: 'a' }, { prompt: 'b' }, { prompt: 'c' }] } }, { iterations: 3 }),
      act(5, 'proof', 'Submit Proof', 'completed', { submissionId: 's1' }),
      act(6, 'boss', 'Evaluation + Boss Challenge', 'completed', {}, { scenarios: [1, 2, 3, 4, 5] }),
    ],
    attempts: 2, review: { verdict: 'approved', score: 78, rubric: { correctness: 4, clarity: 2, completeness: 3 }, passThreshold: 3, feedback: 'Good structure. Your key message is hard to find on slide 2. Add a clear headline.', ai: false },
    boss: { best: 4, total: 5, attempts: 2 }, minutesSpent: 150, estMinutes: 120, goal: 'get_job', previous: null, generatedOn: '2026-11-29', ...over,
  };
}
const perfect = (): LevelFacts => facts({
  activities: [
    act(1, 'briefing', 'Mission Briefing', 'completed', { choice: 1 }, { check: { answer: 1 } }),
    act(2, 'learn', 'Learn', 'completed', { score: 100 }, { passPct: 60, quiz: quiz(5), lessons: [{ title: 'Audience first', body: 'x.' }] }),
    act(3, 'explore', 'Explore', 'completed', { right: 3, attested: true }, { questions: quiz(3), passMin: 1 }),
    act(4, 'build', 'Build: deck', 'completed', { brief: { iterations: [{}, {}, {}] } }, { iterations: 3 }),
    act(5, 'proof', 'Submit Proof', 'completed', { submissionId: 's1' }),
    act(6, 'boss', 'Evaluation + Boss Challenge', 'completed', {}, { scenarios: [1, 2, 3, 4, 5] }),
  ],
  attempts: 1, review: { verdict: 'approved', score: 95, rubric: { correctness: 5, clarity: 5, completeness: 4 }, passThreshold: 3, feedback: 'Excellent.', ai: true }, boss: { best: 5, total: 5, attempts: 1 }, minutesSpent: 100,
});
const lines = (p: ReturnType<typeof buildLevelPack>) => [...p.learned, ...p.missed.flatMap(m => [m.text, m.why]), ...p.improve.flatMap(i => [i.action, i.how]), ...p.lastTime.map(l => l.text), p.scenario];

describe('level recall card', () => {
  it('AC-3: a short, structured sheet: six-node strip, ring, and the three panels within the limits', () => {
    const p = buildLevelPack(facts());
    expect(p.title).toBe('Presentations · Level 1'); expect(p.subtitle).toMatch(/Framing the Story/);
    expect(p.strip).toHaveLength(6); expect(p.ring).toEqual({ done: 6, total: 6 });
    expect(p.learned.length).toBeGreaterThan(0); expect(p.learned.length).toBeLessThanOrEqual(5);
    expect(p.missed.length).toBeLessThanOrEqual(4); expect(p.improve.length).toBeLessThanOrEqual(3);
    for (const l of lines(p)) expect(l.length).toBeLessThanOrEqual(90);
    expect(packWordCount(p)).toBeLessThanOrEqual(220);
  });

  it('AC-5: everything the learner missed shows with a reason, worst first, with an action for each', () => {
    const p = buildLevelPack(facts());
    const text = p.missed.map(m => `${m.text} ${m.why}`).join(' | ');
    expect(text).toMatch(/clarity/i); expect(text).toMatch(/70%/); expect(text).toMatch(/1 of 3/); expect(text).toMatch(/4 of 5/);
    expect(p.missed[0].text).toMatch(/clarity/i);          // a rubric dimension below the pass line comes first
    expect(p.missed.find(m => /clarity/i.test(m.text))?.why).toMatch(/headline|slide 2|key message/i); // the reviewer's own words
    expect(p.improve).toHaveLength(3);
    expect(p.improve[0].action).toMatch(/clarity/i); expect(p.improve.every(i => i.how.length > 8)).toBe(true);
    expect(p.strip.find(s => s.idx === 2)?.status).toBe('revisit'); expect(p.strip.find(s => s.idx === 1)?.status).toBe('solid');
    expect(p.strip.find(s => s.idx === 4)?.status).toBe('solid');
  });

  it('AC-5: skipped work and extra attempts are missed too; a learner with no gaps is told so and gets stretch items', () => {
    const skipped = facts(); skipped.activities[2] = act(3, 'explore', 'Explore', 'skipped', {});
    expect(buildLevelPack(skipped).missed.map(m => m.text).join(' ')).toMatch(/skipped/i);
    const p = buildLevelPack(perfect());
    expect(p.missed).toEqual([]); expect(p.noGaps).toBe(true);
    expect(p.improve.length).toBeGreaterThanOrEqual(1); expect(p.improve[0].action).toMatch(/portfolio|explain|stretch/i);
    expect(p.learned.length).toBeGreaterThanOrEqual(3);
  });

  it('AC-5b: last time to this time compares the same measures, and is absent with no previous level', () => {
    expect(buildLevelPack(facts()).lastTime).toEqual([]);
    const prev = facts({ levelIdx: 0, review: { verdict: 'approved', score: 70, rubric: { correctness: 4, clarity: 2, completeness: 2 }, passThreshold: 3, feedback: '', ai: true } });
    prev.activities[1] = act(2, 'learn', 'Learn', 'completed', { score: 60 }, { passPct: 60, quiz: quiz(5), lessons: [] });
    const now = facts({ previous: prev, review: { verdict: 'approved', score: 90, rubric: { correctness: 4, clarity: 4, completeness: 2 }, passThreshold: 3, feedback: 'Good.', ai: true } });
    now.activities[1] = act(2, 'learn', 'Learn', 'completed', { score: 90 }, { passPct: 60, quiz: quiz(5), lessons: [] });
    const lt = buildLevelPack(now).lastTime;
    expect(lt.find(l => /clarity/i.test(l.text))?.status).toBe('improved');
    expect(lt.find(l => /completeness/i.test(l.text))?.status).toBe('still');
    expect(lt.find(l => /quiz/i.test(l.text))?.status).toBe('improved');
    expect(lt.length).toBeLessThanOrEqual(3);
  });

  it('AC-5c: the learner goal shows and shapes the stretch items', () => {
    expect(buildLevelPack(facts()).goalLabel).toBe('Get a job');
    expect(buildLevelPack({ ...perfect(), goal: 'upskill_at_work' }).improve[0].action).toMatch(/work/i);
    expect(buildLevelPack({ ...perfect(), goal: null }).goalLabel).toBeNull();
  });

  it('describes where the learner is now, including a level not yet started', () => {
    expect(buildLevelPack(facts()).scenario).toMatch(/approved/i);
    const started = facts({ levelState: 'in_progress' }); started.activities = started.activities.map((a, i) => (i < 3 ? a : { ...a, state: i === 3 ? 'in_progress' : 'pending', data: {} }));
    const sp = buildLevelPack(started); expect(sp.scenario).toMatch(/activity 4 of 6/i); expect(sp.scenario).toMatch(/Build/); expect(sp.ring).toEqual({ done: 3, total: 6 });
    const fresh = facts({ levelState: 'available', review: null, boss: null, attempts: 0 }); fresh.activities = fresh.activities.map(a => ({ ...a, state: 'pending', data: {} }));
    const fp = buildLevelPack(fresh); expect(fp.scenario).toMatch(/not started/i); expect(fp.missed).toEqual([]); expect(fp.ring.done).toBe(0);
  });

  it('check yourself: up to three recall questions from the level quiz, with answers', () => {
    const p = buildLevelPack(facts());
    expect(p.check.length).toBeGreaterThan(0); expect(p.check.length).toBeLessThanOrEqual(3);
    expect(p.check[0].q).toMatch(/Question/); expect(p.check[0].a).toBe('right');
  });
});

describe('exact mistakes (P1)', () => {
  const withWrong = (): LevelFacts => { const f = facts(); f.activities[1] = act(2, 'learn', 'Learn', 'completed', { score: 60, wrong: [1, 3] }, { passPct: 60, quiz: quiz(5), lessons: [{ title: 'Audience first', body: '' }] }); f.activities[2] = act(3, 'explore', 'Explore', 'completed', { right: 1, attested: true, wrong: [0, 2] }, { questions: quiz(3), passMin: 1, repo: { fullName: 'acme/slides' } }); return f; };

  it('AC-14: the quiz names the questions that were wrong, and the action says how many to redo', () => {
    const p = buildLevelPack(withWrong());
    const quizMiss = p.missed.find(m => /^Quiz/.test(m.text))!;
    expect(quizMiss.text).toBe('Quiz 60%: 2 wrong');
    expect(quizMiss.why).toMatch(/Question 2 about classes/); expect(quizMiss.why).toMatch(/\+1 more/);
    for (const m of p.missed) expect(m.why.length).toBeLessThanOrEqual(90);
    const exploreMiss = p.missed.find(m => /^Code-reading/.test(m.text))!;
    expect(exploreMiss.text).toBe('Code-reading 1 of 3: 2 wrong');
    expect(p.improve.map(i => i.action).join(' | ')).toMatch(/Redo the 2 questions you missed/);
  });

  it('AC-14: a passing score with a wrong answer is still listed, and the activity is not marked solid', () => {
    const f = facts(); f.activities[1] = act(2, 'learn', 'Learn', 'completed', { score: 90, wrong: [4] }, { passPct: 60, quiz: quiz(5), lessons: [] });
    const p = buildLevelPack(f);
    expect(p.strip.find(s => s.idx === 2)?.status).toBe('done');
    expect(p.missed.map(m => m.text).join(' ')).toMatch(/Quiz 90%: 1 wrong/);
    const clean = facts(); clean.activities[1] = act(2, 'learn', 'Learn', 'completed', { score: 100, wrong: [] }, { passPct: 60, quiz: quiz(5), lessons: [{ title: 'Audience first', body: '' }] });
    expect(buildLevelPack(clean).strip.find(s => s.idx === 2)?.status).toBe('solid');
  });

  it('AC-14: Check yourself puts the questions the learner got wrong first', () => {
    const p = buildLevelPack(withWrong());
    expect(p.check).toHaveLength(3);
    expect(p.check[0].q).toMatch(/Question 2/); expect(p.check[1].q).toMatch(/Question 4/); expect(p.check[2].q).toMatch(/Question 1/);
  });

  it('AC-14: older records without a wrong list behave as before', () => {
    const p = buildLevelPack(facts());
    expect(p.missed.find(m => /^Quiz/.test(m.text))?.text).toBe('Quiz 70%');
  });

  it('AC-14: the activity card shows the exact questions too', () => {
    const a = buildActivityPack(withWrong(), 2)!;
    expect(a.missed[0].why).toMatch(/Question 2/); expect(a.improve[0].action).toMatch(/Redo the 2 questions/);
  });
});

describe('my plan for next time (P1b)', () => {
  it('AC-15: the learner\'s own actions show on the card, open first, at most five', () => {
    const f = facts({ plan: [{ text: 'Write one headline per slide', status: 'done' }, { text: 'Ask a mentor to check slide 2', status: 'open' }, { text: 'Skip it', status: 'dropped' }, { text: 'Practise the pitch aloud twice', status: 'open' }] });
    const p = buildLevelPack(f);
    expect(p.plan.map(a => a.text)).toEqual(['Ask a mentor to check slide 2', 'Practise the pitch aloud twice', 'Write one headline per slide']); // open first, dropped hidden
    expect(buildLevelPack(facts({ plan: Array.from({ length: 9 }, (_, i) => ({ text: `Action ${i}`, status: 'open' as const })) })).plan).toHaveLength(5);
    expect(buildLevelPack(facts()).plan).toEqual([]);
  });

  it('AC-15: last time to this time includes what the learner planned, done or still open', () => {
    const prev = facts({ levelIdx: 0, plan: [{ text: 'Write one headline per slide', status: 'done' }, { text: 'Ask a mentor to check slide 2', status: 'open' }, { text: 'Dropped idea', status: 'dropped' }] });
    const lt = buildLevelPack(facts({ previous: prev })).lastTime;
    expect(lt.find(l => /headline per slide/.test(l.text))?.status).toBe('improved');
    expect(lt.find(l => /mentor to check/.test(l.text))?.status).toBe('still');
    expect(lt.some(l => /Dropped idea/.test(l.text))).toBe(false);
    expect(lt[0].text).toMatch(/You planned/); // still-open items come first
    expect(lt.length).toBeLessThanOrEqual(3);
    for (const l of lt) expect(l.text.length).toBeLessThanOrEqual(90);
  });

  it('AC-15: long or odd action text is kept short on the card', () => {
    const p = buildLevelPack(facts({ plan: [{ text: 'x'.repeat(300), status: 'open' }] }));
    expect(p.plan[0].text.length).toBeLessThanOrEqual(90);
  });
});

describe('activity recall card', () => {
  it('AC-4: one activity: what I did, learned, missed, improve, and time against the estimate', () => {
    const a = buildActivityPack(facts(), 2)!;
    expect(a.title).toMatch(/Learn/); expect(a.status).toBe('revisit');
    expect(a.did).toMatch(/70%/);
    expect(a.missed.length).toBeGreaterThanOrEqual(1); expect(a.improve.length).toBeGreaterThanOrEqual(1);
    expect(buildActivityPack(facts(), 4)!.learned.join(' ')).toMatch(/prompt/i);
    expect(buildActivityPack(facts(), 99)).toBeNull();
    for (const l of [...a.learned, ...a.missed.flatMap(m => [m.text, m.why]), ...a.improve.flatMap(i => [i.action, i.how])]) expect(l.length).toBeLessThanOrEqual(90);
  });
});

async function pdfText(bytes: Uint8Array) {
  const spec = 'pdfjs-dist/legacy/build/pdf.mjs';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjs: any = await import(spec);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) { const tc = await (await doc.getPage(n)).getTextContent(); text += tc.items.map((i: { str: string }) => i.str).join(' ') + '\n'; }
  return { pages: doc.numPages as number, text };
}
/** Text lines that sit on top of each other: any two text items on one page whose baselines are within 8 points yet whose boxes overlap sideways. */
async function collisions(bytes: Uint8Array) {
  const spec = 'pdfjs-dist/legacy/build/pdf.mjs';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjs: any = await import(spec);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
  const hits: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const items = ((await (await doc.getPage(n)).getTextContent()).items as { str: string; transform: number[]; width: number }[]).filter(i => i.str.trim());
    for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
      const A = items[a], B = items[b]; const dy = Math.abs(A.transform[5] - B.transform[5]);
      const overlapX = Math.min(A.transform[4] + A.width, B.transform[4] + B.width) - Math.max(A.transform[4], B.transform[4]);
      if (dy > 0.5 && dy < 8 && overlapX > 2) hits.push(`p${n}: "${A.str.slice(0, 30)}" over "${B.str.slice(0, 30)}"`);
    }
  }
  return hits;
}
/** The furthest right edge, and lowest line, of any text on any page (A4 is 595 x 842 points). */
async function extent(bytes: Uint8Array) {
  const spec = 'pdfjs-dist/legacy/build/pdf.mjs';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfjs: any = await import(spec);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
  let right = 0, top = 842;
  for (let n = 1; n <= doc.numPages; n++) { const tc = await (await doc.getPage(n)).getTextContent(); for (const i of tc.items as { str: string; transform: number[]; width: number }[]) { if (!i.str.trim()) continue; right = Math.max(right, i.transform[4] + i.width); top = Math.min(top, i.transform[5]); } }
  return { right, lowest: top, pages: doc.numPages as number };
}

const acts = (f: ReturnType<typeof facts>) => f.activities.map(x => buildActivityPack(f, x.idx)!);
const render = (f: ReturnType<typeof facts>) => renderLevelPdf(buildLevelPack(f), acts(f));

describe('one PDF per level', () => {
  it('AC-3: one real PDF of at most three pages covers the card, every activity, the plan and the check', async () => {
    const f = facts();
    const bytes = await render(f);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const { pages, text } = await pdfText(bytes);
    expect(pages).toBeLessThanOrEqual(3);
    for (const w of ['I LEARNED', 'I MISSED', 'IMPROVE NEXT TIME', 'Presentations', 'Roopa Manidi', 'Get a job', 'ACTIVITIES', 'MY PLAN FOR NEXT TIME', 'CHECK YOURSELF']) expect(text).toContain(w);
    for (const a of acts(f)) expect(text).toContain(a.title);
    expect(text).toMatch(/clarity/i);
    expect(text.length).toBeLessThan(4200);
  });

  it('AC-4: each activity shows its status, what was done, and its first thing to improve', async () => {
    const f = facts(); const { text } = await pdfText(await render(f));
    const a = acts(f).find(x => x.improve.length)!;
    expect(text).toContain(a.did.slice(0, 20));
    expect(text).toContain(a.improve[0].action.slice(0, 20));
  });

  it('AC-15: the PDF lists the learner\'s own plan', async () => {
    const { text } = await pdfText(await render(facts({ plan: [{ text: 'Ask a mentor to check slide 2', status: 'open' }, { text: 'Write one headline per slide', status: 'done' }] })));
    expect(text).toContain('MY PLAN'); expect(text).toContain('Ask a mentor to check slide 2'); expect(text).toContain('Write one headline per slide');
  });

  it('a level with no gaps and one not yet started still render', async () => {
    expect((await pdfText(await render(perfect()))).text).toMatch(/no gaps/i);
    const fresh = facts({ levelState: 'available', review: null, boss: null, attempts: 0 }); fresh.activities = fresh.activities.map(a => ({ ...a, state: 'pending', data: {} }));
    expect((await pdfText(await render(fresh))).pages).toBeLessThanOrEqual(3);
  });

  it('AC-17: very long English text never runs off the page edge or onto extra pages', async () => {
    const long = 'Rewrite the opening slide so the key message is one clear headline that a busy manager can read in five seconds flat';
    const f = facts({
      learner: 'Roopa Manidi Venkata Subramanyam Raghavendra Rao', journey: 'Presentations that persuade busy managers every time',
      levelTitle: 'Framing the Story for a Sceptical Executive Audience with Limited Time', plan: [{ text: long.slice(0, 140), status: 'open' }, { text: long.slice(0, 140), status: 'done' }, { text: long.slice(0, 140), status: 'open' }],
      previous: facts({ levelIdx: 0, review: { verdict: 'approved', score: 60, rubric: { clarity: 2, correctness: 3 }, passThreshold: 3, feedback: `Your message is hard to find. ${long}.`, ai: false } }),
    });
    f.activities[3].title = 'Build: your first deck outline for a quarterly business review with several long sections';
    const bytes = await render(f);
    const e = await extent(bytes);
    expect(e.right).toBeLessThanOrEqual(595.28 - 24);
    expect(e.pages).toBeLessThanOrEqual(3);
    expect(await collisions(bytes)).toEqual([]); // no line prints on top of another (a long title once did)
  });
});

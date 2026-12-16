/**
 * What a learner reads on a day page (pure, no database).
 * The trainer's day document holds an answer key and a full worked solution. A learner must not get either as text
 * they can paste. This keeps the problem, the idea, and the task. In "Let's solve it" it keeps the prose and replaces
 * each code block with its comment lines as a plan, so the learner writes the code. The answer key and the full
 * solution go to a reviewer-only copy.
 */

const ANSWER_KEY = /^##\s+Check yourself\b/i;
const SOLVE = /^##\s+Let'?s solve it\b/i;
const EXPECTED = /^\*\*Expected:\*\*/i;
const FENCE = /^```/;
const COMMENT = /(?:^|\s)(?:#|--|\/\/)\s?(.*)$/;

export type SplitDay = { learner: string; reviewer: string };

/** The plan from a code block: its comment lines in order. Code lines are dropped. */
export function planFromCode(lines: string[]): string[] {
  const steps: string[] = [];
  for (const l of lines) {
    const m = COMMENT.exec(l);
    if (!m) continue;
    const text = m[1].trim().replace(/[.:]$/, '');
    if (text) steps.push(text);
  }
  return steps;
}

function planLines(steps: string[]): string[] {
  if (!steps.length) return ['Write the code yourself, one step at a time. Run each step and check its output before you go on.'];
  return ['Write the code yourself. Use these steps as your plan, and run each one before you go on:', ...steps.map((s, i) => `${i + 1}. ${s}`)];
}

export function splitDayForLearner(body: string): SplitDay {
  const learner: string[] = [];
  const reviewer: string[] = [];
  let section: 'normal' | 'answer' | 'solve' = 'normal';
  let inFence = false;
  let fence: string[] = [];

  for (const line of body.split('\n')) {
    if (/^##\s/.test(line)) {
      section = ANSWER_KEY.test(line) ? 'answer' : SOLVE.test(line) ? 'solve' : 'normal';
      reviewer.push(line);
      if (section === 'normal' || section === 'solve') learner.push(line);
      continue;
    }
    if (section === 'answer') { reviewer.push(line); continue; }
    if (EXPECTED.test(line)) { reviewer.push(line); continue; }
    if (section === 'solve' && FENCE.test(line)) {
      reviewer.push(line);
      if (inFence) { learner.push(...planLines(planFromCode(fence))); learner.push(''); fence = []; }
      inFence = !inFence;
      continue;
    }
    reviewer.push(line);
    if (section === 'solve' && inFence) { fence.push(line); continue; }
    learner.push(line);
  }
  return {
    learner: learner.join('\n').replace(/\n{3,}/g, '\n\n'),
    reviewer: reviewer.join('\n').replace(/\n{3,}/g, '\n\n'),
  };
}

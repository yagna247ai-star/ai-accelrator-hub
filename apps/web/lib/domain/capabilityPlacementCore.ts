/**
 * Capability placement and harder tiers, pure rules (docs/CAPABILITY_PLACEMENT_SPEC.md §3). No database, no network.
 * Self-ratings, the placement bank and its grading, skill scores, tier templates and decisions, and hardening.
 * The placement answers live only here, on the server: placementQuestions() never returns them.
 */
import { SKILLS, levelSkillMap, type Skill, type LevelInput } from './capabilityCore';
import type { GuidedStep, DoItem } from './guidedSteps';

export { SKILLS, type Skill };
export const isSkill = (s: unknown): s is Skill => typeof s === 'string' && (SKILLS as readonly string[]).includes(s);

/* ---------- §3.1 self-rating ---------- */

export const RATING_LABELS = ['None', 'Basic', 'Working', 'Strong'] as const;
export const RATING_SCORE = [0, 33, 67, 100] as const;

/** AC-1: ratings (0..3 per skill) to stored scores. Unrated skills give no row. Unknown skills or values are a problem. */
export function ratingRows(ratings: unknown): { rows: { skill: Skill; score: number }[] } | { problem: string } {
  if (!ratings || typeof ratings !== 'object' || Array.isArray(ratings)) return { problem: 'Send a rating for each skill you want to rate.' };
  const rows: { skill: Skill; score: number }[] = [];
  for (const [k, v] of Object.entries(ratings as Record<string, unknown>)) {
    if (!isSkill(k)) return { problem: `Unknown skill: ${k.slice(0, 40)}` };
    if (v === null || v === undefined) continue;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 3) return { problem: 'A rating is None, Basic, Working or Strong.' };
    rows.push({ skill: k, score: RATING_SCORE[v] });
  }
  return { rows: SKILLS.flatMap(s => rows.filter(r => r.skill === s)) };
}

/* ---------- §3.2 placement check ---------- */

type Question = { q: string; choices: string[]; answer: number };

/** Four questions per skill (decision E10). The answer index never leaves the server. */
export const PLACEMENT_BANK: Record<Skill, Question[]> = {
  'SQL': [
    { q: 'Which clause keeps only the rows that match a condition, before any grouping?', choices: ['ORDER BY', 'WHERE', 'HAVING', 'LIMIT'], answer: 1 },
    { q: 'You grouped sales by city. Which clause keeps only cities with total sales over 1,000?', choices: ['WHERE', 'DISTINCT', 'HAVING', 'ORDER BY'], answer: 2 },
    { q: 'orders LEFT JOIN customers returns…', choices: ['only orders that have a matching customer', 'only customers with no orders', 'every customer, even without orders', 'every order, with customer columns empty when there is no match'], answer: 3 },
    { q: 'How do COUNT(email) and COUNT(*) differ?', choices: ['COUNT(email) skips rows where email is NULL', 'They always give the same number', 'COUNT(*) skips rows with any NULL', 'COUNT(email) counts only different emails'], answer: 0 },
  ],
  'Python': [
    { q: 'What does len([3, 5, 7]) return?', choices: ['15', '7', '3', '2'], answer: 2 },
    { q: "In pandas, what does df[df['sales'] > 100] give you?", choices: ['A new column called sales', 'The rows where sales is more than 100', 'The table sorted by sales', 'The table without the sales column'], answer: 1 },
    { q: 'x = [1, 2, 3]; y = x; y.append(4). What is len(x) now?', choices: ['4', '3', 'An error', '1'], answer: 0 },
    { q: "What does df.groupby('city')['sales'].sum() return?", choices: ['The number of cities', 'The largest single sale', 'Sales sorted by city name', 'Total sales for each city'], answer: 3 },
  ],
  'Data cleaning': [
    { q: 'Two rows have the same customer, date, item and amount. What are they most likely?', choices: ['An outlier', 'A duplicate to check and remove', 'A missing value', 'A primary key'], answer: 1 },
    { q: 'An age column has the value 250. What is the best first step?', choices: ['Delete the whole column', 'Replace every age with the average', 'Check the source and treat it as a likely error', 'Leave it, it is data'], answer: 2 },
    { q: 'When is filling a missing number with the median better than the mean?', choices: ['When the column has a few extreme values', 'When nothing is missing', 'When the column is text', 'Never, they are the same'], answer: 0 },
    { q: '" Delhi", "delhi" and "DELHI" show up as three cities. What fixes it?', choices: ['Delete those rows', 'Average the three', 'Leave them as they are', 'Trim the spaces and use one letter case'], answer: 3 },
  ],
  'Data modelling and pipelines': [
    { q: 'In a star schema, what does the fact table hold?', choices: ['Descriptive details such as product names only', 'Measured events such as sale amounts, with keys to the dimensions', 'Only dates', 'The dashboard layout'], answer: 1 },
    { q: 'What does ETL stand for?', choices: ['Edit, Test, Launch', 'Export, Table, Link', 'Extract, Transform, Load', 'Evaluate, Train, Learn'], answer: 2 },
    { q: 'What belongs in a product dimension table?', choices: ['Product name, category and brand', 'Each sale amount', 'Daily totals only', 'User passwords'], answer: 0 },
    { q: 'Why should a pipeline step give the same result when it runs twice?', choices: ['It runs faster', 'It uses less memory', 'There is no reason', 'A re-run must not add duplicate rows'], answer: 3 },
  ],
  'Visualisation': [
    { q: 'Which chart best shows monthly sales across one year?', choices: ['Pie chart', 'Line chart', 'Scatter plot', 'A table of order IDs'], answer: 1 },
    { q: 'Which chart best compares total sales of five regions?', choices: ['A pie with 30 slices', 'A line chart of order IDs', 'A bar chart', 'A world map'], answer: 2 },
    { q: 'When is a pie chart a poor choice?', choices: ['With many categories of similar size', 'With two parts of a whole', 'When the parts add up to 100%', 'When there is a title'], answer: 0 },
    { q: 'In Power BI, what is a DAX measure?', choices: ['A colour theme', 'A page of the report', 'A file you import', 'A calculation worked out for whatever filters the visual shows'], answer: 3 },
  ],
  'Machine learning': [
    { q: 'Predicting the price of a house is which kind of problem?', choices: ['Classification', 'Regression', 'Clustering', 'Sorting'], answer: 1 },
    { q: 'Why keep a test set aside?', choices: ['To make training faster', 'To raise accuracy on the training data', 'To see how the model does on data it has not seen', 'To remove missing values'], answer: 2 },
    { q: 'A model scores 99% on training data and 60% on test data. What is happening?', choices: ['Overfitting', 'Underfitting', 'It is a perfect model', 'The test set is too large'], answer: 0 },
    { q: 'Only 1% of patients have a disease. Why is accuracy alone misleading?', choices: ['Accuracy cannot be computed', 'The data is too small', 'It is not misleading', 'A model that always says "no" is 99% accurate'], answer: 3 },
  ],
  'AI for analytics': [
    { q: 'Which prompt is most likely to give a useful summary of a sales table?', choices: ['"Summarise this."', 'One that gives the role, the data, the question and the format you want', 'The same request in capital letters', '"Tell me something interesting."'], answer: 1 },
    { q: 'An AI tool gives a number you cannot find in your data. What do you do?', choices: ['Trust it, AI is good at maths', 'Publish it with a note', 'Check it against the data before you use it', 'Ask the AI to sound more confident'], answer: 2 },
    { q: 'Should you paste customer phone numbers into a public chatbot?', choices: ['No. Remove or mask personal data first', 'Yes, it is private', 'Only if the list is short', 'Only for internal reports'], answer: 0 },
    { q: 'What does "hallucination" mean for an AI model?', choices: ['The model is slow', 'The model refuses to answer', 'The model translates text', 'The model states something false as if it were true'], answer: 3 },
  ],
  'Data fundamentals': [
    { q: 'What is the median of 2, 4 and 100?', choices: ['35.3', '4', '100', '2'], answer: 1 },
    { q: 'What is a CSV file?', choices: ['An image', 'A database server', 'Plain text rows with values separated by commas', 'A formatted workbook with formulas'], answer: 2 },
    { q: 'What is the average of 10, 20 and 30?', choices: ['20', '30', '60', '15'], answer: 0 },
    { q: 'In Excel, which function finds a value in a table by matching a key?', choices: ['SUM', 'CONCAT', 'TRIM', 'XLOOKUP'], answer: 3 },
  ],
  'Communication': [
    { q: 'What should the first line of a report for a busy manager say?', choices: ['How the data was collected', 'The main finding and what to do about it', 'A list of data sources', 'A thank-you note'], answer: 1 },
    { q: 'You show a chart to stakeholders. What do you do?', choices: ['Read out every number', 'Show it without a title', 'Say in one sentence what it shows', 'Use ten colours so it stands out'], answer: 2 },
    { q: 'Your result is uncertain. What do you say?', choices: ['How sure you are, and why', 'Nothing, it looks weak', 'Present it as certain', 'Delete the result'], answer: 0 },
    { q: 'Which sentence is a useful insight?', choices: ['"Here is some data."', '"Numbers changed this month."', '"See the chart."', '"Sales fell 12% in March, mostly in the north; restock the top three items there."'], answer: 3 },
  ],
};

export const PLACEMENT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** AC-2: the questions and choices only. */
export function placementQuestions(skill: Skill): { q: string; choices: string[] }[] {
  return PLACEMENT_BANK[skill].map(({ q, choices }) => ({ q, choices: [...choices] }));
}

/** AC-3: the share correct, 0 to 100. A wrong-length or malformed answer list gives null. */
export function gradePlacement(skill: Skill, answers: unknown): { score: number; correct: number; total: number } | null {
  const bank = PLACEMENT_BANK[skill];
  if (!Array.isArray(answers) || answers.length !== bank.length) return null;
  if (!answers.every((a, i) => typeof a === 'number' && Number.isInteger(a) && a >= 0 && a < bank[i].choices.length)) return null;
  const correct = answers.filter((a, i) => a === bank[i].answer).length;
  return { score: Math.round((correct / bank.length) * 100), correct, total: bank.length };
}

/** AC-4: when the next attempt opens, or null when it is open now. */
export function nextPlacementAt(last: Date | null | undefined, now: Date): Date | null {
  if (!last) return null;
  const at = new Date(last.getTime() + PLACEMENT_COOLDOWN_MS);
  return at.getTime() > now.getTime() ? at : null;
}

/* ---------- §3.3 skill score ---------- */

export type Evidence = { placement: Partial<Record<Skill, number>>; resume: Partial<Record<Skill, 'claimed' | 'unconfirmed'>>; self: Partial<Record<Skill, number>> };
export type SkillScore = { skill: Skill; score: number; placement: number | null; resume: 'claimed' | 'unconfirmed' | null; self: number | null };

/** AC-5: round(0.7 × placement + 0.2 × resume + 0.1 × self); resume claimed 100, unconfirmed 50; missing evidence 0. */
export function skillScores(e: Evidence): SkillScore[] {
  return SKILLS.map(skill => {
    const p = e.placement[skill] ?? null, r = e.resume[skill] ?? null, s = e.self[skill] ?? null;
    const rv = r === 'claimed' ? 100 : r === 'unconfirmed' ? 50 : 0;
    return { skill, score: Math.round(0.7 * (p ?? 0) + 0.2 * rv + 0.1 * (s ?? 0)), placement: p, resume: r, self: s };
  });
}

/** Resume claims are stored per level; a skill counts as claimed when any level claims it, else unconfirmed. */
export function resumeBySkill(rows: { skill: string; status: string }[]): Evidence['resume'] {
  const out: Evidence['resume'] = {};
  for (const r of rows) {
    if (!isSkill(r.skill)) continue;
    if (r.status === 'claimed') out[r.skill] = 'claimed';
    else if (r.status === 'unconfirmed' && !out[r.skill]) out[r.skill] = 'unconfirmed';
  }
  return out;
}

/* ---------- §3.4 tier templates, §3.5 assignment ---------- */

export type TierRules = { plans: boolean; code: boolean; fixes: boolean; samples: boolean };
export const ALL_RULES: TierRules = { plans: true, code: true, fixes: true, samples: true };
export type TierTemplate = { name: string; skill: Skill; threshold: number; rules: TierRules; active: boolean };
export type Tier = 'standard' | 'advanced';

export const TIER_NAMES: Record<Skill, string> = {
  'SQL': 'Advanced SQL Analyst',
  'Python': 'Python Data Developer',
  'Data cleaning': 'Data Quality Specialist',
  'Data modelling and pipelines': 'Data Pipeline Engineer',
  'Visualisation': 'BI Developer',
  'Machine learning': 'ML Practitioner',
  'AI for analytics': 'AI Analytics Specialist',
  'Data fundamentals': 'Senior Data Analyst',
  'Communication': 'Insights Lead',
};
export const DEFAULT_THRESHOLD = 70;

/** AC-6: the default advanced tier of a level: main skill from its title, else its first mapped skill; none when unmapped. */
export function defaultTemplate(level: LevelInput, mapped: Skill[]): TierTemplate | null {
  const fromTitle = levelSkillsInTitle(level.title);
  const skill = fromTitle[0] ?? mapped[0];
  if (!skill) return null;
  return { name: TIER_NAMES[skill], skill, threshold: DEFAULT_THRESHOLD, rules: { ...ALL_RULES }, active: true };
}

/** Skills named in a title, in SKILLS order (the same lexicon as Phase 1, through its level map). */
function levelSkillsInTitle(title: string): Skill[] {
  return levelSkillMap([{ code: '_', title, topics: [] }]).map._ ?? [];
}

/** AC-13: a template from staff input, or the reason it is refused. */
export function templateFrom(input: unknown): { template: TierTemplate } | { problem: string } {
  const i = (input ?? {}) as Record<string, unknown>;
  const name = typeof i.name === 'string' ? i.name.trim() : '';
  if (name.length < 3 || name.length > 60) return { problem: 'The tier name is 3 to 60 characters.' };
  if (!isSkill(i.skill)) return { problem: 'Choose one of the nine skills.' };
  const th = i.threshold;
  if (typeof th !== 'number' || !Number.isInteger(th) || th < 1 || th > 100) return { problem: 'The threshold is a whole number from 1 to 100.' };
  const r = (i.rules ?? {}) as Record<string, unknown>;
  if (typeof r !== 'object' || Array.isArray(r) || !(['plans', 'code', 'fixes', 'samples'] as const).every(k => typeof r[k] === 'boolean')) return { problem: 'Each rule is on or off.' };
  if (typeof i.active !== 'boolean') return { problem: 'Say whether the tier is on or off.' };
  return { template: { name, skill: i.skill, threshold: th, rules: { plans: !!r.plans, code: !!r.code, fixes: !!r.fixes, samples: !!r.samples }, active: i.active } };
}

export function parseRules(raw: string | null | undefined): TierRules {
  try { const r = JSON.parse(raw ?? '{}'); return { plans: r.plans !== false, code: r.code !== false, fixes: r.fixes !== false, samples: r.samples !== false }; }
  catch { return { ...ALL_RULES }; }
}

/** AC-7: advanced when the template is on and the main skill's score meets the threshold. */
export function decideTier(template: TierTemplate | null, scores: SkillScore[]): Tier {
  if (!template || !template.active) return 'standard';
  const s = scores.find(x => x.skill === template.skill)?.score ?? 0;
  return s >= template.threshold ? 'advanced' : 'standard';
}

/* ---------- §3.6 hardening ---------- */

export const PLAN_LINE = 'Work out the steps yourself. Use the big idea above, then check your work with the steps below.';
const CODE_LANGS = new Set(['sql', 'python', 'dax', 'm', 'excel']);

/** AC-11 (plans): the "Let's solve it" section becomes one line. The heading and every other section stay. */
export function hardenLesson(body: string, rules: TierRules): string {
  if (!rules.plans) return body;
  const lines = body.split('\n');
  const out: string[] = [];
  let inPlan = false, inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const heading = !inFence && /^##\s/.test(line);
    if (heading && /^##\s+Let['’]s solve it\s*$/i.test(line)) { out.push(line, PLAN_LINE, ''); inPlan = true; continue; }
    if (heading) inPlan = false;
    if (!inPlan) out.push(line);
  }
  return out.join('\n');
}

/** AC-11 (code, fixes, samples): a guided step for the advanced tier. The check is never changed. */
export function hardenStep(step: GuidedStep, rules: TierRules): GuidedStep {
  const s: GuidedStep = { ...step };
  if (rules.code) {
    delete s.code;
    s.do = step.do.map((d): DoItem => {
      if (typeof d === 'string' || !d.cmd || !CODE_LANGS.has((d.lang ?? '').toLowerCase())) return d;
      const { cmd: _cmd, lang: _lang, ...rest } = d;
      return rest;
    });
  }
  if (rules.fixes) delete s.fix;
  if (rules.samples) delete s.see;
  s.check = step.check;
  return s;
}

/** AC-10: a learner may only step down. */
export const learnerMayChoose = (tier: unknown): tier is 'standard' => tier === 'standard';

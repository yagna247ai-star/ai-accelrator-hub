/**
 * Season path template, pure rules (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md §3, §4). No database, "now" is passed in.
 * One shape for every hackathon season: levels (one per week) ▸ activities ▸ stages ▸ cards. The content lives in
 * the season's config under `path`; only the learner's card progress is stored elsewhere.
 */
import { z } from 'zod';

const text = (max: number) => z.string().trim().min(1, 'This cannot be empty.').max(max, `Keep this under ${max} characters.`);
const opt = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`).default('');

export const cardSchema = z.object({
  title: text(120),
  body: text(2000),
  whatItIs: z.string().trim().max(400).optional(),
});
export const stageSchema = z.object({ name: text(40), cards: z.array(cardSchema).min(1, 'A stage needs at least one card.').max(20) });

// ── Step activities (docs/HACKATHON_SEASON_PROJECT_SPEC.md §2) ───────────────────────────────────────────────

const https = z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'Use a full https:// link.');
const valueKey = z.string().regex(/^[a-z][a-z0-9_]{0,29}$/, 'Keys are lowercase letters, numbers and _ (start with a letter).');
const stepBase = { title: text(120), body: opt(3000), takeaway: opt(300), code: opt(4000) };
export const stepSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('read'), ...stepBase }),
  z.object({ kind: z.literal('do'), ...stepBase, instructions: z.array(text(400)).max(15).default([]), link: z.object({ label: text(60), url: https }).optional() }),
  z.object({ kind: z.literal('prompt'), ...stepBase, prompt: text(4000) }),
  z.object({ kind: z.literal('check'), ...stepBase, items: z.array(text(160)).min(1, 'A check step needs at least one item.').max(10) }),
  z.object({
    kind: z.literal('ask'), ...stepBase,
    fields: z.array(z.object({
      key: valueKey, label: text(160), kind: z.enum(['text', 'long', 'choice']).default('text'),
      options: z.array(text(80)).max(12).default([]), required: z.boolean().default(true), placeholder: opt(160),
    })).min(1, 'An ask step needs at least one question.').max(12),
  }),
  z.object({
    kind: z.literal('generate'), ...stepBase,
    instruction: text(3000),
    outputs: z.array(z.object({ key: valueKey, label: text(80), long: z.boolean().default(false) })).min(1, 'A generate step needs at least one output.').max(12),
  }),
  z.object({
    kind: z.literal('proof'), ...stepBase,
    proofKind: z.enum(['link', 'text']).default('link'),
    hosts: z.array(z.string().trim().min(3).max(80)).max(10).default([]),
    minChars: z.number().int().min(0).max(2000).default(20),
    checklist: z.array(text(200)).min(1, 'A proof step needs at least one thing to check.').max(8),
    example: opt(600),
  }),
]);
export const stepStageSchema = z.object({ name: text(40), steps: z.array(stepSchema).min(1, 'A stage needs at least one step.').max(20) });
export type PathStep = z.infer<typeof stepSchema>;

export const activitySchema = z.object({
  key: z.string().regex(/^[a-z0-9-]{2,40}$/, 'Use 2 to 40 lowercase letters, numbers or dashes.'),
  title: text(120),
  kind: z.enum(['cards', 'task', 'steps']),
  minutes: z.number().int().min(1).max(240).default(20),
  points: z.number().int().min(0, 'Points are 0 to 100.').max(100, 'Points are 0 to 100.').default(20),
  purpose: opt(800), // "What this activity is for"
  whatYouDo: opt(400), // "What you do here"
  youGet: opt(200), // the timeline's "You get: …"
  youLeaveWith: z.array(text(160)).max(8).default([]),
  stages: z.array(stageSchema).max(6).default([]),
  // steps activities: the session-post layout (spec §2.3)
  whereYouAre: opt(600),
  flow: z.array(stepStageSchema).max(8).default([]),
  referenceUrl: https.optional(),
  nextUp: opt(300),
});

export const levelSchema = z.object({
  week: z.number().int().min(0, 'Levels are numbered from 0 (Week 0).').max(6, 'A season has at most 6 levels after Week 0.'),
  title: text(120),
  subtitle: opt(300),
  words: z.array(z.object({ term: text(40), meaning: text(240) })).max(10).default([]),
  getReady: z.array(z.object({ item: text(120), why: z.string().trim().max(240).optional() })).max(8).default([]),
  classHours: z.number().min(0).max(8).default(0),
  agenda: z.array(z.object({ title: text(120), minutes: z.number().int().min(1).max(480) })).max(10).default([]),
  activities: z.array(activitySchema).min(1, 'A level needs at least one activity.').max(8),
});

export const pathSchema = z.object({
  template: text(60),
  name: opt(60), // shown as the chip on activity pages, e.g. "SLN Season"
  levels: z.array(levelSchema).min(1).max(7),
});

export type PathCard = z.infer<typeof cardSchema>;
export type PathStage = z.infer<typeof stageSchema>;
export type PathActivity = z.infer<typeof activitySchema>;
export type PathLevel = z.infer<typeof levelSchema>;
export type SeasonPath = z.infer<typeof pathSchema>;
export type SeasonPathInput = z.input<typeof pathSchema>;

export type PathProblem = { where: string; message: string };

const levelName = (levels: unknown, i: number) => {
  const w = Array.isArray(levels) ? (levels[i] as { week?: unknown } | undefined)?.week : undefined;
  return typeof w === 'number' ? `Level ${w}` : `Level ${i + 1}`;
};

/** Where a schema issue is, in staff words: "Level 2 · Activity 3 · title". */
function whereOf(input: unknown, path: (string | number)[]): string {
  const levels = (input as { levels?: unknown } | null)?.levels;
  const parts: string[] = [];
  for (let k = 0; k < path.length; k++) {
    const p = path[k];
    if (p === 'levels' && typeof path[k + 1] === 'number') { parts.push(levelName(levels, path[k + 1] as number)); k++; continue; }
    if (p === 'activities' && typeof path[k + 1] === 'number') { parts.push(`Activity ${(path[k + 1] as number) + 1}`); k++; continue; }
    if (p === 'stages' && typeof path[k + 1] === 'number') { parts.push(`Stage ${(path[k + 1] as number) + 1}`); k++; continue; }
    if (p === 'cards' && typeof path[k + 1] === 'number') { parts.push(`Card ${(path[k + 1] as number) + 1}`); k++; continue; }
    if (p === 'flow' && typeof path[k + 1] === 'number') { parts.push(`Stage ${(path[k + 1] as number) + 1}`); k++; continue; }
    if (p === 'steps' && typeof path[k + 1] === 'number') { parts.push(`Step ${(path[k + 1] as number) + 1}`); k++; continue; }
    if (typeof p === 'number') { parts.push(`item ${p + 1}`); continue; }
    parts.push(String(p));
  }
  return parts.join(' · ') || 'Path';
}

/** Rules a schema cannot express (AC-8): one level per week, inside the season, unique keys, cards for a cards activity. */
export function pathRuleProblems(path: SeasonPath, weeks: number): PathProblem[] {
  const out: PathProblem[] = [];
  const seen = new Set<number>();
  for (const l of path.levels) {
    const where = `Level ${l.week}`;
    if (seen.has(l.week)) out.push({ where, message: 'There is more than one Level with this number.' });
    seen.add(l.week);
    if (l.week > weeks) out.push({ where, message: `This season has ${weeks} weeks, so it has no Level ${l.week}.` });
    const keys = new Set<string>();
    let tasks = 0;
    l.activities.forEach((a, i) => {
      const aw = `${where} · Activity ${i + 1}`;
      if (keys.has(a.key)) out.push({ where: aw, message: `The key "${a.key}" is used twice in this Level.` });
      keys.add(a.key);
      if (a.kind === 'cards' && a.stages.length === 0) out.push({ where: aw, message: 'A cards activity needs at least one stage with cards.' });
      if (a.kind === 'steps' && a.flow.length === 0) out.push({ where: aw, message: 'A steps activity needs at least one stage with steps.' });
      if (a.kind === 'task') tasks++;
    });
    if (tasks > 1) out.push({ where, message: 'A Level has at most one task activity: the week\'s build task.' });
    if (l.week === 0 && tasks > 0) out.push({ where, message: 'Week 0 has no build task: weekly tasks start in Level 1.' });
  }
  return out;
}

/** AC-8: check a whole path; every problem is listed with its place, and nothing is returned unless all is well. */
export function checkPath(input: unknown, weeks: number): { path: SeasonPath | null; problems: PathProblem[] } {
  const r = pathSchema.safeParse(input);
  if (!r.success) {
    const problems = r.error.issues.map(i => ({ where: whereOf(input, i.path as (string | number)[]), message: i.message }));
    return { path: null, problems };
  }
  const problems = pathRuleProblems(r.data, weeks);
  return problems.length ? { path: null, problems } : { path: r.data, problems: [] };
}

// ── Card format (§3.7) ────────────────────────────────────────────────────────────────────────────────────────

export type CardFormatProblem = { line: number; message: string };
const WHAT = /^what it is:\s*/i;

/** AC-7: "## Stage", "### Card", a "What it is:" line, and text. Problems come with their line number (1-based). */
export function parseCards(src: string): { stages: PathStage[]; problems: CardFormatProblem[] } {
  const stages: { name: string; line: number; cards: { title: string; line: number; body: string[]; whatItIs?: string }[] }[] = [];
  const problems: CardFormatProblem[] = [];
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = raw.trimEnd();
    if (/^###\s+/.test(line)) {
      const title = line.replace(/^###\s+/, '').trim();
      if (!stages.length) { problems.push({ line: n, message: 'A card must be inside a stage. Start with "## Stage name".' }); return; }
      stages[stages.length - 1].cards.push({ title, line: n, body: [] });
      return;
    }
    if (/^##\s+/.test(line)) { stages.push({ name: line.replace(/^##\s+/, '').trim(), line: n, cards: [] }); return; }
    if (!line.trim()) { const c = stages.at(-1)?.cards.at(-1); if (c && c.body.length) c.body.push(''); return; }
    const card = stages.at(-1)?.cards.at(-1);
    if (!card) { problems.push({ line: n, message: 'Text must come after a card title ("### Card title").' }); return; }
    if (WHAT.test(line.trim())) { card.whatItIs = line.trim().replace(WHAT, ''); return; }
    card.body.push(line.trim());
  });
  for (const s of stages) {
    if (!s.name) problems.push({ line: s.line, message: 'A stage needs a name after "##".' });
    if (s.name.length > 40) problems.push({ line: s.line, message: 'Keep a stage name under 40 characters.' });
    if (!s.cards.length) problems.push({ line: s.line, message: `The stage "${s.name}" has no cards.` });
    for (const c of s.cards) {
      if (!c.title) problems.push({ line: c.line, message: 'A card needs a title after "###".' });
      if (c.title.length > 120) problems.push({ line: c.line, message: 'Keep a card title under 120 characters.' });
      if (!c.body.join('\n').trim()) problems.push({ line: c.line, message: `The card "${c.title}" has no text.` });
    }
  }
  if (!stages.length && !problems.length) problems.push({ line: 1, message: 'Add at least one stage ("## Stage name") with one card ("### Card title").' });
  const out: PathStage[] = stages.map(s => ({
    name: s.name,
    cards: s.cards.map(c => ({ title: c.title, body: c.body.join('\n').trim(), ...(c.whatItIs ? { whatItIs: c.whatItIs } : {}) })),
  }));
  return { stages: problems.length ? [] : out, problems };
}

/** The same stages back as the text staff edit. parseCards(cardsToText(x)) gives x again. */
export function cardsToText(stages: PathStage[]): string {
  return stages.map(s => [`## ${s.name}`, ...s.cards.map(c => [`### ${c.title}`, c.body, ...(c.whatItIs ? [`What it is: ${c.whatItIs}`] : [])].join('\n'))].join('\n\n')).join('\n\n');
}

// ── Progress (§3.2, §3.5) ─────────────────────────────────────────────────────────────────────────────────────

/** Unique within a season: "<week>-<key>". */
export const activityKey = (week: number, key: string) => `${week}-${key}`;

export type FlatCard = { index: number; stage: number; stageName: string; stageCards: number; inStage: number; card: PathCard };

/** Cards in reading order, numbered across stages. */
export function flatCards(a: Pick<PathActivity, 'stages'>): FlatCard[] {
  const out: FlatCard[] = [];
  a.stages.forEach((s, si) => s.cards.forEach((card, ci) => out.push({ index: out.length, stage: si, stageName: s.name, stageCards: s.cards.length, inStage: ci, card })));
  return out;
}

export function parseSeen(json: string | null | undefined): number[] {
  try { const v = JSON.parse(json ?? '[]'); return Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x) && x >= 0))].sort((x, y) => x - y) : []; }
  catch { return []; }
}

/** AC-3: mark one card read. Complete only when every card is read. A card outside the activity is refused. */
export function markRead(seen: number[], card: number, total: number): { seen: number[]; complete: boolean } {
  if (!Number.isInteger(card) || card < 0 || card >= total) throw new RangeError('Unknown card.');
  const next = [...new Set([...seen.filter(x => x < total), card])].sort((x, y) => x - y);
  return { seen: next, complete: next.length === total };
}

/** AC-4: points are given once per learner, season and activity, never again after a reset. */
export const seasonXpKey = (seasonId: string, key: string, userId: string) => `season:${seasonId}:${key}:${userId}`;

/** The first card not yet read, so the stepper opens where the learner left off (0 when all are read). */
export function firstUnread(seen: number[], total: number): number {
  for (let i = 0; i < total; i++) if (!seen.includes(i)) return i;
  return 0;
}

/** Per stage: cards read out of total, for the stage tabs ("Skills 5/5"). */
export function stageCounts(a: Pick<PathActivity, 'stages'>, seen: number[]): { name: string; read: number; total: number; first: number }[] {
  const flat = flatCards(a);
  return a.stages.map((s, si) => {
    const inStage = flat.filter(f => f.stage === si);
    return { name: s.name, read: inStage.filter(f => seen.includes(f.index)).length, total: s.cards.length, first: inStage[0]?.index ?? 0 };
  });
}

// ── Dates and batches ────────────────────────────────────────────────────────────────────────────────────────

const IST = 330 * 60_000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Sun 6 Dec" in India time, for level tabs. */
export function shortDay(d: Date): string {
  const w = new Date(d.getTime() + IST);
  return `${DAYS[w.getUTCDay()]} ${w.getUTCDate()} ${MONTHS[w.getUTCMonth()]}`;
}

/** "6 Dec 2026" in India time, for batch dates. */
export function longDay(d: Date): string {
  const w = new Date(d.getTime() + IST);
  return `${w.getUTCDate()} ${MONTHS[w.getUTCMonth()]} ${w.getUTCFullYear()}`;
}

/** AC-12: batches of the same template, newest first; the one being viewed is marked current. */
export function orderBatches<T extends { startsAt: Date; id: string }>(rows: T[], currentId: string): (T & { current: boolean })[] {
  return [...rows].sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime()).map(r => ({ ...r, current: r.id === currentId }));
}

/** The level to show: the one asked for when it exists, else the latest opened, else the first. */
export function pickLevel(levels: { week: number; state: 'locked' | 'open' | 'closed' }[], asked: number | null): number {
  if (asked !== null && levels.some(l => l.week === asked)) return asked;
  const opened = levels.filter(l => l.state !== 'locked');
  return (opened.at(-1) ?? levels[0])?.week ?? 1;
}

/**
 * Open season (HACKATHON_OPEN_SEASON_SPEC AC-5): with no course, a Level's weekly task is done when every other
 * activity of that Level is complete. A Level with only the task never completes by itself.
 */
export function openTaskStatus(level: { week: number; activities: { key: string; kind: string }[] }, completed: Set<string>): 'done' | 'to_do' {
  const others = level.activities.filter(a => a.kind !== 'task');
  return others.length > 0 && others.every(a => completed.has(activityKey(level.week, a.key))) ? 'done' : 'to_do';
}

/** AC-6: a task activity counts as done when its submission is approved (or the activity needs no review). */
export const taskDone = (status: string | null | undefined) => status === 'approved' || status === 'done';

// ── Template files and institution templates (spec §9) ───────────────────────────────────────────────────────

export const TEMPLATE_FILE_FORMAT = 'aihub-season-template';
export const templateTaskSchema = z.object({
  week: z.number().int().min(1).max(6),
  title: text(120),
  brief: z.string().trim().max(4000).default(''),
  levelCode: z.string().trim().min(1).max(40),
  activityIdx: z.number().int().min(1).max(6).default(5),
});
export type TemplateTask = z.infer<typeof templateTaskSchema>;
export const templateMetaSchema = z.object({ name: text(80), description: opt(400) });

/** AC-15: what Export writes. Import reads the same shape back. */
export function toTemplateFile(t: { name: string; description: string; path: SeasonPath; tasks: TemplateTask[] }) {
  return { format: TEMPLATE_FILE_FORMAT, version: 1, name: t.name, description: t.description, path: t.path, tasks: t.tasks };
}

/** AC-16: read an imported file or pasted text; every problem is listed, nothing is returned unless all is well. */
export function parseTemplateFile(src: string, weeks = 6): { file: { name: string; description: string; path: SeasonPath; tasks: TemplateTask[] } | null; problems: PathProblem[] } {
  let raw: unknown;
  try { raw = JSON.parse(src); } catch { return { file: null, problems: [{ where: 'File', message: 'This is not a season template file (it is not valid JSON).' }] }; }
  const o = (raw ?? {}) as Record<string, unknown>;
  if (o.format !== TEMPLATE_FILE_FORMAT) return { file: null, problems: [{ where: 'File', message: `This is not a season template file (expected format "${TEMPLATE_FILE_FORMAT}").` }] };
  if (o.version !== 1) return { file: null, problems: [{ where: 'File', message: 'This template file was made by a newer version. Export it again from the same hub version.' }] };
  const problems: PathProblem[] = [];
  const meta = templateMetaSchema.safeParse({ name: o.name, description: o.description ?? '' });
  if (!meta.success) for (const i of meta.error.issues) problems.push({ where: `Template · ${i.path.join('.')}`, message: i.message });
  const tasks = z.array(templateTaskSchema).max(6).safeParse(o.tasks ?? []);
  if (!tasks.success) for (const i of tasks.error.issues) problems.push({ where: `Weekly task ${typeof i.path[0] === 'number' ? i.path[0] + 1 : ''} · ${i.path.slice(1).join('.')}`.trim(), message: i.message });
  const p = checkPath(o.path, weeks);
  problems.push(...p.problems);
  if (problems.length || !meta.success || !tasks.success || !p.path) return { file: null, problems };
  return { file: { name: meta.data.name, description: meta.data.description, path: p.path, tasks: tasks.data }, problems: [] };
}

/** A safe file name for a download: "sln-data-season.season-template.json". */
export const templateFileName = (name: string) => `${(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'season')}.season-template.json`;

/** Codes of institution templates never clash with the built-in ones. */
export const customTemplateCode = (name: string, suffix: string) => `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'template'}-${suffix}`;


// ── Steps, project values, AI replies and proof checks (docs/HACKATHON_SEASON_PROJECT_SPEC.md) ─────────────

export type FlatStep = { index: number; stage: number; stageName: string; stageSteps: number; inStage: number; step: PathStep };

/** Steps in order, numbered across stages ("Step 3 of 18"). */
export function flatSteps(a: Pick<PathActivity, 'flow'>): FlatStep[] {
  const out: FlatStep[] = [];
  a.flow.forEach((s, si) => s.steps.forEach((step, ci) => out.push({ index: out.length, stage: si, stageName: s.name, stageSteps: s.steps.length, inStage: ci, step })));
  return out;
}

/** How many items an activity has to finish: cards or steps. */
export const activityTotal = (a: Pick<PathActivity, 'kind' | 'stages' | 'flow'>) => (a.kind === 'cards' ? flatCards(a).length : a.kind === 'steps' ? flatSteps(a).length : 0);

/** Per stage for a steps activity: done out of total. */
export function flowCounts(a: Pick<PathActivity, 'flow'>, seen: number[]) {
  const flat = flatSteps(a);
  return a.flow.map((s, si) => { const f = flat.filter(x => x.stage === si); return { name: s.name, read: f.filter(x => seen.includes(x.index)).length, total: f.length, first: f[0]?.index ?? 0 }; });
}

export const FILL_IN = 'FILL IN';
export type Values = Record<string, string>;
export const MAX_VALUES = 40, MAX_VALUE_CHARS = 600;
const KEY = /^[a-z][a-z0-9_]{0,29}$/;

/** AC-2: {{key}} becomes the participant's value; a missing one shows FILL IN. Unknown braces stay as typed. */
export const fill = (t: string | null | undefined, v: Values) => (t ?? "").replace(/\{\{\s*([a-z][a-z0-9_]{0,29})\s*\}\}/g, (_m, k: string) => (v[k]?.trim() ? v[k].trim() : FILL_IN));

/**
 * One worked micro-niche, used on screen in place of a value the participant has not set yet, so a step reads like a real
 * project instead of a blank. Shown as "[e.g. …]" so it is clearly an example. Never sent to the AI (see fill above).
 */
export const EXAMPLE_VALUES: Values = {
  niche: 'Repeat-visit reports for 2-chair dental clinics in Kukatpally, Hyderabad',
  client: 'Smile Care, a 2-chair dental clinic in Kukatpally',
  city: 'Hyderabad',
  problem: 'About 4 in 10 patients never come back for their 6-month check-up, and the clinic finds out months later',
  why_you: 'I did billing at a hospital for 3 years, and my cousin runs a dental clinic',
  solution: 'A weekly list of patients due for a check-up, and a live dashboard of repeat visits, built from the clinic billing sheet',
  kpi: 'repeat visits per month',
  dataset: 'the billing sheet: date, patient ID, treatment, bill amount, payment mode, doctor',
  price: '₹4,000 for the first month, then ₹1,500 a month',
  reach: 'my cousin runs a dental clinic; two of her friends run clinics nearby',
  work: 'billing executive at a hospital',
  industry: 'dental and medical clinics',
};
export const EXAMPLE_OPEN = '[e.g. ';

/** AC-2 (on screen): like fill, but a missing value shows the worked example as "[e.g. …]"; a key with no example shows FILL IN. */
export const fillShown = (t: string | null | undefined, v: Values) => (t ?? "").replace(/\{\{\s*([a-z][a-z0-9_]{0,29})\s*\}\}/g, (_m, k: string) =>
  (v[k]?.trim() ? v[k].trim() : EXAMPLE_VALUES[k] ? `${EXAMPLE_OPEN}${EXAMPLE_VALUES[k]}]` : FILL_IN));

/** Does shown text still carry an example or a FILL IN the participant should replace? */
export const needsOwnValues = (t: string) => t.includes(EXAMPLE_OPEN) || t.includes(FILL_IN);

/** The value keys a text uses, for the "From your earlier work" panel. */
export const keysIn = (t: string) => [...new Set([...t.matchAll(/\{\{\s*([a-z][a-z0-9_]{0,29})\s*\}\}/g)].map(m => m[1]))];

export function parseValues(json: string | null | undefined): Values {
  try {
    const o = JSON.parse(json ?? '{}');
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    return Object.fromEntries(Object.entries(o).filter(([k, v]) => KEY.test(k) && typeof v === 'string').map(([k, v]) => [k, (v as string).slice(0, MAX_VALUE_CHARS)]));
  } catch { return {}; }
}

/** AC-4: merge new values over old ones. Keys and lengths are checked; more than 40 keys is refused. */
export function mergeValues(old: Values, add: Record<string, unknown>): { values: Values | null; problem: string | null } {
  const next: Values = { ...old };
  for (const [k, v] of Object.entries(add)) {
    if (!KEY.test(k)) return { values: null, problem: `"${k}" is not a valid value name.` };
    if (typeof v !== 'string') return { values: null, problem: `"${k}" must be text.` };
    const t = v.trim();
    if (t.length > MAX_VALUE_CHARS) return { values: null, problem: `Keep "${k}" under ${MAX_VALUE_CHARS} characters.` };
    next[k] = t;
  }
  if (Object.keys(next).length > MAX_VALUES) return { values: null, problem: `A participant can keep at most ${MAX_VALUES} project values.` };
  return { values: next, problem: null };
}

/** AC-4: answers for an ask step: only its own fields, required ones filled, choices from the list. */
export function askAnswers(step: Extract<PathStep, { kind: 'ask' }>, input: Record<string, unknown>): { answers: Values | null; problems: string[] } {
  const answers: Values = {}; const problems: string[] = [];
  for (const f of step.fields) {
    const v = typeof input[f.key] === 'string' ? (input[f.key] as string).trim() : '';
    if (!v && f.required) { problems.push(`${f.label}: please answer this.`); continue; }
    if (v && f.kind === 'choice' && f.options.length && !f.options.includes(v)) { problems.push(`${f.label}: pick one of the options.`); continue; }
    if (v.length > MAX_VALUE_CHARS) { problems.push(`${f.label}: keep it under ${MAX_VALUE_CHARS} characters.`); continue; }
    answers[f.key] = v;
  }
  return problems.length ? { answers: null, problems } : { answers, problems };
}

/** Pull the first JSON object out of an AI reply (it may be wrapped in a code fence or text). */
export function jsonIn(text: string): Record<string, unknown> | null {
  const t = text.replace(/```(?:json)?/gi, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { const o = JSON.parse(t.slice(a, b + 1)); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; }
}

/** AC-5: only the step's output keys are taken from the AI reply, as trimmed text. Null when nothing usable came back. */
export function aiValues(text: string, outputs: { key: string }[]): Values | null {
  const o = jsonIn(text);
  if (!o) return null;
  const out: Values = {};
  for (const { key } of outputs) {
    const v = o[key];
    const s = typeof v === 'string' ? v : typeof v === 'number' ? String(v) : Array.isArray(v) ? v.filter(x => typeof x === 'string').join('; ') : '';
    if (s.trim()) out[key] = s.trim().slice(0, MAX_VALUE_CHARS);
  }
  return Object.keys(out).length === outputs.length ? out : null;
}

/** The instruction an AI gets for a generate step: the participant's values plus the outputs to return as JSON. */
export function generatePrompt(step: Extract<PathStep, { kind: 'generate' }>, values: Values): { system: string; user: string } {
  return {
    system: 'You help a participant in a data analytics hackathon in India plan a real client project. Use only what the participant told you. Write simple Indian English, rupees for money, short sentences. Never invent facts about real companies. Reply with one JSON object and nothing else.',
    user: `${fill(step.instruction, values)}\n\nWhat the participant told us (JSON): ${JSON.stringify(values)}\n\nReturn a JSON object with exactly these keys: ${step.outputs.map(o => `"${o.key}" (${o.label})`).join(', ')}. Each value is plain text.`,
  };
}

export const PROOF_PASS = 6, PROOF_TRIES_PER_DAY = 10;

/** AC-6: rule checks before any AI: https link from an allowed host, or enough text. */
export function proofRules(step: Extract<PathStep, { kind: 'proof' }>, content: string): string[] {
  const c = content.trim();
  if (step.proofKind === 'link') {
    if (!/^https:\/\/\S+$/.test(c)) return ['Paste the full link, starting with https://'];
    let host = '';
    try { host = new URL(c).hostname.toLowerCase(); } catch { return ['That link does not open. Copy it again from the address bar.']; }
    if (step.hosts.length && !step.hosts.some(h => host === h || host.endsWith(`.${h}`))) return [`Use a link from ${step.hosts.join(' or ')}.`];
    return [];
  }
  if (c.length < step.minChars) return [`Write a little more: at least ${step.minChars} characters.`];
  return [];
}

/** The AI check: score 0–10 against the step's checklist, with fixes. */
/** AC-15: at most this many characters of a proof go to the AI, and the check gives up after this long. */
export const PROOF_AI_CHARS = 2500;
export const PROOF_AI_MS = 20_000;

/**
 * AC-15: a compact copy of a proof for the AI. Pasted chat answers carry blank runs, padding and long middles: squeeze
 * the whitespace, then keep the start and the end (where the result usually is) and say how much was cut.
 */
export function proofForAi(content: string, max = PROOF_AI_CHARS): string {
  const s = content.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (s.length <= max) return s;
  const tail = Math.floor(max / 5);
  const head = max - tail;
  return `${s.slice(0, head).trimEnd()}\n[… ${s.length - head - tail} characters cut …]\n${s.slice(-tail).trimStart()}`;
}

/** AC-15: the promise's value, or null when it fails or takes longer than `ms`. */
export function withinTime<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(null), ms);
    p.then(v => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(null); });
  });
}

export function proofPrompt(step: Extract<PathStep, { kind: 'proof' }>, values: Values, content: string): { system: string; user: string } {
  return {
    system: 'You check proof of work in a data analytics hackathon. Be fair and specific. You cannot open links: judge only what is written. Score 0 to 10: 6 or more means the proof meets the checklist. Reply with one JSON object: {"score": number, "summary": string, "fixes": string[]} and nothing else. Fixes are short, concrete next actions (at most 3).',
    user: `Step: ${fill(step.title, values)}\nWhat the participant was asked to do: ${fill(step.body, values)}\nChecklist:\n${step.checklist.map((c, i) => `${i + 1}. ${fill(c, values)}`).join('\n')}\nTheir project: ${values.niche ?? ''}\n\nTheir proof (${step.proofKind}; long answers are shortened, judge what is shown):\n${proofForAi(content)}`,
  };
}

/** AC-7: read the AI's verdict. Null when it did not answer in the expected shape. */
export function proofVerdict(text: string): { score: number; summary: string; fixes: string[] } | null {
  const o = jsonIn(text);
  if (!o || typeof o.score !== 'number' || !Number.isFinite(o.score)) return null;
  const score = Math.max(0, Math.min(10, Math.round(o.score)));
  const fixes = Array.isArray(o.fixes) ? o.fixes.filter((x): x is string => typeof x === 'string').map(x => x.trim()).filter(Boolean).slice(0, 3) : [];
  return { score, summary: typeof o.summary === 'string' ? o.summary.trim().slice(0, 400) : '', fixes };
}

/** India-time day boundary for the daily try limit. */
export function istDayStart(now: Date): Date {
  const IST_MS = 330 * 60_000;
  const d = new Date(now.getTime() + IST_MS); d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - IST_MS);
}

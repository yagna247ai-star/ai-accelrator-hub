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

export const activitySchema = z.object({
  key: z.string().regex(/^[a-z0-9-]{2,40}$/, 'Use 2 to 40 lowercase letters, numbers or dashes.'),
  title: text(120),
  kind: z.enum(['cards', 'task']),
  minutes: z.number().int().min(1).max(240).default(20),
  points: z.number().int().min(0, 'Points are 0 to 100.').max(100, 'Points are 0 to 100.').default(20),
  purpose: opt(800), // "What this activity is for"
  whatYouDo: opt(400), // "What you do here"
  youGet: opt(200), // the timeline's "You get: …"
  youLeaveWith: z.array(text(160)).max(8).default([]),
  stages: z.array(stageSchema).max(6).default([]),
});

export const levelSchema = z.object({
  week: z.number().int().min(1, 'Levels are numbered from 1.').max(6, 'A season has at most 6 levels.'),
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
  levels: z.array(levelSchema).min(1).max(6),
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
      if (a.kind === 'task') tasks++;
    });
    if (tasks > 1) out.push({ where, message: 'A Level has at most one task activity: the week\'s build task.' });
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

/** AC-6: a task activity counts as done when its submission is approved (or the activity needs no review). */
export const taskDone = (status: string | null | undefined) => status === 'approved' || status === 'done';

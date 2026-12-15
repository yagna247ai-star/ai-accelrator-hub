/**
 * Learn by typing and by mistakes (docs/PYTHON_RUNNER_SPEC.md P2). Pure: no browser, no Python.
 * checkTyping compares what the learner typed with the model; plantBug makes a realistic mistake to find and fix;
 * tallyMistakes counts the errors a learner hits so practice can lean on their most common one.
 */
import { plainError } from './pyRunCore';

export const TYPE_LINES = 14;

/* ───────── reading code ───────── */
type Line = { raw: string; no: number; indent: number; key: string; body: string };

/** Splits a line into code and comment, and squeezes spaces outside quotes; ' and " are treated as the same quote. */
function squeeze(line: string): { body: string; key: string } {
  let q = ''; let body = ''; let key = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { body += c; key += c === "'" ? '"' : c; if (c === '\\') { body += line[i + 1] ?? ''; key += line[i + 1] ?? ''; i++; } else if (c === q) q = ''; continue; }
    if (c === '#') break;
    if (c === '"' || c === "'") { q = c; body += c; key += '"'; continue; }
    body += c; if (c !== ' ' && c !== '\t') key += c;
  }
  return { body: body.trimEnd(), key };
}

function codeLines(code: string): Line[] {
  return code.replace(/\r/g, '').split('\n').map((raw, i) => {
    const expanded = raw.replace(/\t/g, '    ');
    const indent = expanded.length - expanded.trimStart().length;
    const { body, key } = squeeze(expanded.trimStart());
    return { raw, no: i + 1, indent, key, body };
  }).filter(l => l.key !== '');
}

/* ───────── type it ───────── */
export type TypingKind = 'indent' | 'colon' | 'spelling' | 'extra';
export type TypingCheck = { done: boolean; matched: number; total: number; firstWrong: number | null; kind?: TypingKind; hint: string; line?: number };

const sameLine = (a: Line, b: Line) => a.indent === b.indent && a.key === b.key;

export function checkTyping(typed: string, model: string): TypingCheck {
  const m = codeLines(model), t = codeLines(typed);
  let matched = 0;
  while (matched < t.length && matched < m.length && sameLine(t[matched], m[matched])) matched++;
  const total = m.length;
  if (matched === t.length) return { done: matched === total, matched, total, firstWrong: null, hint: '' };
  const i = matched; const a = t[i]; const b = m[i];
  if (!b) return { done: false, matched, total, firstWrong: i, kind: 'extra', line: a.no, hint: `Line ${a.no}: this is more than the model has. You may have finished already. Press Run to see.` };
  let kind: TypingKind = 'spelling'; let hint: string;
  if (a.key === b.key && a.indent !== b.indent) { kind = 'indent'; hint = `Line ${a.no}: check the spaces at the start of the line. Python uses them to group lines into a block.`; }
  else if (b.key.endsWith(':') && !a.key.endsWith(':') && `${a.key}:` === b.key) { kind = 'colon'; hint = `Line ${a.no}: a line that opens a block (def, if, for, while) ends with a colon (:).`; }
  else {
    let p = 0; while (p < a.key.length && p < b.key.length && a.key[p] === b.key[p]) p++;
    hint = p > 0 ? `Line ${a.no}: something is spelled or written differently. It is right up to "${a.key.slice(0, p)}", then it differs. Compare it with the model.` : `Line ${a.no}: this line does not match the model. Compare it with the model, one word at a time.`;
  }
  return { done: false, matched, total, firstWrong: i, kind, line: a.no, hint };
}

/** The first TYPE_LINES lines are typed; the rest is given. The split never falls inside an indented block. */
export function splitForTyping(model: string, max = TYPE_LINES): { typed: string; given: string } {
  const lines = model.split('\n');
  if (lines.length <= max) return { typed: model, given: '' };
  let cut = -1;
  for (let i = max; i < lines.length; i++) if (lines[i].trim() && !/^\s/.test(lines[i])) { cut = i; break; }
  if (cut < 0 || lines.length - cut < 4) return { typed: model, given: '' };
  return { typed: lines.slice(0, cut).join('\n'), given: lines.slice(cut).join('\n') };
}

/* ───────── fix the bug ───────── */
export type BugKind = 'colon' | 'name' | 'indent' | 'number' | 'quote';
export type Bug = { code: string; kind: BugKind; note: string };

const OPENER = /^\s*(def|if|elif|else|for|while|class|try|except|finally|with)\b.*:\s*(#.*)?$/;
const KEYWORDS = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield print input len range float int str sum min max round sorted enumerate zip open list dict set abs type isinstance format self'.split(' '));

/** Positions of text outside quotes and comments: [start, end) pairs of plain code in one line. */
function plainSpans(line: string): [number, number][] {
  const out: [number, number][] = []; let q = ''; let start = 0;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '\\') i++; else if (c === q) { q = ''; start = i + 1; } continue; }
    if (c === '#') { if (i > start) out.push([start, i]); return out; }
    if (c === '"' || c === "'") { if (i > start) out.push([start, i]); q = c; }
  }
  if (!q && line.length > start) out.push([start, line.length]);
  return out;
}

const bugColon = (code: string): Bug | null => {
  const lines = code.split('\n'); const i = lines.findIndex(l => OPENER.test(l)); if (i < 0) return null;
  const at = lines[i].lastIndexOf(':'); lines[i] = lines[i].slice(0, at) + lines[i].slice(at + 1);
  return { code: lines.join('\n'), kind: 'colon', note: `The colon at the end of line ${i + 1} was removed.` };
};
const bugIndent = (code: string): Bug | null => {
  const lines = code.split('\n');
  for (let i = 1; i < lines.length; i++) if (OPENER.test(lines[i - 1]) && /^\s+\S/.test(lines[i])) { lines[i] = lines[i].trimStart(); return { code: lines.join('\n'), kind: 'indent', note: `The spaces at the start of line ${i + 1} were removed, so it no longer belongs to the block above it.` }; }
  return null;
};
const bugName = (code: string): Bug | null => {
  const lines = code.split('\n'); const defined: string[] = [];
  lines.forEach(l => { const m = /^\s*(?:def\s+(\w+)|for\s+(\w+)\s+in\b|(\w+)\s*=(?!=))/.exec(l); const n = m?.[1] ?? m?.[2] ?? m?.[3]; if (n && !KEYWORDS.has(n) && !defined.includes(n)) defined.push(n); });
  for (const name of defined) {
    const re = new RegExp(`\\b${name}\\b`, 'g'); const hits: { line: number; at: number }[] = [];
    lines.forEach((l, li) => plainSpans(l).forEach(([a, b]) => { const seg = l.slice(a, b); let m: RegExpExecArray | null; re.lastIndex = 0; while ((m = re.exec(seg))) hits.push({ line: li, at: a + m.index }); }));
    if (hits.length < 2) continue;
    const h = hits[hits.length - 1]; const typo = name.length > 1 ? name.slice(0, -1) : name + name;
    lines[h.line] = lines[h.line].slice(0, h.at) + typo + lines[h.line].slice(h.at + name.length);
    return { code: lines.join('\n'), kind: 'name', note: `The name "${name}" was misspelled as "${typo}" on line ${h.line + 1}.` };
  }
  return null;
};
const bugNumber = (code: string): Bug | null => {
  const lines = code.split('\n');
  for (let li = 0; li < lines.length; li++) for (const [a, b] of plainSpans(lines[li])) {
    const m = /(?<![\w.])(\d{2,6})(?![\w.])/.exec(lines[li].slice(a, b)); if (!m) continue;
    const at = a + m.index; const n = Number(m[1]);
    lines[li] = lines[li].slice(0, at) + String(n - 1) + lines[li].slice(at + m[1].length);
    return { code: lines.join('\n'), kind: 'number', note: `The number ${n} on line ${li + 1} was changed to ${n - 1}.` };
  }
  return null;
};
const bugQuote = (code: string): Bug | null => {
  const lines = code.split('\n');
  for (let li = 0; li < lines.length; li++) {
    const l = lines[li]; const m = /(["'])(?:\\.|(?!\1).)*\1/.exec(l); if (!m || /^\s*#/.test(l)) continue;
    const close = m.index + m[0].length - 1; lines[li] = l.slice(0, close) + l.slice(close + 1);
    return { code: lines.join('\n'), kind: 'quote', note: `The closing quote of the text on line ${li + 1} was removed.` };
  }
  return null;
};
const PLANTERS: Record<BugKind, (c: string) => Bug | null> = { colon: bugColon, name: bugName, indent: bugIndent, number: bugNumber, quote: bugQuote };
const ORDER: BugKind[] = ['colon', 'name', 'indent', 'number', 'quote'];

export const plantBug = (code: string, kind: BugKind): Bug | null => { const b = PLANTERS[kind](code); return b && b.code !== code && b.code.trim() ? b : null; };

/** The kinds that apply to this code, the learner's weak spot first. */
export function bugKinds(code: string, prefer?: BugKind | null): BugKind[] {
  const ok = ORDER.filter(k => plantBug(code, k));
  return prefer && ok.includes(prefer) ? [prefer, ...ok.filter(k => k !== prefer)] : ok;
}

/* ───────── mistakes teach ───────── */
const PRACTISE: Record<string, BugKind> = { NameError: 'name', IndentationError: 'indent', TabError: 'indent', SyntaxError: 'colon' };
export type Tally = { counts: Record<string, number>; total: number; top: string | null; tip: string; practise?: BugKind };

/** Counts the error types in a learner's error lines; the most common one gets its tip and a matching bug to practise. */
export function tallyMistakes(errors: string[]): Tally {
  const counts: Record<string, number> = {}; let total = 0;
  for (const e of errors) { const t = /^(\w*(?:Error|Exception))\b/.exec(e.trim())?.[1]; if (!t) continue; counts[t] = (counts[t] ?? 0) + 1; total++; }
  let top: string | null = null;
  for (const [k, v] of Object.entries(counts)) if (top === null || v > counts[top]) top = k;
  if (!top) return { counts, total, top: null, tip: '' };
  const practise = PRACTISE[top];
  return { counts, total, top, tip: plainError(`${top}:`).hint, ...(practise ? { practise } : {}) };
}

/**
 * Rules for the in-browser Python runner (docs/PYTHON_RUNNER_SPEC.md). Pure: no browser, no Python, no network.
 * The runner itself (Pyodide in a Web Worker) lives in public/py-worker.js and components/learn/PyRunner.tsx.
 */
import type { GuidedStep } from '@/lib/domain/guidedSteps';

export const MAX_OUTPUT = 20_000;
export const RUN_SECONDS = 20;

/** The Python a step teaches, if the browser can run it. Spark and Databricks notebooks need a cluster, so they are left alone. */
export function pythonOf(step: GuidedStep): string | null {
  const c = step.code;
  if (!c || c.lang !== 'python' || !c.text.trim()) return null;
  if (/\bpyspark\b|\bdbutils\b|\bspark\.|\bdisplay\(|\bspark\s*=/.test(c.text)) return null;
  return c.text;
}

const stripComments = (code: string) => code.split('\n').map(l => l.replace(/#.*$/, '')).join('\n');

export const usesInput = (code: string) => /\binput\s*\(/.test(stripComments(code));

/** Supported packages only, by the name Pyodide loads. A fixed order keeps the result stable. */
export function packagesFor(code: string): string[] {
  const src = stripComments(code);
  const has = (mod: string) => new RegExp(`^\\s*(?:import|from)\\s+${mod}\\b|,\\s*${mod}\\b`, 'm').test(src);
  return [has('numpy') && 'numpy', has('pandas') && 'pandas', has('sklearn') && 'scikit-learn'].filter((x): x is string => !!x);
}

export function capOutput(text: string, max = MAX_OUTPUT): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false };
  return { text: `${text.slice(0, max)}\n… (output cut: it was longer than ${max.toLocaleString('en-IN')} characters)`, truncated: true };
}

const HINTS: [RegExp, string][] = [
  [/^NameError/, 'A name is used before it is created, or it is spelled differently. Check the spelling and that the line that creates it ran first.'],
  [/^(IndentationError|TabError)/, 'Python uses the spaces at the start of a line. Keep the same number of spaces inside each block.'],
  [/^SyntaxError/, 'Python could not read this line. Look for a missing bracket, quote or colon on the line shown (or the one above it).'],
  [/^FileNotFoundError/, 'The file is not here yet. Run the earlier step that makes the file first, then run this one again.'],
  [/^ModuleNotFoundError/, 'That package is not available in the in-browser runner. Run this step on your computer instead.'],
  [/^ZeroDivisionError/, 'Something was divided by zero. Check the value you divide by.'],
  [/^KeyError/, 'That key is not in the dictionary or table. Print the keys or column names to see what is there.'],
  [/^TypeError/, 'Two values of different kinds were mixed, for example text and a number. Convert one with int(), float() or str().'],
  [/^ValueError/, 'A value could not be converted, for example text like "abc" to a number. Check the input.'],
  [/^EOFError/, 'The program asked for input() and none was left. Add one line per input() in the Inputs box.'],
];
/** One plain line (the last line of the traceback) and, for common mistakes, one sentence of help. */
export function plainError(trace: string): { line: string; hint: string } {
  const lines = trace.split('\n').map(l => l.trim()).filter(Boolean);
  const line = lines[lines.length - 1] ?? '';
  return { line, hint: HINTS.find(([re]) => re.test(line))?.[1] ?? '' };
}

/** Up to three things to try next, picked from what is really in the code. Rules, not AI. */
export function challengesFor(code: string): string[] {
  const src = stripComments(code); const out: string[] = [];
  const fn = /^\s*def\s+(\w+)\s*\(/m.exec(src)?.[1];
  const num = /(?<![\w.])(\d{2,}(?:\.\d+)?)(?![\w.])/.exec(src.replace(/(["'])(?:(?=(\\?))\2.)*?\1/g, ''))?.[1];
  const loopVar = /^\s*for\s+(\w+)\s+in\b/m.exec(src)?.[1];
  const file = /(?:read_csv|read_excel|open)\(\s*["']([^"']+)["']/.exec(src)?.[1];
  const df = /\b(\w+)\s*=\s*pd\.(?:read_csv|read_excel|DataFrame)\(/.exec(src)?.[1];
  if (fn) out.push(`Call ${fn}() with a value you choose, and predict what it returns before you run.`);
  if (num) out.push(`Change the number ${num} to something else. Predict the new output, then run.`);
  if (loopVar) out.push(`Change the list that the loop over "${loopVar}" goes through. How many times will it run now?`);
  if (file) out.push(`Print the first 3 rows or lines of ${file} before anything else, and describe what you see.`);
  if (df && out.length < 3) out.push(`Add a line that prints ${df}.shape, and say what the two numbers mean.`);
  if (/\bsklearn\b|\bfit\(/.test(src) && out.length < 3) out.push('Change the random seed or the split size and see which numbers move. Why?');
  if (!out.length) out.push('Add one print() line that shows a value you want to understand, then run.');
  return out.slice(0, 3);
}

const norm = (s: string) => s.replace(/\r/g, '').split('\n').map(l => l.trim().replace(/\s+/g, ' ')).filter(Boolean).join('\n');
/** Did the learner's prediction match the result? Blank space and line endings do not count. */
export const compare = (predicted: string, actual: string) => !!norm(predicted) && norm(predicted) === norm(actual);

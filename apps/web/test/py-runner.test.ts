// docs/PYTHON_RUNNER_SPEC.md: the rules behind the in-browser Python runner (pure; no browser, no Python).
import { describe, it, expect } from 'vitest';
import { pythonOf, usesInput, packagesFor, capOutput, plainError, challengesFor, compare, MAX_OUTPUT } from '@/lib/learn/pyRunCore';
import { GENERIC_GUIDED } from '@/lib/domain/genericGuided';
import type { GuidedStep } from '@/lib/domain/guidedSteps';

const step = (code?: { lang: string; text: string }): GuidedStep => ({ title: 't', concept: 'c', do: ['x'], code, check: { kind: 'tick', prompt: 'p' } });

describe('which steps get a runner (AC-1)', () => {
  it('a step with Python code gets that exact code; other languages and no code do not', () => {
    expect(pythonOf(step({ lang: 'python', text: 'print(1)' }))).toBe('print(1)');
    expect(pythonOf(step({ lang: 'sql', text: 'select 1' }))).toBeNull();
    expect(pythonOf(step())).toBeNull();
  });
  it('Spark notebooks are not run in the browser', () => {
    expect(pythonOf(step({ lang: 'python', text: 'df = spark.read.table("x")\ndisplay(df)' }))).toBeNull();
    expect(pythonOf(step({ lang: 'python', text: 'from pyspark.sql import functions as F' }))).toBeNull();
    expect(pythonOf(step({ lang: 'python', text: 'dbutils.fs.ls("/")' }))).toBeNull();
  });
});

describe('packages and input (AC-2, AC-3)', () => {
  it('loads only what the code imports, from the supported three', () => {
    expect(packagesFor('print(1)')).toEqual([]);
    expect(packagesFor('import pandas as pd\nimport numpy as np')).toEqual(['numpy', 'pandas']);
    expect(packagesFor('from sklearn.linear_model import LinearRegression')).toEqual(['scikit-learn']);
    expect(packagesFor('import csv, json, sqlite3\nfrom datetime import datetime')).toEqual([]);
    expect(packagesFor('# import pandas\nprint(1)')).toEqual([]);
  });
  it('knows when the code reads from input()', () => {
    expect(usesInput('x = float(input("Cash: "))')).toBe(true);
    expect(usesInput('print("no input here")')).toBe(false);
    expect(usesInput('# input() is described here\nprint(1)')).toBe(false);
  });
});

describe('output and errors (AC-4)', () => {
  it('cuts long output with a note, and leaves short output alone', () => {
    expect(capOutput('hello')).toEqual({ text: 'hello', truncated: false });
    const c = capOutput('x'.repeat(MAX_OUTPUT + 500)); expect(c.truncated).toBe(true); expect(c.text.length).toBeLessThan(MAX_OUTPUT + 200); expect(c.text).toMatch(/cut/i);
  });
  it('turns a traceback into one plain line plus a hint for the common mistakes', () => {
    const tb = 'Traceback (most recent call last):\n  File "<exec>", line 3, in <module>\nNameError: name \'total\' is not defined';
    const e = plainError(tb); expect(e.line).toBe("NameError: name 'total' is not defined"); expect(e.hint).toMatch(/spelled|defined|typo|before/i);
    expect(plainError('IndentationError: unexpected indent').hint).toMatch(/space/i);
    expect(plainError('FileNotFoundError: [Errno 44] No such file or directory: \'a.csv\'').hint).toMatch(/earlier step|make|create/i);
    expect(plainError('SomethingOdd: x').hint).toBe('');
  });
});

describe('challenges from the code itself (AC-6)', () => {
  it('names real things in the code', () => {
    const c = challengesFor('def grade(avg):\n    if avg >= 85:\n        return "A"\nfor avg in [85, 84.9, 70]:\n    print(avg, grade(avg))');
    expect(c.length).toBeGreaterThanOrEqual(1); expect(c.length).toBeLessThanOrEqual(3);
    expect(c.join(' ')).toMatch(/grade|85|loop/);
  });
  it('every runnable Python step in the curriculum gets one to three challenges and a starter that is not empty', () => {
    let n = 0;
    for (const [day, steps] of Object.entries(GENERIC_GUIDED)) for (const s of steps) {
      const code = pythonOf(s); if (!code) continue; n++;
      expect(code.trim().length, `day ${day}: ${s.title}`).toBeGreaterThan(10);
      const c = challengesFor(code); expect(c.length, `day ${day}: ${s.title}`).toBeGreaterThanOrEqual(1); expect(c.length).toBeLessThanOrEqual(3);
      for (const x of c) expect(x).not.toMatch(/undefined|null|\[object/);
    }
    expect(n).toBeGreaterThan(10);
  });
});

describe('prediction against the result (AC-7)', () => {
  it('matches ignoring blank space and line endings', () => {
    expect(compare('Total: 9000.00\n', 'Total: 9000.00')).toBe(true);
    expect(compare('Total:   9000.00 \r\n', 'Total: 9000.00')).toBe(true);
    expect(compare('Total: 9000', 'Total: 9000.00')).toBe(false);
    expect(compare('', 'x')).toBe(false);
  });
});

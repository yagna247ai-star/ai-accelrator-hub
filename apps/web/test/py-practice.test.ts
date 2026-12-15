// docs/PYTHON_RUNNER_SPEC.md P2: type it, fix the bug, learn from mistakes (pure rules).
import { describe, it, expect } from 'vitest';
import { checkTyping, splitForTyping, plantBug, bugKinds, tallyMistakes, TYPE_LINES } from '@/lib/learn/pyPracticeCore';
import { pythonOf } from '@/lib/learn/pyRunCore';
import { GENERIC_GUIDED } from '@/lib/domain/genericGuided';

const MODEL = 'def grade(avg):\n    if avg >= 85:\n        return "A"\n    return "B"\n\nfor avg in [85, 70]:\n    print(avg, grade(avg))';

describe('the typing checker (AC-11)', () => {
  it('accepts the model, and ignores spaces around operators, quote style, blank lines and comments', () => {
    expect(checkTyping(MODEL, MODEL).done).toBe(true);
    const loose = 'def grade(avg):\n    if avg>=85:\n        return \'A\'\n\n    return "B"   # the default\n# a note\nfor avg in [85,70]:\n    print(avg,grade(avg))';
    const r = checkTyping(loose, MODEL); expect(r.done).toBe(true); expect(r.matched).toBe(r.total);
  });
  it('ticks the lines typed so far and says how many are left', () => {
    const r = checkTyping('def grade(avg):\n    if avg >= 85:', MODEL);
    expect(r.done).toBe(false); expect(r.matched).toBe(2); expect(r.total).toBe(6); expect(r.firstWrong).toBeNull();
  });
  it('names the kind of difference on the right line without printing the answer', () => {
    const colon = checkTyping('def grade(avg)\n', MODEL); expect(colon.firstWrong).toBe(0); expect(colon.kind).toBe('colon'); expect(colon.hint).toMatch(/colon|:/i);
    const indent = checkTyping('def grade(avg):\nif avg >= 85:', MODEL); expect(indent.firstWrong).toBe(1); expect(indent.kind).toBe('indent');
    const spell = checkTyping('def grade(avg):\n    if avg >= 85:\n        retrun "A"', MODEL); expect(spell.firstWrong).toBe(2); expect(spell.kind).toBe('spelling');
    for (const r of [colon, indent, spell]) expect(r.hint).not.toContain('return "A"');
  });
  it('is not fooled by length: right length but wrong text is wrong', () => {
    expect(checkTyping('xxxxxxxxxxxxxxx', 'def grade(avg):').done).toBe(false);
  });
  it('an empty editor has nothing matched and is not done', () => {
    const r = checkTyping('', MODEL); expect(r.matched).toBe(0); expect(r.done).toBe(false); expect(r.firstWrong).toBeNull();
  });
});

describe('long scripts are split (AC-12)', () => {
  it('the learner types the first lines and the rest is given', () => {
    const long = Array.from({ length: 30 }, (_, i) => `print(${i})`).join('\n');
    const s = splitForTyping(long); expect(s.typed.split('\n').length).toBe(TYPE_LINES); expect(s.given.split('\n').length).toBe(30 - TYPE_LINES);
    expect(`${s.typed}\n${s.given}`).toBe(long);
  });
  it('a short script is all typed and nothing is given', () => {
    const s = splitForTyping(MODEL); expect(s.typed).toBe(MODEL); expect(s.given).toBe('');
  });
  it('never cuts inside a block: the split falls on a line that is not indented', () => {
    const code = Array.from({ length: 20 }, (_, i) => (i === 13 ? '    x = 1' : `y${i} = ${i}`)).join('\n');
    const s = splitForTyping(code); expect(s.given === '' || !/^\s/.test(s.given)).toBe(true);
  });
});

describe('planting a bug (AC-14)', () => {
  it('each kind changes the code, keeps it non-empty, and explains what was changed', () => {
    for (const kind of bugKinds(MODEL)) {
      const b = plantBug(MODEL, kind)!; expect(b, kind).not.toBeNull();
      expect(b.code).not.toBe(MODEL); expect(b.code.trim().length).toBeGreaterThan(10); expect(b.note.length).toBeGreaterThan(10);
    }
  });
  it('the colon bug removes one colon, the indent bug removes one indent, the number bug changes one number', () => {
    expect(plantBug(MODEL, 'colon')!.code.split(':').length).toBe(MODEL.split(':').length - 1);
    const ind = plantBug(MODEL, 'indent')!.code; expect(ind.split('\n').filter(l => /^\s/.test(l)).length).toBe(MODEL.split('\n').filter(l => /^\s/.test(l)).length - 1);
    expect(plantBug(MODEL, 'number')!.code).toMatch(/\b8[46]\b|\b86\b|\b71\b|\b69\b/);
  });
  it('a kind that does not apply gives null, and a script with no place for a bug still offers some kind', () => {
    expect(plantBug('print("hi")', 'indent')).toBeNull();
    expect(bugKinds('print("hello there")').length).toBeGreaterThanOrEqual(1);
  });
  it('every runnable Python step in the curriculum offers at least one bug, and none returns the same code', () => {
    let n = 0;
    for (const [day, steps] of Object.entries(GENERIC_GUIDED)) for (const s of steps) {
      const code = pythonOf(s); if (!code) continue; n++;
      const kinds = bugKinds(code); expect(kinds.length, `day ${day}: ${s.title}`).toBeGreaterThanOrEqual(1);
      for (const k of kinds) expect(plantBug(code, k)!.code, `day ${day} ${k}`).not.toBe(code);
    }
    expect(n).toBeGreaterThan(10);
  });
  it('prefers the kind the learner gets wrong most, when it applies', () => {
    expect(bugKinds(MODEL, 'name')[0]).toBe('name'); expect(bugKinds(MODEL, 'indent')[0]).toBe('indent'); expect(bugKinds(MODEL, 'indent')).toContain('colon');
  });
  it('is stable: the same code and kind plant the same bug', () => {
    expect(plantBug(MODEL, 'name')!.code).toBe(plantBug(MODEL, 'name')!.code);
  });
});

describe('the mistake tally (AC-16)', () => {
  it('counts error types and names the most common with its tip', () => {
    const t = tallyMistakes(['NameError: x', "NameError: name 'y' is not defined", 'SyntaxError: invalid syntax', 'IndentationError: unexpected indent', 'NameError: z']);
    expect(t.top).toBe('NameError'); expect(t.counts.NameError).toBe(3); expect(t.total).toBe(5); expect(t.tip).toMatch(/spelled|defined/i);
  });
  it('an empty history has no top mistake', () => {
    expect(tallyMistakes([])).toEqual({ counts: {}, total: 0, top: null, tip: '' });
  });
  it('maps the top mistake to the bug kind that practises it', () => {
    expect(tallyMistakes(['NameError: a', 'NameError: b']).practise).toBe('name');
    expect(tallyMistakes(['IndentationError: unexpected indent']).practise).toBe('indent');
    expect(tallyMistakes(['SyntaxError: invalid syntax']).practise).toBe('colon');
  });
});

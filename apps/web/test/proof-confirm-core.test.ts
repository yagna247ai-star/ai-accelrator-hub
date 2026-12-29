/** Pure: what the AI check's answer means, and which proofs staff still have to look at (docs/PROOF_CONFIRM_SPEC.md). */
import { describe, it, expect } from 'vitest';
import { fileIdsIn, openFlags, parseVerdict, type Flag } from '@/lib/domain/proofConfirmCore';

const f = (fileId: string, source: Flag['source'], min: number, userId = 'u1'): Flag => ({ fileId, source, userId, at: new Date(min * 60_000) });

describe('the AI answer', () => {
  it('reads yes, no and unsure, with or without a code fence', () => {
    expect(parseVerdict('{"shows":"yes","feedback":""}')).toEqual({ kind: 'match' });
    expect(parseVerdict('```json\n{"shows":"no","feedback":"This is a cat."}\n```')).toEqual({ kind: 'mismatch', feedback: 'This is a cat.' });
    expect(parseVerdict('{"shows":"unsure","feedback":"Too blurred."}')).toEqual({ kind: 'unsure', feedback: 'Too blurred.' });
  });
  it('an unreadable answer is unchecked, never a pass', () => {
    for (const x of ['', 'Looks good!', 'null', '{"ok":true}', '{"shows":"maybe"}']) expect(parseVerdict(x), x).toEqual({ kind: 'unchecked' });
  });
});

describe('the staff list', () => {
  it('overruled proofs come first, then the oldest', () => {
    const out = openFlags([f('a', 'unchecked', 1), f('b', 'learner', 5), f('c', 'unsure', 0)], new Set(), new Set(['a', 'b', 'c']), 'staff');
    expect(out.map(x => x.fileId)).toEqual(['b', 'c', 'a']);
  });
  it('leaves out decided, replaced and own proofs, and repeats', () => {
    const out = openFlags([f('a', 'learner', 1), f('a', 'learner', 2), f('b', 'learner', 1), f('gone', 'learner', 1), f('mine', 'learner', 1, 'staff')], new Set(['b']), new Set(['a', 'b', 'mine']), 'staff');
    expect(out.map(x => x.fileId)).toEqual(['a']);
  });
  it('finds the saved files in progress data', () => {
    expect(fileIdsIn(JSON.stringify([{ s: 'done', fileId: 'x1' }, null, { fileId: 'x2' }]))).toEqual(['x1', 'x2']);
    expect(fileIdsIn(null)).toEqual([]);
  });
});

// Individual hackathon projects, pure rules (docs/HACKATHON_INDIVIDUAL_SPEC.md). No database.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { entryOwners, entryLabel, projectFeedback } from '@/lib/domain/hackathonEntryCore';
import { teamSizeProblem } from '@/lib/hackathon/templateCore';

const team = { userId: null, state: 'submitted', team: { name: 'Rocket', members: [{ userId: 'a' }, { userId: 'b' }] } };
const solo = { userId: 'b', state: 'submitted', user: { name: ' Bina ' } };

describe('entryOwners', () => {
  it('AC-1: a project belongs to its one owner', () => expect(entryOwners(solo, [solo, team])).toEqual(['b']));
  it('AC-7: an old team entry belongs to its members, except those with a project of their own', () => {
    expect(entryOwners(team, [team])).toEqual(['a', 'b']);
    expect(entryOwners(team, [team, solo])).toEqual(['a']);
    expect(entryOwners(team, [team, { ...solo, state: 'draft' }])).toEqual(['a', 'b']);
  });
});
describe('entryLabel', () => {
  const v = { mine: false, staff: false, guest: false, hidden: false };
  it('AC-5: hides private people and, for a guest, everyone else; never hides your own name or a name from staff', () => {
    expect(entryLabel(solo, v)).toBe('Bina');
    expect(entryLabel(solo, { ...v, hidden: true })).toBe('Anonymous learner');
    expect(entryLabel(solo, { ...v, guest: true })).toBe('Anonymous learner');
    expect(entryLabel(solo, { ...v, hidden: true, mine: true })).toBe('Bina');
    expect(entryLabel(solo, { ...v, hidden: true, staff: true })).toBe('Bina');
    expect(entryLabel(team, v)).toBe('Rocket');
  });
});
it('AC-11: feedback appears only after closing, only when finished, and carries no reviewer', () => {
  const peer = [{ scores: '{"problem":4,"build":5}', comment: 'Clear and useful.', reviewerId: 'x' }, { scores: '{}', comment: null }, { scores: 'bad', comment: 'Still readable.' }];
  for (const s of ['submit', 'review']) expect(projectFeedback(s, peer)).toEqual([]);
  expect(projectFeedback('closed', peer)).toEqual([{ scores: [{ name: 'problem', score: 4 }, { name: 'build', score: 5 }], comment: 'Clear and useful.' }, { scores: [], comment: 'Still readable.' }]);
});
it('AC-8: the builder accepts a size of 1 only', () => { expect(teamSizeProblem(1)).toBeNull(); expect(teamSizeProblem(2)).not.toBeNull(); });
it('AC-9: migration 0043 removes nothing and can run twice', () => {
  const sql = readFileSync(path.resolve(__dirname, '../../../packages/db/prisma/migrations/0043_hackathon_individual/migration.sql'), 'utf8').split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
  const stmts = sql.replace(/ON (DELETE|UPDATE) CASCADE/g, '').replace('ALTER COLUMN "teamId" DROP NOT NULL', '');
  for (const bad of [/\bDROP\b/i, /\bDELETE\b/i, /\bUPDATE\b/i, /\bTRUNCATE\b/i, /\bRENAME\b/i]) expect(stmts).not.toMatch(bad);
  for (const c of sql.match(/(CREATE [^\n]*INDEX|ADD COLUMN)[^\n]*/g) ?? []) expect(c).toMatch(/IF NOT EXISTS/);
  expect(sql).toMatch(/EXCEPTION WHEN duplicate_object THEN NULL/);
});

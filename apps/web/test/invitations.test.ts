import { describe, it, expect } from 'vitest';
import { parseBulkList, previewBulk, inviteProblem, inviteExpiry, INVITE_DAYS, MAX_BULK_ROWS } from '@/lib/domain/invitationCore';

describe('bulk list: paste or CSV', () => {
  it('reads one email per line, or name and email, or name, email and cohort', () => {
    const r = parseBulkList('a@x.com\nAsha Rao, b@x.com\nCh Rao, c@x.com, Weekend 08');
    expect(r.errors).toEqual([]);
    expect(r.rows.map(x => [x.email, x.name, x.cohort])).toEqual([['a@x.com', '', null], ['b@x.com', 'Asha Rao', null], ['c@x.com', 'Ch Rao', 'Weekend 08']]);
  });
  it('reads a CSV with a header row in any column order, with quotes and a BOM', () => {
    const r = parseBulkList('﻿email,cohort,name\n"c@x.com","Weekend 08","Rao, Ch"');
    expect(r.rows[0]).toMatchObject({ email: 'c@x.com', cohort: 'Weekend 08', name: 'Rao, Ch' });
  });
  it('lower-cases emails and reports bad ones with their line', () => {
    const r = parseBulkList('A@X.com\nnot-an-email\n');
    expect(r.rows[0].email).toBe('a@x.com');
    expect(r.errors).toEqual([{ line: 2, message: expect.stringMatching(/not a valid email/i) }]);
  });
  it('refuses an empty list and a list that is too long', () => {
    expect(parseBulkList('  \n').errors[0].message).toMatch(/empty|nothing/i);
    const big = Array.from({ length: MAX_BULK_ROWS + 1 }, (_, i) => `u${i}@x.com`).join('\n');
    expect(parseBulkList(big).errors[0].message).toMatch(/at most/i);
  });
});

describe('bulk preview: nothing is created from a bad row', () => {
  const rows = [
    { line: 1, name: '', email: 'ok@x.com', cohort: null }, { line: 2, name: '', email: 'ok@x.com', cohort: null },
    { line: 3, name: '', email: 'in@x.com', cohort: null }, { line: 4, name: '', email: 'wait@x.com', cohort: null },
    { line: 5, name: '', email: 'new@x.com', cohort: 'Nope' }, { line: 6, name: '', email: 'new2@x.com', cohort: 'weekend 08' },
  ];
  const p = previewBulk(rows, { members: new Set(['in@x.com']), pending: new Set(['wait@x.com']), cohorts: new Map([['weekend 08', 'c1']]), defaultCohortId: null });
  it('marks valid, duplicate, already-member, already-invited and unknown-cohort rows', () => {
    expect(p.map(x => x.status)).toEqual(['valid', 'duplicate', 'member', 'invited', 'bad_cohort', 'valid']);
  });
  it('binds a valid row to its cohort (matched without regard to case), else the chosen default', () => {
    expect(p[5].cohortId).toBe('c1'); expect(p[0].cohortId).toBeNull();
    expect(previewBulk([rows[0]], { members: new Set(), pending: new Set(), cohorts: new Map(), defaultCohortId: 'd1' })[0].cohortId).toBe('d1');
  });
});

describe('an invitation only works once, for its own email, for 14 days', () => {
  const now = new Date('2026-06-01T00:00:00Z'); const inv = { email: 'a@x.com', expiresAt: inviteExpiry(now), usedAt: null, withdrawnAt: null };
  it('expires after 14 days', () => { expect(INVITE_DAYS).toBe(14); expect(inviteProblem(inv, 'a@x.com', new Date('2026-06-14T23:00:00Z'))).toBeNull(); expect(inviteProblem(inv, 'a@x.com', new Date('2026-06-16T00:00:00Z'))).toMatch(/expired/i); });
  it('needs the same email, ignoring case', () => { expect(inviteProblem(inv, 'A@X.com', now)).toBeNull(); expect(inviteProblem(inv, 'b@x.com', now)).toMatch(/email/i); });
  it('cannot be used twice or after it was withdrawn', () => {
    expect(inviteProblem({ ...inv, usedAt: now }, 'a@x.com', now)).toMatch(/already used/i);
    expect(inviteProblem({ ...inv, withdrawnAt: now }, 'a@x.com', now)).toMatch(/withdrawn/i);
  });
});

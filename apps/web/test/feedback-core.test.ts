import { describe, it, expect } from 'vitest';
import {
  IDEA_STATUSES, ISSUE_STATUSES, canMoveIdea, canMoveIssue, similarity, similarIdeas, cleanPath, cleanDevice, cleanText,
  resolveMergeTarget, canMerge, slotKey, dayKey, authorLabel, monthStartIst, stripUrlQueries, mayReadFeedbackFile, ERASED, LIMITS,
} from '@/lib/domain/feedbackCore';

describe('Ideas and issues: pure rules (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md)', () => {
  it('AC-3: every idea status move is either allowed or refused, and Declined needs a reason', () => {
    const allowed: [string, string][] = [['new', 'under_review'], ['new', 'planned'], ['new', 'declined'], ['under_review', 'planned'], ['under_review', 'declined'], ['planned', 'shipped'], ['planned', 'declined'], ['declined', 'under_review'], ['new', 'shipped'], ['under_review', 'shipped'], ['planned', 'under_review']];
    for (const from of IDEA_STATUSES) for (const to of IDEA_STATUSES) {
      const want = allowed.some(([a, b]) => a === from && b === to);
      const r = canMoveIdea(from, to, { reason: 'Out of scope for now' });
      expect(r.ok, `${from} → ${to}`).toBe(want);
    }
    expect(canMoveIdea('new', 'declined', {}).ok).toBe(false);
    expect(canMoveIdea('new', 'declined', { reason: '   ' }).ok).toBe(false);
    expect(canMoveIdea('new', 'declined', { reason: 'Duplicate of a bigger plan' }).ok).toBe(true);
    expect(canMoveIdea('shipped', 'new', {}).ok).toBe(false); // nothing leaves Shipped
    expect(canMoveIdea('new', 'bogus', {}).ok).toBe(false);
    expect(canMoveIdea('bogus', 'new', {}).ok).toBe(false);
  });

  it('AC-8/AC-10: every issue status move is either allowed or refused', () => {
    const allowed: [string, string][] = [['open', 'acknowledged'], ['open', 'in_progress'], ['open', 'cant_reproduce'], ['open', 'closed'], ['acknowledged', 'in_progress'], ['acknowledged', 'fixed'], ['acknowledged', 'cant_reproduce'], ['acknowledged', 'closed'], ['in_progress', 'acknowledged'], ['in_progress', 'fixed'], ['in_progress', 'cant_reproduce'], ['in_progress', 'closed'], ['fixed', 'closed'], ['fixed', 'in_progress'], ['cant_reproduce', 'open'], ['cant_reproduce', 'closed'], ['closed', 'open']];
    for (const from of ISSUE_STATUSES) for (const to of ISSUE_STATUSES) {
      expect(canMoveIssue(from, to).ok, `${from} → ${to}`).toBe(allowed.some(([a, b]) => a === from && b === to));
    }
    expect(canMoveIssue('fixed', 'in_progress').ok).toBe(true); // "No, still broken" reopens a Fixed report
    expect(canMoveIssue('nope', 'open').ok).toBe(false);
  });

  it('AC-5: similarity ignores stop words and case, and ranks by overlap', () => {
    expect(similarity('Add a dark mode', 'dark MODE please add')).toBeGreaterThan(0.6);
    expect(similarity('dark mode', 'certificate download')).toBe(0);
    expect(similarity('', 'dark mode')).toBe(0);
    expect(similarity('the of and', 'the of and')).toBe(0); // only stop words: nothing to compare
    const pool = [
      { id: 'a', title: 'Dark mode for lessons' },
      { id: 'b', title: 'Add dark mode' },
      { id: 'c', title: 'Certificate download button' },
      { id: 'd', title: 'Dark mode' },
    ];
    const hits = similarIdeas('Add dark mode', pool);
    expect(hits.map(h => h.id)).toEqual(['b', 'd', 'a']);
    expect(hits.every(h => h.score >= 0.4)).toBe(true);
    expect(similarIdeas('Add dark mode', pool, { min: 0.9 }).map(h => h.id)).toEqual(['b', 'd']);
  });

  it('AC-5: at most 5 similar ideas come back, and an unrelated title finds none', () => {
    const pool = Array.from({ length: 9 }, (_, i) => ({ id: `i${i}`, title: `Dark mode option ${i}` }));
    expect(similarIdeas('dark mode option', pool)).toHaveLength(5);
    expect(similarIdeas('quantum telescope', pool)).toEqual([]);
    expect(similarIdeas('dark mode option', pool, { limit: 2 })).toHaveLength(2);
  });

  it('AC-7: a page path loses its query and fragment, and token pages are refused', () => {
    expect(cleanPath('/levels?foo#bar')).toBe('/levels');
    expect(cleanPath('/levels/DA02/days/3?x=1')).toBe('/levels/DA02/days/3');
    expect(cleanPath('/invite/abc?x=1')).toBeNull();
    expect(cleanPath('/invite/abc')).toBeNull();
    expect(cleanPath('/reset')).toBeNull();
    expect(cleanPath('/reset/tok123')).toBeNull();
    expect(cleanPath('/reset-password?token=1')).toBeNull();
    expect(cleanPath('https://evil.example/levels?token=1')).toBe('/levels'); // a full address keeps the path only
    expect(cleanPath('//evil.example/levels')).toBeNull();
    expect(cleanPath('levels')).toBeNull();
    expect(cleanPath('')).toBeNull();
    expect(cleanPath(undefined)).toBeNull();
    expect(cleanPath('/' + 'a'.repeat(400))!.length).toBe(200);
  });

  it('AC-7: device context keeps only browser, version, OS and screen size', () => {
    expect(cleanDevice({ browser: 'Chrome', version: '126.0.1', os: 'Windows', screen: '1366x768', ip: '1.2.3.4', ua: 'Mozilla/5.0 …' }))
      .toEqual({ browser: 'Chrome', version: '126.0.1', os: 'Windows', screen: '1366x768' });
    expect(cleanDevice({ browser: 'Chrome<script>', screen: 'wide' })).toEqual({ browser: 'Chromescript' });
    expect(cleanDevice(null)).toBeNull();
    expect(cleanDevice('Mozilla/5.0')).toBeNull();
    expect(cleanDevice({})).toBeNull();
    expect(cleanDevice({ browser: 'x'.repeat(100) })!.browser!.length).toBe(30);
  });

  it('AC-11: text loses control characters, is trimmed and is capped', () => {
    expect(cleanText('  hello\u0000 wor\u0007ld  ', 50)).toBe('hello world');
    expect(cleanText('line1\r\nline2\n\n\nline3', 50)).toBe('line1\nline2\n\n\nline3');
    expect(cleanText('abcdefghij', 4)).toBe('abcd');
    expect(cleanText(undefined, 10)).toBe('');
    expect(cleanText(42 as unknown as string, 10)).toBe('');
    expect(cleanText('tab\there', 20)).toBe('tab\there');
  });

  it('AC-4: a merge chain A→B→C ends at C, and a loop is refused', () => {
    const parents: Record<string, string | null> = { A: 'B', B: 'C', C: null, D: null, X: 'Y', Y: 'X' };
    const parentOf = (id: string) => parents[id] ?? null;
    expect(resolveMergeTarget('A', parentOf)).toBe('C');
    expect(resolveMergeTarget('C', parentOf)).toBe('C');
    expect(resolveMergeTarget('X', parentOf)).toBeNull(); // existing loop
    expect(canMerge('D', 'A', parentOf)).toEqual({ ok: true, targetId: 'C' }); // merging into A follows the chain to C
    expect(canMerge('C', 'A', parentOf).ok).toBe(false); // A already ends at C: C into A would be a loop
    expect(canMerge('D', 'D', parentOf).ok).toBe(false);
    expect(canMerge('D', 'X', parentOf).ok).toBe(false);
    expect(canMerge('B', 'A', parentOf).ok).toBe(false); // already merged ideas cannot be merged again
  });

  it('AC-12: the contribution slot key has a fixed shape and the day is the Asia/Kolkata day', () => {
    expect(slotKey('t1', 'u1', '2026-12-01', 2)).toBe('contrib:t1:u1:2026-12-01:2');
    expect(dayKey(new Date('2026-12-01T18:29:59Z'))).toBe('2026-12-01'); // 23:59:59 IST
    expect(dayKey(new Date('2026-12-01T18:30:00Z'))).toBe('2026-12-02'); // midnight IST
    expect(dayKey(new Date('2026-12-31T20:00:00Z'))).toBe('2027-01-01');
  });

  it('AC-1/AC-6: a private or minor author shows as "A learner"; admins see the real name', () => {
    expect(authorLabel({ name: 'Asha Rao', leaderboardVisibility: 'cohort', ageBand: 'adult' }, false)).toBe('Asha Rao');
    expect(authorLabel({ name: 'Asha Rao', leaderboardVisibility: 'private', ageBand: 'adult' }, false)).toBe('A learner');
    expect(authorLabel({ name: 'Asha Rao', leaderboardVisibility: 'cohort', ageBand: 'minor' }, false)).toBe('A learner');
    expect(authorLabel({ name: 'Asha Rao', leaderboardVisibility: 'private', ageBand: 'minor' }, true)).toBe('Asha Rao');
    expect(authorLabel({ name: null, leaderboardVisibility: 'cohort', ageBand: 'adult' }, true)).toBe('A learner');
    expect(authorLabel(null, false)).toBe('A learner');
  });

  it('AC-13: "this month" starts at midnight on the 1st in India', () => {
    expect(monthStartIst(new Date('2026-12-15T10:00:00Z')).toISOString()).toBe('2026-11-30T18:30:00.000Z');
    expect(monthStartIst(new Date('2026-11-30T18:29:59Z')).toISOString()).toBe('2026-10-31T18:30:00.000Z'); // still 30 Nov in India
    expect(monthStartIst(new Date('2026-11-30T18:30:00Z')).toISOString()).toBe('2026-11-30T18:30:00.000Z'); // 1 Dec 00:00 IST
  });

  it('L1: addresses in an error message lose their query string and fragment; the rest of the text stays', () => {
    expect(stripUrlQueries('Failed to fetch https://hub.example.in/api/v1/me?token=abc123&x=1#top now')).toBe('Failed to fetch https://hub.example.in/api/v1/me now');
    expect(stripUrlQueries('GET http://localhost:3000/levels/DA02#frag failed')).toBe('GET http://localhost:3000/levels/DA02 failed');
    expect(stripUrlQueries('at /levels/DA02/days/3?session=s3cret failed')).toBe('at /levels/DA02/days/3 failed');
    expect(stripUrlQueries('("https://x.in/a?k=v")')).toBe('("https://x.in/a")');
    expect(stripUrlQueries('TypeError: x is undefined')).toBe('TypeError: x is undefined');
    expect(stripUrlQueries('see https://x.in/docs and /levels/DA02')).toBe('see https://x.in/docs and /levels/DA02');
    expect(stripUrlQueries('')).toBe('');
  });

  it('L4: the owner can open a screenshot; an admin only once it is attached; nobody else', () => {
    expect(mayReadFeedbackFile({ isOwner: true, isAdmin: false, attached: false })).toBe(true);
    expect(mayReadFeedbackFile({ isOwner: false, isAdmin: true, attached: true })).toBe(true);
    expect(mayReadFeedbackFile({ isOwner: false, isAdmin: true, attached: false })).toBe(false);
    expect(mayReadFeedbackFile({ isOwner: false, isAdmin: false, attached: true })).toBe(false);
  });

  it('L2/M6: the screenshot cap is 5 MB and the erased-author id is a fixed word no user can have', () => {
    expect(LIMITS.fileBytes).toBe(5 * 1024 * 1024);
    expect(ERASED).toBe('erased');
    expect(ERASED).not.toMatch(/^c[a-z0-9]{24}$/); // never looks like a generated user id
  });
});

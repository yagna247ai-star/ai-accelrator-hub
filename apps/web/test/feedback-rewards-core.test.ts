import { describe, it, expect } from 'vitest';
import { XP, DAILY_SLOTS, firstFreeSlot, slotKeysFor, ideaPlannedKey, issueConfirmedKey, isConfirming, planSubmissionXp } from '@/lib/domain/feedbackRewardsCore';
import { dayKey } from '@/lib/domain/feedbackCore';

describe('XP for ideas and reports: the daily slots (spec section 7)', () => {
  it('AC-12: the amounts and the daily number of slots are named constants (one-line change if the answer differs)', () => {
    expect(XP).toEqual({ ideaSubmitted: 10, ideaPlanned: 25, issueConfirmed: 10 });
    expect(DAILY_SLOTS).toBe(3);
  });
  it('AC-12: the first free slot of three is used, and a fourth contribution gets none', () => {
    expect(firstFreeSlot([])).toBe(1);
    expect(firstFreeSlot([1])).toBe(2);
    expect(firstFreeSlot([1, 2])).toBe(3);
    expect(firstFreeSlot([2])).toBe(1); // a gap is filled first
    expect(firstFreeSlot([1, 2, 3])).toBeNull();
    expect(firstFreeSlot([3, 1, 2, 2])).toBeNull();
  });
  it('AC-12: slot keys have the agreed shape and one set per day', () => {
    expect(slotKeysFor('t', 'u', '2026-12-01')).toEqual(['contrib:t:u:2026-12-01:1', 'contrib:t:u:2026-12-01:2', 'contrib:t:u:2026-12-01:3']);
  });
  it('AC-12: the day rolls over at midnight in India, so slots refill then', () => {
    const before = dayKey(new Date('2026-12-01T18:29:59Z')), after = dayKey(new Date('2026-12-01T18:30:00Z'));
    expect(before).not.toBe(after);
    expect(slotKeysFor('t', 'u', before)[0]).not.toBe(slotKeysFor('t', 'u', after)[0]);
  });
  it('AC-12: planned and confirmed XP are keyed by the item, so a later move or a replay never pays twice', () => {
    expect(ideaPlannedKey('i1')).toBe('idea:planned:i1'); expect(issueConfirmedKey('r1')).toBe('issue:confirmed:r1');
  });
  it('AC-12: a report is "confirmed" when an admin first moves it out of Open into Acknowledged or In progress', () => {
    expect(isConfirming('open', 'acknowledged')).toBe(true); expect(isConfirming('open', 'in_progress')).toBe(true);
    expect(isConfirming('open', 'closed')).toBe(false); expect(isConfirming('open', 'cant_reproduce')).toBe(false);
    expect(isConfirming('acknowledged', 'in_progress')).toBe(false); expect(isConfirming('fixed', 'in_progress')).toBe(false);
  });
  it('AC-12: an admin earns nothing for their own item; a full day saves the item without XP and says so once', () => {
    expect(planSubmissionXp({ taken: [], authorIsStaff: false })).toEqual({ slot: 1, amount: 10, reason: null });
    expect(planSubmissionXp({ taken: [1, 2, 3], authorIsStaff: false })).toEqual({ slot: null, amount: 0, reason: 'daily_cap' });
    expect(planSubmissionXp({ taken: [], authorIsStaff: true })).toEqual({ slot: null, amount: 0, reason: 'staff' });
  });
});

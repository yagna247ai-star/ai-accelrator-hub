/** XP rules for ideas and reports, pure (spec section 7). The amounts and the cap are single named constants: a different answer to open question 2 is a one-line change. */
import { slotKey } from './feedbackCore';

export const XP = { ideaSubmitted: 10, ideaPlanned: 25, issueConfirmed: 10 } as const;
export const DAILY_SLOTS = 3;

/** Contribution XP (an idea submitted, a report confirmed) is paid for the first three of a day, counted by slot. */
export const firstFreeSlot = (taken: readonly number[]): number | null => {
  for (let n = 1; n <= DAILY_SLOTS; n++) if (!taken.includes(n)) return n;
  return null;
};
export const slotKeysFor = (tenantId: string, userId: string, day: string): string[] => Array.from({ length: DAILY_SLOTS }, (_, i) => slotKey(tenantId, userId, day, i + 1));
export const ideaPlannedKey = (ideaId: string) => `idea:planned:${ideaId}`;
export const issueConfirmedKey = (issueId: string) => `issue:confirmed:${issueId}`;

/** "Confirmed" (open question 2): an admin first moves the report out of Open to Acknowledged or In progress. */
export const isConfirming = (from: string, to: string) => from === 'open' && (to === 'acknowledged' || to === 'in_progress');

export type SlotPlan = { slot: number | null; amount: number; reason: 'daily_cap' | 'staff' | null };
export function planSubmissionXp(a: { taken: readonly number[]; authorIsStaff: boolean; amount?: number }): SlotPlan {
  if (a.authorIsStaff) return { slot: null, amount: 0, reason: 'staff' };
  const slot = firstFreeSlot(a.taken);
  return slot ? { slot, amount: a.amount ?? XP.ideaSubmitted, reason: null } : { slot: null, amount: 0, reason: 'daily_cap' };
}

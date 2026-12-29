/**
 * Screenshot proof confirmation, the pure part (docs/PROOF_CONFIRM_SPEC.md): what the AI check's answer means, and
 * which accepted screenshots staff still have to look at. No database and no network.
 */

/** Error code of a rejection the learner may overrule with "My proof is correct". */
export const PROOF_MISMATCH = 'PROOF_MISMATCH';

export type ShotVerdict =
  | { kind: 'match' }                      // shows the work the step asks for
  | { kind: 'mismatch'; feedback: string } // does not; the learner may overrule it
  | { kind: 'unsure'; feedback: string }   // cannot be read well enough: accepted, staff look at it
  | { kind: 'unchecked' }                  // the AI did not answer: accepted, staff look at it
  | { kind: 'off' };                       // no AI check is set up: accepted as before

/** Reads the AI's JSON. Anything unreadable is "unchecked", never a silent pass. */
export function parseVerdict(text: string): ShotVerdict {
  try {
    const j = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')) as { shows?: unknown; feedback?: unknown };
    const feedback = String(j.feedback ?? '').trim().slice(0, 200);
    if (j.shows === 'yes') return { kind: 'match' };
    if (j.shows === 'no') return { kind: 'mismatch', feedback };
    if (j.shows === 'unsure') return { kind: 'unsure', feedback };
  } catch { /* unreadable */ }
  return { kind: 'unchecked' };
}

export type FlagSource = 'learner' | 'unsure' | 'unchecked';
export const FLAG_LABEL: Record<FlagSource, string> = {
  learner: 'Learner confirmed it after the AI check said no',
  unsure: 'AI check was not sure',
  unchecked: 'AI check did not run',
};

export type Flag = { fileId: string; userId: string; source: FlagSource; at: Date };

/** Flags staff still have to decide: newest per file, not decided, still the saved proof, not the viewer's own. Overruled ones first, then oldest first. */
export function openFlags<T extends Flag>(flags: T[], decided: Set<string>, inUse: Set<string>, viewerId: string): T[] {
  const latest = new Map<string, T>();
  for (const f of flags) { const x = latest.get(f.fileId); if (!x || x.at < f.at) latest.set(f.fileId, f); }
  return [...latest.values()]
    .filter(f => !decided.has(f.fileId) && inUse.has(f.fileId) && f.userId !== viewerId)
    .sort((a, b) => Number(b.source === 'learner') - Number(a.source === 'learner') || a.at.getTime() - b.at.getTime());
}

/** Every uploaded file id saved in a progress JSON column (guided steps, or an activity's data). */
export const fileIdsIn = (raw: string | null | undefined): string[] => [...String(raw ?? '').matchAll(/"fileId":"([\w-]+)"/g)].map(m => m[1]);

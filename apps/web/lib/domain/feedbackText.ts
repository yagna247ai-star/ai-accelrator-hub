/**
 * Privacy guard for every text box of Ideas and Report a Problem (spec item 13): control characters out, trimmed,
 * capped, then emails, phone numbers, ID numbers and API keys replaced with the same `redact` the coach and Agent Lab help use.
 */
import { redact } from '@/lib/ai/coach';
import { cleanText } from './feedbackCore';

export function cleanSubmission(raw: unknown, max: number): { text: string; removed: number } {
  const r = redact(cleanText(raw, max));
  return { text: r.text.slice(0, max), removed: r.redactions };
}

/** The same for several fields at once; returns the cleaned fields and the total removed. */
export function cleanFields<K extends string>(fields: Record<K, { value: unknown; max: number } | undefined>): { values: Record<K, string>; removed: number } {
  const values = {} as Record<K, string>; let removed = 0;
  for (const k of Object.keys(fields) as K[]) { const f = fields[k]; const r = cleanSubmission(f?.value, f?.max ?? 0); values[k] = r.text; removed += r.removed; }
  return { values, removed };
}

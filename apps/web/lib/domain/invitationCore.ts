/**
 * Invitations and the bulk add (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §4 steps 1 and 5, AC-9a, AC-9b). Pure.
 * An invitation is matched by email: it never carries a password, works once, for its own email, for 14 days.
 */
import { z } from 'zod';
import { csvRecords } from './adminControlCore';

export const INVITE_DAYS = 14;
export const MAX_BULK_ROWS = 500;

export type BulkRow = { line: number; name: string; email: string; cohort: string | null };
export type BulkError = { line: number; message: string };

const emailSchema = z.string().trim().toLowerCase().email().max(254);

/** A pasted list (one email per line, or "name, email" or "name, email, cohort") or a CSV with a header row (name, email, cohort in any order). */
export function parseBulkList(text: string): { rows: BulkRow[]; errors: BulkError[] } {
  const recs = csvRecords(text).map((r, i) => ({ r: r.map(c => c.trim()), line: i + 1 })).filter(x => x.r.some(c => c !== ''));
  if (!recs.length) return { rows: [], errors: [{ line: 1, message: 'The list is empty. Paste emails, one per line, or upload a CSV.' }] };
  const head = recs[0].r.map(h => h.toLowerCase());
  const hasHeader = head.includes('email');
  const body = hasHeader ? recs.slice(1) : recs;
  if (body.length > MAX_BULK_ROWS) return { rows: [], errors: [{ line: 1, message: `Add at most ${MAX_BULK_ROWS} people at a time (this list has ${body.length}).` }] };
  const col = (n: string) => head.indexOf(n);
  const rows: BulkRow[] = []; const errors: BulkError[] = [];
  for (const { r, line } of body) {
    const raw = hasHeader ? (r[col('email')] ?? '') : (r.length === 1 ? r[0] : r[1] ?? '');
    const name = hasHeader ? (col('name') >= 0 ? r[col('name')] ?? '' : '') : (r.length > 1 ? r[0] : '');
    const cohort = (hasHeader ? (col('cohort') >= 0 ? r[col('cohort')] ?? '' : '') : (r[2] ?? '')) || null;
    const e = emailSchema.safeParse(raw);
    if (!e.success) { errors.push({ line, message: `“${raw}” is not a valid email.` }); continue; }
    rows.push({ line, name: name.slice(0, 100), email: e.data, cohort });
  }
  return { rows, errors };
}

export type PreviewStatus = 'valid' | 'duplicate' | 'member' | 'invited' | 'bad_cohort';
export type PreviewRow = BulkRow & { status: PreviewStatus; cohortId: string | null; note: string };
const NOTE: Record<PreviewStatus, string> = {
  valid: 'Will be invited', duplicate: 'Appears more than once in this list', member: 'Already a member of this institution',
  invited: 'Already has a pending invitation', bad_cohort: 'No cohort with that name in this institution',
};

/** Decide, before anything is created, which rows become invitations. `cohorts` is keyed by lower-case cohort name. */
export function previewBulk(rows: BulkRow[], ctx: { members: Set<string>; pending: Set<string>; cohorts: Map<string, string>; defaultCohortId: string | null }): PreviewRow[] {
  const seen = new Set<string>();
  return rows.map(r => {
    let status: PreviewStatus = 'valid'; let cohortId: string | null = ctx.defaultCohortId;
    if (seen.has(r.email)) status = 'duplicate';
    else if (ctx.members.has(r.email)) status = 'member';
    else if (ctx.pending.has(r.email)) status = 'invited';
    else if (r.cohort) { const id = ctx.cohorts.get(r.cohort.toLowerCase()); if (id) cohortId = id; else status = 'bad_cohort'; }
    seen.add(r.email);
    return { ...r, status, cohortId: status === 'valid' ? cohortId : null, note: NOTE[status] };
  });
}

export const inviteExpiry = (from: Date): Date => new Date(from.getTime() + INVITE_DAYS * 86_400_000);

/** Why an invitation cannot be used by the person holding `email` right now, or null when it can. */
export function inviteProblem(inv: { email: string; expiresAt: Date; usedAt: Date | null; withdrawnAt: Date | null }, email: string, now: Date): string | null {
  if (inv.withdrawnAt) return 'This invitation was withdrawn. Ask the institution for a new one.';
  if (inv.usedAt) return 'This invitation was already used.';
  if (inv.expiresAt.getTime() < now.getTime()) return 'This invitation has expired. Ask the institution to send a new one.';
  if (inv.email.toLowerCase() !== email.trim().toLowerCase()) return 'This invitation is for a different email address. Sign in or register with the email it was sent to.';
  return null;
}

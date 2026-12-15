/**
 * What the screens and the API may see (spec section 5). Every response is built field by field from a row:
 * nothing is spread, so a column added later cannot reach a learner by accident. Pure, no database.
 */
import { authorLabel } from './feedbackCore';

type Author = { name: string | null; leaderboardVisibility?: string | null; ageBand?: string | null } | null;

export type IdeaRow = {
  id: string; authorId: string; title: string; body: string; area: string; status: string; declineReason: string | null; publicNote: string | null; shippedNote: string | null;
  shippedAt: Date | null; mergedIntoId: string | null; voteCount: number; cohortId: string | null; hiddenAt?: Date | null; createdAt: Date; updatedAt: Date;
};
export type IssueRow = {
  id: string; reporterId: string; title: string; actual: string; expected: string | null; severity: string; status: string; pageUrl: string | null; role: string | null; device: string | null;
  lastError: string | null; assigneeId: string | null; releaseRef: string | null; fixedAt: Date | null; verifiedAt: Date | null; reopenCount: number; blockerAlertedAt: Date | null; createdAt: Date; updatedAt: Date;
};
export type EventRow = { fromStatus: string | null; toStatus: string; note: string | null; createdAt: Date };

export function toLearnerIdea(r: IdeaRow, v: { viewerId: string; viewerIsAdmin: boolean; author: Author; voted: boolean }) {
  const mine = r.authorId === v.viewerId;
  return {
    id: r.id, title: r.title, body: r.body, area: r.area, status: r.status, declineReason: r.declineReason, publicNote: r.publicNote, shippedNote: r.shippedNote, shippedAt: r.shippedAt,
    voteCount: r.voteCount, mine, voted: v.voted, canVote: !mine && r.status !== 'shipped' && !r.mergedIntoId, mergedInto: r.mergedIntoId,
    author: mine ? 'You' : authorLabel(v.author, v.viewerIsAdmin), createdAt: r.createdAt,
  };
}

export const toAdminIdea = (r: IdeaRow, author: Author) => ({
  id: r.id, title: r.title, body: r.body, area: r.area, status: r.status, declineReason: r.declineReason, publicNote: r.publicNote, shippedNote: r.shippedNote, shippedAt: r.shippedAt,
  voteCount: r.voteCount, mergedInto: r.mergedIntoId, cohortId: r.cohortId, hidden: !!r.hiddenAt, authorId: r.authorId, author: authorLabel(author, true), createdAt: r.createdAt, updatedAt: r.updatedAt,
});

function parseDevice(raw: string | null): { browser?: string; version?: string; os?: string; screen?: string } | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    const pick = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : undefined);
    const out = { browser: pick('browser'), version: pick('version'), os: pick('os'), screen: pick('screen') };
    return Object.fromEntries(Object.entries(out).filter(([, x]) => x)) as typeof out;
  } catch { return null; }
}

const history = (events: readonly EventRow[]) => events.map(e => ({ from: e.fromStatus, to: e.toStatus, note: e.note, at: e.createdAt }));

/** The reporter's own view. No notes, no assignee, no release, no alert flag, no people ids. */
export function toLearnerIssue(r: IssueRow & { events?: readonly EventRow[] }) {
  return {
    id: r.id, title: r.title, actual: r.actual, expected: r.expected, severity: r.severity, status: r.status, pageUrl: r.pageUrl, role: r.role, device: parseDevice(r.device), lastError: r.lastError,
    fixedAt: r.fixedAt, verifiedAt: r.verifiedAt, reopenCount: r.reopenCount, canVerify: r.status === 'fixed', createdAt: r.createdAt, updatedAt: r.updatedAt,
    history: history(r.events ?? []),
  };
}

export type NoteRow = { id: string; body: string; authorId: string; authorName: string; createdAt: Date };
export function toAdminIssue(r: IssueRow & { events?: readonly EventRow[] }, x: { reporter: string; assignee: string | null; notes: readonly NoteRow[] }) {
  return {
    id: r.id, title: r.title, actual: r.actual, expected: r.expected, severity: r.severity, status: r.status, pageUrl: r.pageUrl, role: r.role, device: parseDevice(r.device), lastError: r.lastError,
    reporterId: r.reporterId, reporter: x.reporter, assigneeId: r.assigneeId, assignee: x.assignee, releaseRef: r.releaseRef, fixedAt: r.fixedAt, verifiedAt: r.verifiedAt, reopenCount: r.reopenCount,
    blockerAlertedAt: r.blockerAlertedAt, createdAt: r.createdAt, updatedAt: r.updatedAt, history: history(r.events ?? []),
    notes: x.notes.map(n => ({ id: n.id, body: n.body, authorId: n.authorId, authorName: n.authorName, createdAt: n.createdAt })),
  };
}

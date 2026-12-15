/**
 * Learner ideas and issue reports: pure rules, no database (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md).
 * Status tables, the duplicate check, cleaning of what a browser sends, merge chains, the daily contribution slot key.
 */

export const IDEA_STATUSES = ['new', 'under_review', 'planned', 'shipped', 'declined'] as const;
export const ISSUE_STATUSES = ['open', 'acknowledged', 'in_progress', 'fixed', 'closed', 'cant_reproduce'] as const;
export type IdeaStatus = (typeof IDEA_STATUSES)[number];
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export const IDEA_AREAS = ['courses', 'tools', 'dashboard', 'gamification', 'other'] as const;
export const ISSUE_SEVERITIES = ['blocker', 'major', 'minor'] as const;
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number];

export const IDEA_LABEL: Record<IdeaStatus, string> = { new: 'New', under_review: 'Under review', planned: 'Planned', shipped: 'Shipped', declined: 'Declined' };
export const ISSUE_LABEL: Record<IssueStatus, string> = { open: 'Open', acknowledged: 'Acknowledged', in_progress: 'In progress', fixed: 'Fixed', closed: 'Closed', cant_reproduce: "Can't reproduce" };
export const AREA_LABEL: Record<(typeof IDEA_AREAS)[number], string> = { courses: 'Courses', tools: 'Tools', dashboard: 'Dashboard', gamification: 'Gamification', other: 'Other' };

/** Limits that the routes and the screens share (spec sections 4 and 5). */
export const LIMITS = { ideaTitle: [5, 120], ideaBody: [10, 2000], issueTitle: [5, 120], issueActual: [10, 2000], issueExpected: 2000, lastError: 500, note: 2000, publicNote: 500, reason: 300, releaseRef: 200, path: 200, files: 3, fileBytes: 5 * 1024 * 1024, openReports: 20 } as const;

/** The id left on an idea or report whose author asked to be erased: no user has it, so the author shows as "A learner" and nothing is sent to it. */
export const ERASED = 'erased';

/** Allowed moves, one table each. Nothing leaves Shipped; a Declined idea can be looked at again. */
export const IDEA_MOVES: Record<IdeaStatus, readonly IdeaStatus[]> = {
  new: ['under_review', 'planned', 'shipped', 'declined'],
  under_review: ['planned', 'shipped', 'declined'],
  planned: ['under_review', 'shipped', 'declined'],
  shipped: [],
  declined: ['under_review'],
};
export const ISSUE_MOVES: Record<IssueStatus, readonly IssueStatus[]> = {
  open: ['acknowledged', 'in_progress', 'cant_reproduce', 'closed'],
  acknowledged: ['in_progress', 'fixed', 'cant_reproduce', 'closed'],
  in_progress: ['acknowledged', 'fixed', 'cant_reproduce', 'closed'],
  fixed: ['closed', 'in_progress'],
  cant_reproduce: ['open', 'closed'],
  closed: ['open'],
};

export type Move = { ok: true } | { ok: false; error: string };
const isIdea = (s: string): s is IdeaStatus => (IDEA_STATUSES as readonly string[]).includes(s);
const isIssue = (s: string): s is IssueStatus => (ISSUE_STATUSES as readonly string[]).includes(s);

export function canMoveIdea(from: string, to: string, opts: { reason?: string | null } = {}): Move {
  if (!isIdea(from) || !isIdea(to)) return { ok: false, error: 'Unknown status.' };
  if (!IDEA_MOVES[from].includes(to)) return { ok: false, error: `An idea cannot move from ${IDEA_LABEL[from]} to ${IDEA_LABEL[to]}.` };
  if (to === 'declined' && !(opts.reason ?? '').trim()) return { ok: false, error: 'Say why the idea is declined.' };
  return { ok: true };
}

export function canMoveIssue(from: string, to: string): Move {
  if (!isIssue(from) || !isIssue(to)) return { ok: false, error: 'Unknown status.' };
  if (!ISSUE_MOVES[from].includes(to)) return { ok: false, error: `A report cannot move from ${ISSUE_LABEL[from]} to ${ISSUE_LABEL[to]}.` };
  return { ok: true };
}

/* ---------- Duplicate check (item 1): no AI, no database extension ---------- */
const STOP = new Set(('a an the and or but of to in on at for with without from by as is are was were be been it its this that these those i we you they my our your their me us ' +
  'please can could would should will want need like make have has add also just more some any very really so if when then than into about how what which').split(' '));
// "add" stays a stop word on purpose: "Add dark mode" and "Dark mode" are the same idea.

const words = (s: string) => (s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w && !STOP.has(w));

/** Jaccard overlap of the meaningful words of two titles, 0 to 1. */
export function similarity(a: string, b: string): number {
  const A = new Set(words(a)), B = new Set(words(b));
  if (!A.size || !B.size) return 0;
  let both = 0; for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both);
}

export function similarIdeas<T extends { id: string; title: string }>(title: string, pool: readonly T[], opts: { limit?: number; min?: number } = {}): (T & { score: number })[] {
  const limit = opts.limit ?? 5, min = opts.min ?? 0.4;
  return pool.map((p, i) => ({ p, i, score: similarity(title, p.title) })).filter(x => x.score >= min)
    .sort((x, y) => y.score - x.score || x.i - y.i).slice(0, limit).map(x => ({ ...x.p, score: Math.round(x.score * 1000) / 1000 }));
}

/* ---------- What a browser sends ---------- */
/** The page path only: no query, no fragment, never a page that carries a token. Null when it cannot be kept. */
export function cleanPath(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  let p = url.trim();
  if (!p) return null;
  if (/^https?:\/\//i.test(p)) { try { p = new URL(p).pathname; } catch { return null; } }
  p = p.split('#')[0].split('?')[0];
  if (!p.startsWith('/') || p.startsWith('//')) return null;
  if (/^\/(invite|reset)/i.test(p)) return null; // /invite/<token>, /reset, /reset-password, /reset/<token>
  p = p.replace(/[\u0000-\u001f\u007f]/g, '');
  return p.slice(0, LIMITS.path) || null;
}

const token = (v: unknown, max: number, re: RegExp) => (typeof v === 'string' ? v.replace(re, '').trim().slice(0, max) : '');

/** Browser family, version, operating system and screen size. Never an address, never the full user-agent. */
export function cleanDevice(input: unknown): { browser?: string; version?: string; os?: string; screen?: string } | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const d = input as Record<string, unknown>;
  const out: { browser?: string; version?: string; os?: string; screen?: string } = {};
  const browser = token(d.browser, 30, /[^\p{L}\p{N} ._-]/gu); if (browser) out.browser = browser;
  const version = token(d.version, 20, /[^0-9A-Za-z._-]/g); if (version) out.version = version;
  const os = token(d.os, 30, /[^\p{L}\p{N} ._-]/gu); if (os) out.os = os;
  const screen = typeof d.screen === 'string' && /^\d{2,5}x\d{2,5}$/.test(d.screen.trim()) ? d.screen.trim() : ''; if (screen) out.screen = screen;
  return Object.keys(out).length ? out : null;
}

/** Plain text: no control characters (new lines and tabs stay), trimmed, capped. */
export function cleanText(s: unknown, max: number): string {
  if (typeof s !== 'string') return '';
  return s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, '').trim().slice(0, max);
}

/**
 * A browser error message without the query string or fragment of any address in it (they can carry tokens).
 * Full addresses lose everything after the path; a bare path loses its "?a=b" part.
 */
export function stripUrlQueries(text: string): string {
  return text
    .replace(/(\bhttps?:\/\/[^\s"'<>?#]*)[?#][^\s"'<>)\]]*/gi, '$1')
    .replace(/(\/[\w.\-%/]+)\?[^\s"'<>)\]]*=[^\s"'<>)\]]*/g, '$1');
}

/**
 * Who may open a screenshot of an idea or report: the person who uploaded it, and an admin of the institution once it is
 * attached to an idea or report. Not moderators, not the free-text tag alone (a file only tagged "idea" is not yet attached).
 */
export const mayReadFeedbackFile = (a: { isOwner: boolean; isAdmin: boolean; attached: boolean }): boolean => a.isOwner || (a.isAdmin && a.attached);

/* ---------- Merge chains ---------- */
/** Follows merged-into links to the idea that survives. Null when the chain loops (or is absurdly long). */
export function resolveMergeTarget(id: string, parentOf: (id: string) => string | null | undefined): string | null {
  const seen = new Set<string>();
  let cur = id;
  for (let i = 0; i < 50; i++) {
    if (seen.has(cur)) return null;
    seen.add(cur);
    const next = parentOf(cur);
    if (!next) return cur;
    cur = next;
  }
  return null;
}

/** May `fromId` be merged into `intoId`? Returns the idea that will really receive the votes. */
export function canMerge(fromId: string, intoId: string, parentOf: (id: string) => string | null | undefined): { ok: true; targetId: string } | { ok: false; error: string } {
  if (fromId === intoId) return { ok: false, error: 'An idea cannot be merged into itself.' };
  if (parentOf(fromId)) return { ok: false, error: 'This idea is already merged into another one.' };
  const target = resolveMergeTarget(intoId, parentOf);
  if (!target) return { ok: false, error: 'That merge would go round in a circle.' };
  if (target === fromId) return { ok: false, error: 'That merge would go round in a circle.' };
  return { ok: true, targetId: target };
}

/* ---------- Daily contribution slots (spec section 7) ---------- */
export const slotKey = (tenantId: string, userId: string, day: string, slot: number) => `contrib:${tenantId}:${userId}:${day}:${slot}`;

/** The calendar day in India (Asia/Kolkata, UTC+05:30, no daylight saving), as yyyy-mm-dd. */
export const dayKey = (d: Date): string => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** The first moment of the current calendar month in India (the 1st at 00:00 IST), as a UTC Date. */
export const monthStartIst = (d: Date): Date => { const k = new Date(d.getTime() + 330 * 60_000); return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), 1) - 330 * 60_000); };

/* ---------- Who is shown as the author ---------- */
export function authorLabel(a: { name: string | null; leaderboardVisibility?: string | null; ageBand?: string | null } | null, viewerIsAdmin: boolean): string {
  const anon = 'A learner';
  if (!a || !a.name) return anon;
  if (viewerIsAdmin) return a.name;
  if (a.leaderboardVisibility === 'private' || (a.ageBand ?? 'adult') !== 'adult') return anon;
  return a.name;
}

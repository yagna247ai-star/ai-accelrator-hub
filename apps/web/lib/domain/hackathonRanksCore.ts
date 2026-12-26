/**
 * Hackathon ranks, pure rules (docs/HACKATHON_RANKS_SPEC.md). No database: lib/domain/hackathonRanks.ts loads the rows.
 * Points come only from the XP ledger, so a rank can never differ from the points a person was really given.
 */
import { isRankedWeek } from './hackathonSeasonCore';

export type HackathonLedgerRow = { userId: string; amount: number; idempotencyKey: string; createdAt: Date };
export type HackathonSource = { hackathonId: string; seasonId: string | null; entryIds: string[] };
export type HackathonPoints = { points: number; reachedAt: Date; topLevel: number | null };

/**
 * What a ledger row earned in this hackathon: a Level's activity, the person's project (submitted or won), or null when the row is not
 * for this hackathon. The person is read from the row and not from the key, because merged accounts keep their old keys.
 */
export function rowSource(key: string, s: HackathonSource): { week: number } | 'entry' | null {
  const [kind, id, rest] = key.split(':');
  if (kind === 'season' && s.seasonId && id === s.seasonId) {
    const m = /^(\d+)-/.exec(rest ?? '');
    return m ? { week: Number(m[1]) } : null;
  }
  if (kind === 'hackathon' && s.entryIds.includes(id)) return 'entry';
  if (kind === 'hackathon-win' && id === s.hackathonId) return 'entry';
  return null;
}

/** Rules 1-4: Week 0 never counts; a Level filter keeps only that Level; `before` gives yesterday's standings. */
export function hackathonPoints(rows: HackathonLedgerRow[], s: HackathonSource, opts: { level?: number | null; before?: Date } = {}): Map<string, HackathonPoints> {
  const out = new Map<string, HackathonPoints>();
  for (const r of rows.slice().sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    if (opts.before && r.createdAt >= opts.before) continue;
    const src = rowSource(r.idempotencyKey, s);
    if (!src) continue;
    const week = src === 'entry' ? null : src.week;
    if (week !== null && !isRankedWeek(week)) continue;
    if (opts.level != null && week !== opts.level) continue;
    const cur = out.get(r.userId) ?? { points: 0, reachedAt: r.createdAt, topLevel: null };
    cur.points += r.amount;
    cur.reachedAt = r.createdAt; // when they reached their current total
    if (week !== null) cur.topLevel = Math.max(cur.topLevel ?? 0, week);
    out.set(r.userId, cur);
  }
  return out;
}

/**
 * Rule 7: which board /ranks opens. An asked-for hackathon wins if the person may see it. With nothing asked for, a guest and anyone
 * without a course get their newest hackathon; everyone else keeps their course ranks. null = the course ranks.
 */
export function chooseHackathon<T extends { slug: string }>(i: { requested?: string | null; courseRequested: boolean; options: T[]; guest: boolean; hasCourse: boolean }): T | null {
  const asked = i.requested ? i.options.find(o => o.slug === i.requested) : undefined;
  if (asked) return asked;
  if (!i.hasCourse || (i.guest && !i.courseRequested)) return i.options[0] ?? null;
  return null;
}

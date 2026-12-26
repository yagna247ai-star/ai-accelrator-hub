/**
 * Hackathon analytics, pure rules (docs/HACKATHON_ANALYTICS_SPEC.md). No database: lib/domain/hackathonAnalytics.ts loads the rows.
 * Only the people in `people` are counted (learners and team leads who can see the season, plus the hackathon's guests);
 * rows from anyone else (staff previewing the season) are ignored.
 */
import { activityKey } from './seasonPathCore';

export type PersonType = 'member' | 'guest';
export type Status = 'not_started' | 'active' | 'stuck' | 'finished';
export type AnalyticsInput = {
  levels: { week: number; title: string; activities: { key: string; title: string }[] }[];
  people: { userId: string; name: string; type: PersonType }[];
  progress: { userId: string; activityKey: string; completedAt: Date | null; xp: number; updatedAt: Date }[];
  proofs: { userId: string; activityKey: string; step: number; passed: boolean; createdAt: Date }[];
  teams: number; entriesSubmitted: number; entriesTotal: number; peerReviews: number;
  now: Date;
};
export type PersonRow = { userId: string; name: string; type: PersonType; done: number; points: number; lastActive: Date | null; status: Status };

const DAY = 86_400_000;
const IST = 5.5 * 3_600_000;
/** The India calendar day of an instant, as YYYY-MM-DD. */
export const istDay = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);
/** A whole-number percentage, or null when there is nothing to divide by (rule 9). */
const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : null);

export const canSeeAnalytics = (perms: readonly string[]) => perms.includes('cohort:manage') || perms.includes('analytics:read');

export function buildAnalytics(input: AnalyticsInput) {
  const { levels, now } = input;
  const ids = new Set(input.people.map(p => p.userId));
  const progress = input.progress.filter(r => ids.has(r.userId));
  const proofs = input.proofs.filter(r => ids.has(r.userId));
  const allKeys = levels.flatMap(l => l.activities.map(a => activityKey(l.week, a.key)));
  const weekOf = new Map(levels.flatMap(l => l.activities.map(a => [activityKey(l.week, a.key), l.week] as const)));

  // Per person: what they touched, what they finished, their points and their last action.
  const touched = new Map<string, Set<string>>(), done = new Map<string, Set<string>>(), points = new Map<string, number>(), last = new Map<string, number>();
  const add = <T>(m: Map<string, Set<T>>, k: string, v: T) => { let s = m.get(k); if (!s) m.set(k, (s = new Set())); s.add(v); };
  const seen = (u: string, t: Date) => last.set(u, Math.max(last.get(u) ?? 0, t.getTime()));
  for (const r of progress) {
    add(touched, r.userId, r.activityKey); seen(r.userId, r.updatedAt);
    if (r.completedAt) { add(done, r.userId, r.activityKey); seen(r.userId, r.completedAt); }
    points.set(r.userId, (points.get(r.userId) ?? 0) + (r.xp || 0));
  }
  for (const r of proofs) { add(touched, r.userId, r.activityKey); seen(r.userId, r.createdAt); }

  const finishedAll = (u: string) => allKeys.length > 0 && allKeys.every(k => done.get(u)?.has(k));
  const recent = (u: string) => (last.get(u) ?? 0) >= now.getTime() - 7 * DAY;
  const status = (u: string): Status => !touched.get(u)?.size ? 'not_started' : finishedAll(u) ? 'finished' : recent(u) ? 'active' : 'stuck';

  const people: PersonRow[] = input.people.map(p => ({
    userId: p.userId, name: p.name, type: p.type,
    done: [...(done.get(p.userId) ?? [])].filter(k => weekOf.has(k)).length,
    points: points.get(p.userId) ?? 0,
    lastActive: last.has(p.userId) ? new Date(last.get(p.userId)!) : null,
    status: status(p.userId),
  })).sort((a, b) => b.points - a.points || b.done - a.done || a.name.localeCompare(b.name));

  const started = people.filter(p => p.status !== 'not_started');
  const group = (t: PersonType) => { const g = people.filter(p => p.type === t); return { takingPart: g.length, started: g.filter(p => p.status !== 'not_started').length, finished: g.filter(p => p.status === 'finished').length }; };

  // First proof of each (person, activity, step), in time order (a stable sort keeps the input order on a tie).
  const pairs = new Map<string, { activityKey: string; first: boolean; tries: number }>();
  for (const r of proofs.slice().sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    const k = `${r.userId}|${r.activityKey}|${r.step}`;
    const p = pairs.get(k);
    if (p) p.tries++; else pairs.set(k, { activityKey: r.activityKey, first: r.passed, tries: 1 });
  }
  const pairList = [...pairs.values()];

  const activities = levels.flatMap(l => l.activities.map(a => {
    const key = activityKey(l.week, a.key);
    const startedBy = people.filter(p => touched.get(p.userId)?.has(key)).length;
    const doneBy = people.filter(p => done.get(p.userId)?.has(key)).length;
    const ps = proofs.filter(r => r.activityKey === key);
    const pp = pairList.filter(p => p.activityKey === key);
    return {
      week: l.week, key: a.key, title: a.title, started: startedBy, done: doneBy, donePct: pct(doneBy, startedBy),
      proofs: ps.length, passRate: pct(ps.filter(r => r.passed).length, ps.length),
      avgTries: pp.length ? Math.round((ps.length / pp.length) * 10) / 10 : null,
    };
  }));
  const hardest = activities.filter(a => a.proofs >= 5 && a.passRate !== null).sort((a, b) => a.passRate! - b.passRate! || b.proofs - a.proofs).slice(0, 3);

  const levelRows = levels.map(l => {
    const keys = l.activities.map(a => activityKey(l.week, a.key));
    const s = people.filter(p => keys.some(k => touched.get(p.userId)?.has(k))).length;
    const f = people.filter(p => keys.every(k => done.get(p.userId)?.has(k))).length;
    return { week: l.week, title: l.title, started: s, finished: f, finishedPct: pct(f, s) };
  });

  // The last 14 India days, today included, zero-filled.
  const today = istDay(now);
  const daily = Array.from({ length: 14 }, (_, i) => ({ day: istDay(new Date(Date.parse(`${today}T12:00:00Z`) - (13 - i) * DAY)), proofs: 0, done: 0, people: 0 }));
  const byDay = new Map(daily.map(d => [d.day, { row: d, who: new Set<string>() }]));
  for (const r of proofs) { const d = byDay.get(istDay(r.createdAt)); if (d) { d.row.proofs++; d.who.add(r.userId); } }
  for (const r of progress) {
    const u = byDay.get(istDay(r.updatedAt)); if (u) u.who.add(r.userId);
    if (r.completedAt) { const d = byDay.get(istDay(r.completedAt)); if (d) { d.row.done++; d.who.add(r.userId); } }
  }
  for (const d of byDay.values()) d.row.people = d.who.size;

  return {
    headline: {
      takingPart: people.length, started: started.length, startedPct: pct(started.length, people.length),
      active7d: people.filter(p => p.status !== 'not_started' && recent(p.userId)).length,
      stuck: people.filter(p => p.status === 'stuck').length,
      finished: people.filter(p => p.status === 'finished').length,
      activitiesDone: people.reduce((n, p) => n + p.done, 0),
      points: people.reduce((n, p) => n + p.points, 0),
      proofs: proofs.length,
      passRate: pct(proofs.filter(r => r.passed).length, proofs.length),
      firstTryPassPct: pct(pairList.filter(p => p.first).length, pairList.length),
      teams: input.teams, entriesSubmitted: input.entriesSubmitted, entriesTotal: input.entriesTotal, peerReviews: input.peerReviews,
    },
    split: { member: group('member'), guest: group('guest') },
    levels: levelRows,
    activities,
    hardest,
    daily,
    people,
  };
}
export type HackathonAnalytics = ReturnType<typeof buildAnalytics>;

const STATUS_LABEL: Record<Status, string> = { not_started: 'Not started', active: 'Active', stuck: 'Stuck', finished: 'Finished' };
export const statusLabel = (s: Status) => STATUS_LABEL[s];

/** Rule 10: the people table as CSV. Formula-looking cells get a leading ' so a spreadsheet shows them as text. */
export function peopleCsv(rows: PersonRow[]): string {
  const cell = (v: string | number) => {
    let s = String(v);
    const defused = /^[=+\-@]/.test(s);
    if (defused) s = `'${s}`;
    return defused || /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = 'Name,Type,Activities done,Points,Last active (IST),Status';
  const body = rows.map(r => [cell(r.name), r.type === 'guest' ? 'Guest' : 'Member', r.done, r.points, r.lastActive ? istDay(r.lastActive) : '', STATUS_LABEL[r.status]].join(','));
  return [head, ...body].join('\n') + '\n';
}

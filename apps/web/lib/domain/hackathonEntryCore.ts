/** Who a hackathon project belongs to and what name the board shows, pure rules (docs/HACKATHON_INDIVIDUAL_SPEC.md). No database. */
type Entry = { userId: string | null; user?: { name: string | null } | null; team?: { name: string; members: { userId: string }[] } | null };

/**
 * The people a project belongs to: its one owner, or for an old team entry the team's members. A member who has since submitted
 * a project of their own in the same hackathon counts only for that one, so nobody is rewarded twice.
 */
export function entryOwners(e: Entry, all: { userId: string | null; state: string }[]): string[] {
  if (e.userId) return [e.userId];
  const solo = new Set(all.filter(x => x.userId && x.state !== 'draft').map(x => x.userId));
  return (e.team?.members ?? []).map(m => m.userId).filter(id => !solo.has(id));
}

type Review = { scores: string; comment: string | null };
/** What a learner reads about their own project: finished reviews only, without who wrote them, and only once the hackathon is closed. */
export function projectFeedback(status: string, peer: Review[]): { scores: { name: string; score: number }[]; comment: string }[] {
  if (status !== 'closed') return [];
  return peer.flatMap(p => {
    if (!p.comment) return [];
    let raw: unknown;
    try { raw = JSON.parse(p.scores); } catch { raw = null; }
    const scores = raw && typeof raw === 'object' ? Object.entries(raw).filter((x): x is [string, number] => typeof x[1] === 'number').map(([name, score]) => ({ name, score })) : [];
    return [{ scores, comment: p.comment }];
  });
}

/** The name on the board. Staff see real names; private and under-18 people are anonymous; a guest sees nobody else's name. */
export function entryLabel(e: Entry, v: { mine: boolean; staff: boolean; guest: boolean; hidden: boolean }): string {
  if (!e.userId) return e.team?.name ?? 'Anonymous learner';
  if (!v.mine && !v.staff && (v.guest || v.hidden)) return 'Anonymous learner';
  return e.user?.name?.trim() || 'Learner';
}

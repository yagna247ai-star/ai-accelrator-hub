/** Hackathon ranks (docs/HACKATHON_RANKS_SPEC.md): loads one hackathon's ledger rows and people. Reads only; changes nothing. */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { GUEST_ROLE, guestScope, isGuest } from './hackathonGuestCore';
import { audienceOf, isRankedWeek, seasonVisible } from './hackathonSeasonCore';
import { viewerCohorts } from './hackathonSeason';
import { pathSchema } from './seasonPathCore';
import { rankBoard, type RankRow } from './ranksCore';
import { hackathonPoints, type HackathonSource } from './hackathonRanksCore';

/** The season's ranked Levels. Reads the path with the plain schema: seasonPath.ts would load the AI libraries on every Ranks view. */
function rankedLevels(configJson: string | undefined) {
  let raw: unknown;
  try { raw = JSON.parse(configJson ?? '{}')?.path; } catch { return []; }
  const r = pathSchema.safeParse(raw);
  return r.success ? r.data.levels.filter(l => isRankedWeek(l.week)).map(l => ({ week: l.week, title: l.title })).sort((a, b) => a.week - b.week) : [];
}

/** Rule 6: the hackathons this person can open a board for, newest first: published seasons they may see, and decided hackathons. */
export async function rankedHackathons(ctx: Ctx) {
  const [rows, cohortIds] = await Promise.all([
    prisma.hackathon.findMany({
      where: { tenantId: ctx.tenantId, ...guestScope(ctx), OR: [{ season: { publishedAt: { not: null } } }, { status: 'closed' }] },
      select: { id: true, slug: true, title: true, cohortId: true, season: { select: { id: true, tenantId: true, publishedAt: true, configJson: true } } },
      orderBy: { createdAt: 'desc' }, take: 50,
    }),
    viewerCohorts(ctx),
  ]);
  const staff = hasPerm(ctx, 'cohort:manage');
  return rows.filter(h => !h.season || seasonVisible(
    { tenantId: h.season.tenantId, cohortId: h.cohortId, publishedAt: h.season.publishedAt, audience: audienceOf(h.season.configJson), hackathonId: h.id },
    { tenantId: ctx.tenantId, cohortIds, staff, guestOf: isGuest(ctx) ? [h.id] : undefined },
  )).map(h => ({
    id: h.id, slug: h.slug, title: h.title, seasonId: h.season?.id ?? null,
    levels: rankedLevels(h.season?.configJson),
  }));
}
export type RankedHackathon = Awaited<ReturnType<typeof rankedHackathons>>[number];

/** The board of a hackathon returned by rankedHackathons (which has already checked that the viewer may see it). */
export async function hackathonRanks(ctx: Ctx, h: RankedHackathon, level: number | null = null, now = new Date()) {
  const entries = await prisma.hackathonEntry.findMany({ where: { hackathonId: h.id }, select: { id: true } });
  const source: HackathonSource = { hackathonId: h.id, seasonId: h.seasonId, entryIds: entries.map(e => e.id) };
  const ledger = await prisma.xpLedger.findMany({
    where: { tenantId: ctx.tenantId, OR: [
      ...(h.seasonId ? [{ source: 'season_activity', idempotencyKey: { startsWith: `season:${h.seasonId}:` } }] : []),
      ...(entries.length ? [{ source: 'hackathon_submitted', OR: entries.map(e => ({ idempotencyKey: { startsWith: `hackathon:${e.id}:` } })) }] : []),
      { source: 'hackathon_win', idempotencyKey: { startsWith: `hackathon-win:${h.id}:` } },
    ] },
    select: { userId: true, amount: true, idempotencyKey: true, createdAt: true },
  });
  const pts = hackathonPoints(ledger, source, { level });
  const before = hackathonPoints(ledger, source, { level, before: new Date(now.getTime() - 24 * 3600e3) });
  const ids = [...pts.keys()];
  // Rule 5: learners, team leads and guests with an active membership. Staff are never ranked.
  const [members, settings] = await Promise.all([
    prisma.membership.findMany({ where: { tenantId: ctx.tenantId, userId: { in: ids }, status: 'active', role: { code: { in: ['learner', 'team_lead', GUEST_ROLE] } } }, select: { userId: true, user: { select: { name: true, area: true, avatarUrl: true } } } }),
    prisma.userSetting.findMany({ where: { tenantId: ctx.tenantId, userId: { in: ids } }, select: { userId: true, leaderboardVisibility: true, ageBand: true } }),
  ]);
  const priv = new Set(settings.filter(s => s.leaderboardVisibility === 'private' || s.ageBand === 'minor').map(s => s.userId));
  const people = new Map(members.map(m => [m.userId, m.user]));
  const rows: RankRow[] = [...people].map(([userId, u]) => {
    const p = pts.get(userId)!, b = before.get(userId);
    return { userId, name: u.name, area: u.area, avatarUrl: u.avatarUrl, xp: p.points, reachedAt: p.reachedAt, prevXp: b?.points ?? 0, prevReachedAt: b?.reachedAt, private: priv.has(userId), finisher: false, level: p.topLevel ? `Level ${p.topLevel}` : '' };
  });
  return rankBoard(rows, ctx.userId, 25, { hideOthers: isGuest(ctx) });
}

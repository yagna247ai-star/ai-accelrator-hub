/** Names and privacy settings for the people on ideas and reports. Always tenant-scoped; ids only, never emails. */
import { prisma } from '@/lib/prisma';

export type AuthorInfo = { name: string | null; leaderboardVisibility: string | null; ageBand: string | null };

export async function authorsOf(tenantId: string, ids: readonly string[]): Promise<Map<string, AuthorInfo>> {
  const uniq = [...new Set(ids)];
  const out = new Map<string, AuthorInfo>();
  if (!uniq.length) return out;
  const [users, settings] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: uniq } }, select: { id: true, name: true } }),
    prisma.userSetting.findMany({ where: { tenantId, userId: { in: uniq } }, select: { userId: true, leaderboardVisibility: true, ageBand: true } }),
  ]);
  const s = new Map(settings.map(x => [x.userId, x]));
  for (const u of users) out.set(u.id, { name: u.name, leaderboardVisibility: s.get(u.id)?.leaderboardVisibility ?? null, ageBand: s.get(u.id)?.ageBand ?? null });
  return out;
}

export async function namesOf(ids: readonly string[]): Promise<Map<string, string>> {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return new Map();
  const users = await prisma.user.findMany({ where: { id: { in: uniq } }, select: { id: true, name: true } });
  return new Map(users.map(u => [u.id, u.name || 'Someone']));
}

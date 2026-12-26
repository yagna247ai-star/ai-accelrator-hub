/**
 * Hackathon ranks with the database (docs/HACKATHON_RANKS_SPEC.md). Needs TEST_DATABASE_URL (run with `npm test`).
 * Points are earned through the real activity flow, so the ledger keys are the real ones.
 */
import { describe, it, expect, beforeAll, vi } from 'vitest';
vi.mock('@/lib/ai/providers/langchain', () => ({ langchainProvider: { configured: () => false } })); // no AI in this test
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { saveSeason, publishSeason } from '@/lib/domain/hackathonSeason';
import { savePath, readCard } from '@/lib/domain/seasonPath';
import { rankedHackathons, hackathonRanks } from '@/lib/domain/hackathonRanks';

const tag = `r${Date.now().toString(36)}`;
const NOW = new Date('2027-01-12T06:00:00Z'); // inside week 2 of a season starting 2027-01-03
const p: Record<string, Ctx> = {};
let openId: string, draftId: string, decidedId: string;

async function person(tenantId: string, name: string, roleCode: string, perms: Ctx['perms'] = ['learn:self']) {
  const role = await prisma.role.upsert({ where: { code: roleCode }, update: {}, create: { code: roleCode, name: roleCode } });
  const u = await prisma.user.create({ data: { email: `${name}.${tag}@test.in`, name } });
  await prisma.membership.create({ data: { tenantId, userId: u.id, roleId: role.id, status: 'active' } });
  p[name] = { userId: u.id, email: u.email, name, tenantId, tenantSlug: 't', tenantName: 't', role: roleCode as Ctx['role'], cohortId: null, superAdmin: false, perms };
}
const PATH = { template: `ranks-${tag}`, name: 'Ranks Season', levels: [0, 1, 2].map(week => ({
  week, title: `Level ${week}`,
  activities: ['one', 'two'].map(key => ({ key, title: key, kind: 'cards', points: 20, stages: [{ name: 'Learn', cards: [{ title: 'A', body: 'B' }] }] })),
})) };
const finish = (who: string, level: number, key: string) => readCard(p[who], openId, { level, key, card: 0 }, NOW);
const board = async (who: string, level: number | null = null) => {
  const h = (await rankedHackathons(p[who])).find(x => x.id === openId)!;
  return hackathonRanks(p[who], h, level);
};

beforeAll(async () => {
  const t = await prisma.tenant.create({ data: { slug: `t-${tag}`, name: 'Ranks Institute' } });
  const t2 = await prisma.tenant.create({ data: { slug: `t2-${tag}`, name: 'Other Institute' } });
  const cohortId = (await prisma.cohort.create({ data: { tenantId: t.id, name: 'Batch', slug: `c-${tag}` } })).id;
  await person(t.id, 'Staff', 'tenant_admin', ['cohort:manage', 'cohort:read', 'learn:self']);
  for (const n of ['Asha', 'Ravi', 'Minor', 'Idle']) await person(t.id, n, 'learner');
  for (const n of ['Gita', 'Lost']) await person(t.id, n, 'hackathon_guest');
  await person(t2.id, 'Zed', 'learner');
  await prisma.userSetting.create({ data: { tenantId: t.id, userId: p.Minor.userId, ageBand: 'minor' } });
  const mk = async (s: string, status = 'open') => (await prisma.hackathon.create({ data: { tenantId: t.id, cohortId, slug: `${s}-${tag}`, title: s, status } })).id;
  openId = await mk('open'); draftId = await mk('draft'); decidedId = await mk('decided', 'closed');
  const schedule = { startDate: '2027-01-03', audience: 'everyone', tasks: [1, 2, 3, 4, 5, 6].map(w => ({ week: w, title: `Task ${w}`, levelCode: 'NONE' })) };
  for (const id of [openId, draftId]) { await saveSeason(p.Staff, id, schedule); await savePath(p.Staff, id, { path: PATH }); }
  await publishSeason(p.Staff, openId);
  await prisma.hackathonGuest.create({ data: { tenantId: t.id, hackathonId: openId, userId: p.Gita.userId, via: 'link' } });
  await prisma.hackathonGuest.create({ data: { tenantId: t.id, hackathonId: draftId, userId: p.Lost.userId, via: 'link' } });
  for (const w of [0, 2]) for (const k of ['one', 'two']) await finish('Ravi', w, k); // 40 ranked (Week 0 is not)
  await finish('Asha', 2, 'one'); await finish('Minor', 2, 'one'); await finish('Gita', 2, 'one'); // 20 each, Asha first
  await finish('Staff', 2, 'one'); // a staff preview
});

describe('hackathon ranks', () => {
  it('AC-1, AC-2, AC-3: real points, no Week 0, no staff, ties to the earliest', async () => {
    const b = await board('Asha');
    expect(b.list.map(r => [r.rank, r.name, r.points])).toEqual([[1, 'Ravi', 40], [2, 'Asha', 20], [3, 'Anonymous learner', 20], [4, 'Gita', 20]]);
    expect(b.me).toMatchObject({ rank: 2, total: 4, points: 20, level: 'Level 2' });
    expect((await board('Asha', 1)).total).toBe(0);
    expect((await board('Idle')).me).toBeNull();
  });
  it('AC-4: a guest sees nobody else by name; an under-18 learner still sees their own', async () => {
    expect((await board('Gita')).list.map(r => r.name)).toEqual(['Anonymous learner', 'Anonymous learner', 'Anonymous learner', 'Gita']);
    expect((await board('Minor')).list[2]).toMatchObject({ name: 'Minor', me: true });
  });
  it('AC-5: drafts, other hackathons and other institutions stay closed', async () => {
    const ids = async (who: string) => (await rankedHackathons(p[who])).map(h => h.id).sort();
    expect(await ids('Asha')).toEqual([openId, decidedId].sort());
    expect(await ids('Gita')).toEqual([openId]);
    expect(await ids('Lost')).toEqual([]);
    expect(await ids('Zed')).toEqual([]);
  });
  it('AC-1: the team entry and the win are added once judged', async () => {
    const add = (key: string, amount: number, source: string) => prisma.xpLedger.create({ data: { tenantId: p.Asha.tenantId, userId: p.Asha.userId, amount, source, idempotencyKey: key } });
    const team = await prisma.team.create({ data: { tenantId: p.Asha.tenantId, cohortId: (await prisma.hackathon.findUniqueOrThrow({ where: { id: openId } })).cohortId!, name: `T-${tag}`, leadUserId: p.Asha.userId } });
    const e = await prisma.hackathonEntry.create({ data: { hackathonId: openId, teamId: team.id } });
    await add(`hackathon:${e.id}:${p.Asha.userId}`, 10, 'hackathon_submitted');
    await add(`hackathon-win:${openId}:${p.Asha.userId}`, 25, 'hackathon_win');
    expect((await board('Asha')).me).toMatchObject({ rank: 1, points: 55 });
  });
});

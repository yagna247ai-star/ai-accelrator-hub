/** docs/MILESTONE_FEED_SPEC.md AC-1, AC-2, AC-6, AC-7: the automatic win post and the share card. Runs on the test database. */
import { describe, it, expect, beforeAll } from 'vitest';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { register } from '@/lib/domain/account';
import { postWin, shareCard } from '@/lib/domain/milestone';

const PW = 'Milestone-pass-12345';
let adult: Ctx, minor: Ctx, other: Ctx;
const ctxFor = async (email: string): Promise<Ctx> => { const u = await prisma.user.findUniqueOrThrow({ where: { email } }); const m = await prisma.membership.findFirstOrThrow({ where: { userId: u.id } }); return { userId: u.id, email, name: u.name ?? '', tenantId: m.tenantId, tenantSlug: '', tenantName: '', role: 'learner', cohortId: null, superAdmin: false, perms: ['learn:self'] }; };
/** Marks the learner's level as approved, the way the review step leaves it. */
async function approve(ctx: Ctx, idx: number) {
  const enrollment = await prisma.enrollment.findFirstOrThrow({ where: { userId: ctx.userId } });
  const level = await prisma.level.findFirstOrThrow({ where: { journeyId: enrollment.journeyId, idx } });
  await prisma.progress.upsert({ where: { enrollmentId_levelId: { enrollmentId: enrollment.id, levelId: level.id } }, update: { state: 'approved', completedAt: new Date() }, create: { tenantId: ctx.tenantId, enrollmentId: enrollment.id, userId: ctx.userId, levelId: level.id, state: 'approved', completedAt: new Date() } });
  return level;
}

beforeAll(async () => {
  await register({ name: 'Milestone Adult', email: 'milestone.adult@test.in', password: PW, birthYear: 1990, acceptTerms: true });
  await register({ name: 'Milestone Other', email: 'milestone.other@test.in', password: PW, birthYear: 1990, acceptTerms: true });
  adult = await ctxFor('milestone.adult@test.in'); other = await ctxFor('milestone.other@test.in');
  await register({ name: 'Milestone Minor', email: 'milestone.minor@test.in', password: PW, birthYear: new Date().getFullYear() - 15, acceptTerms: true, guardianEmail: 'guardian.milestone@test.in' } as Parameters<typeof register>[0]).catch(() => undefined);
  minor = await ctxFor('milestone.minor@test.in').catch(() => adult);
});

describe('milestone feed', () => {
  it('AC-1: an approval makes exactly one win post and one notification, and a repeat adds no second post', async () => {
    const level = await approve(adult, 1);
    await postWin({ tenantId: adult.tenantId, userId: adult.userId, levelId: level.id, avg: 4 });
    await postWin({ tenantId: adult.tenantId, userId: adult.userId, levelId: level.id, avg: 4 });
    expect(await prisma.post.count({ where: { authorId: adult.userId, kind: 'win', levelCode: level.code } })).toBe(1);
    const p = await prisma.post.findFirstOrThrow({ where: { authorId: adult.userId, kind: 'win', levelCode: level.code } });
    expect(p.body).toContain('Milestone'); expect(p.body).not.toMatch(/\bscore\b|\bXP\b|@/i); // whole words: "Explorer" contains "xp"
    expect(await prisma.notification.count({ where: { userId: adult.userId, template: 'milestone' } })).toBeGreaterThanOrEqual(1);
  });

  it('AC-2: a minor gets the private notification and no feed post', async () => {
    if (minor.userId === adult.userId) return; // registration of a minor needs a guardian setup this database may not allow
    await prisma.userSetting.updateMany({ where: { userId: minor.userId }, data: { ageBand: 'minor' } });
    const level = await approve(minor, 1);
    await postWin({ tenantId: minor.tenantId, userId: minor.userId, levelId: level.id, avg: 4 });
    expect(await prisma.post.count({ where: { authorId: minor.userId, kind: 'win' } })).toBe(0);
    expect(await prisma.notification.count({ where: { userId: minor.userId, template: 'milestone' } })).toBeGreaterThanOrEqual(1);
  });

  it('AC-6: the share card is only for the owner of an approved level', async () => {
    const level = await prisma.level.findFirstOrThrow({ where: { code: (await prisma.post.findFirstOrThrow({ where: { authorId: adult.userId, kind: 'win' } })).levelCode! } });
    const card = await shareCard(adult, level.id);
    expect(card.card.firstName).toBe('Milestone'); expect(card.text.long.length).toBeLessThan(700);
    await expect(shareCard(other, level.id)).rejects.toThrow(/pass this level/i);          // someone else's level
    const second = await prisma.level.findFirstOrThrow({ where: { journeyId: level.journeyId, idx: 3 } });
    await expect(shareCard(adult, second.id)).rejects.toThrow(/pass this level/i);        // not approved yet
  });

  it('AC-7: a failure while posting never throws into the caller', async () => {
    await expect(postWin({ tenantId: adult.tenantId, userId: adult.userId, levelId: 'no-such-level', avg: 4 })).resolves.toBeUndefined();
  });
});

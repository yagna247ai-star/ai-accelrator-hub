// Hackathon guests, pure rules (docs/HACKATHON_GUEST_SPEC.md). No database.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { MATRIX, ASSIGNABLE, ROLE_LABEL, isRole, can } from '@/lib/server/rbac';
import { GUEST_ROLE, isGuest, guestPathAllowed, guestNav, filterForGuest, joinPlan, inviteRoleChange, isJoinCode, newJoinCode } from '@/lib/domain/hackathonGuestCore';
import { seasonVisible } from '@/lib/domain/hackathonSeasonCore';
import { rankBoard, type RankRow } from '@/lib/domain/ranksCore';

describe('AC-1: the guest role', () => {
  it('AC-1: is a known role with learn:self and ai:use only, and is not assignable', () => {
    expect(isRole(GUEST_ROLE)).toBe(true);
    expect([...MATRIX.hackathon_guest].sort()).toEqual(['ai:use', 'learn:self']);
    expect(can(GUEST_ROLE, 'cohort:manage')).toBe(false);
    expect(can(GUEST_ROLE, 'members:read')).toBe(false);
    expect(ROLE_LABEL.hackathon_guest).toBe('Hackathon Guest');
    expect(ASSIGNABLE).not.toContain('hackathon_guest');
    expect(isGuest({ role: 'hackathon_guest', superAdmin: false })).toBe(true);
    expect(isGuest({ role: 'hackathon_guest', superAdmin: true })).toBe(false);
    expect(isGuest({ role: 'learner', superAdmin: false })).toBe(false);
  });
});

describe('AC-2: the guest path list', () => {
  const g = { role: 'hackathon_guest', superAdmin: false };
  it('AC-2: allows the hackathon, ranks, help and account paths', () => {
    for (const p of ['/hackathons', '/hackathons/level1', '/hackathons/level1/levels/2/activities/a-b', '/ranks', '/help', '/help/hackathons', '/settings', '/settings/profile', '/settings/password',
      '/api/v1/hackathons', '/api/v1/hackathons/x/season/proof', '/api/v1/hackathons/join', '/api/v1/notifications', '/api/v1/notifications/abc', '/api/v1/me', '/api/v1/me/password', '/api/v1/me/avatar',
      '/api/v1/me/tenant', '/api/v1/me/tenants', '/api/v1/profile', '/api/v1/help', '/api/v1/help/1', '/api/v1/files', '/api/v1/files/f1']) expect(guestPathAllowed(g, p), p).toBe(true);
  });
  it('AC-2: refuses everything else, and matches prefixes only at a slash', () => {
    for (const p of ['/dashboard', '/levels', '/levels/L01', '/feed', '/career', '/agent-lab', '/library', '/ideas', '/issues', '/coach', '/showcase', '/achievements', '/onboarding', '/tools', '/resources', '/billing',
      '/settings/people', '/settings/cohorts', '/admin', '/admin/hackathons', '/hackathonsx', '/ranksy', '/api/v1/feed', '/api/v1/journey', '/api/v1/levels', '/api/v1/me/join', '/api/v1/me/courses',
      '/api/v1/coach', '/api/v1/admin/people', '/api/v1/settings/people', '/api/v1/hackathonsx', '/api/v1/leaderboard', '/', '']) expect(guestPathAllowed(g, p), p).toBe(false);
  });
  it('AC-2: ignores a query string and a trailing slash', () => {
    expect(guestPathAllowed(g, '/ranks?tab=all')).toBe(true);
    expect(guestPathAllowed(g, '/hackathons/')).toBe(true);
    expect(guestPathAllowed(g, '/feed?x=/hackathons')).toBe(false);
  });
});

describe('AC-3: other roles are untouched', () => {
  it('AC-3: every path is allowed for a non-guest', () => {
    for (const role of ['learner', 'tenant_admin', 'program_mgr', 'super_admin']) {
      expect(guestPathAllowed({ role, superAdmin: false }, '/feed')).toBe(true);
      expect(guestPathAllowed({ role, superAdmin: false }, '/api/v1/admin/people')).toBe(true);
    }
  });
});

describe('AC-4: the guest menu', () => {
  it('AC-4: is exactly Hackathons, Ranks, Help, Settings', () => {
    expect(guestNav().map(n => n.href)).toEqual(['/hackathons', '/ranks', '/help', '/settings']);
    for (const n of guestNav()) expect(guestPathAllowed({ role: GUEST_ROLE, superAdmin: false }, n.href)).toBe(true);
  });
});

describe('AC-5, AC-6: season visibility', () => {
  const pub = new Date('2026-12-20');
  const season = (o: Partial<{ hackathonId: string; audience: 'cohort' | 'everyone'; publishedAt: Date | null }> = {}) => ({ tenantId: 't1', cohortId: 'c1', publishedAt: pub, audience: 'cohort' as const, hackathonId: 'h1', ...o });
  const guest = { tenantId: 't1', cohortIds: [], staff: false, guestOf: ['h1'] };
  it('AC-5: a guest sees their own published season whatever its audience', () => {
    expect(seasonVisible(season(), guest)).toBe(true);
    expect(seasonVisible(season({ audience: 'everyone' }), guest)).toBe(true);
  });
  it('AC-5: a guest never sees a draft, another hackathon, or another institution', () => {
    expect(seasonVisible(season({ publishedAt: null }), guest)).toBe(false);
    expect(seasonVisible(season({ hackathonId: 'h2', audience: 'everyone' }), guest)).toBe(false);
    expect(seasonVisible({ ...season(), tenantId: 't2' }, guest)).toBe(false);
  });
  it('AC-6: learners keep the old rules', () => {
    const learner = { tenantId: 't1', cohortIds: ['c1'], staff: false };
    expect(seasonVisible(season(), learner)).toBe(true);
    expect(seasonVisible(season(), { ...learner, cohortIds: [] })).toBe(false);
    expect(seasonVisible(season({ audience: 'everyone' }), { ...learner, cohortIds: [] })).toBe(true);
    expect(seasonVisible(season({ publishedAt: null }), { ...learner, staff: true })).toBe(true);
  });
});

describe('AC-7: the hackathon list', () => {
  const hs = [{ id: 'h1' }, { id: 'h2' }, { id: 'h3' }];
  it('AC-7: a guest keeps only their hackathons; others keep all', () => {
    expect(filterForGuest(hs, { role: GUEST_ROLE, superAdmin: false }, ['h3', 'h1']).map(h => h.id)).toEqual(['h1', 'h3']);
    expect(filterForGuest(hs, { role: GUEST_ROLE, superAdmin: false }, [])).toEqual([]);
    expect(filterForGuest(hs, { role: 'learner', superAdmin: false }, [])).toEqual(hs);
  });
});

describe('AC-8: joining', () => {
  it('AC-8: no membership → create; guest → add; full member → nothing; suspended → refused', () => {
    expect(joinPlan(null)).toBe('create');
    expect(joinPlan({ role: 'hackathon_guest', status: 'active' })).toBe('add');
    expect(joinPlan({ role: 'learner', status: 'active' })).toBe('member');
    expect(joinPlan({ role: 'tenant_admin', status: 'active' })).toBe('member');
    expect(joinPlan({ role: 'learner', status: 'suspended' })).toBe('suspended');
    expect(joinPlan({ role: 'hackathon_guest', status: 'suspended' })).toBe('suspended');
    expect(joinPlan({ role: 'hackathon_guest', status: 'invited' })).toBe('add');
  });
});

describe('AC-9: join codes', () => {
  it('AC-9: only 24 URL-safe characters pass, and a new code differs from the old', () => {
    const c = newJoinCode();
    expect(isJoinCode(c)).toBe(true);
    expect(c).toHaveLength(24);
    expect(newJoinCode()).not.toBe(c);
    for (const bad of ['', 'short', 'x'.repeat(25), 'abc def ghi jkl mno pqrs', '../../../../../../etc/pa']) expect(isJoinCode(bad), bad).toBe(false);
  });
});

describe('AC-10: Ranks for a guest viewer', () => {
  const row = (userId: string, name: string, xp: number, priv = false): RankRow => ({ userId, name, area: 'Pune', xp, prevXp: 0, private: priv, avatarUrl: 'https://x/a.png', finisher: false } as RankRow);
  it('AC-10: every other person is anonymous with no photo; the viewer sees their own name', () => {
    const b = rankBoard([row('u1', 'Asha', 50), row('u2', 'Ravi', 40), row('g1', 'Guest Me', 10)], 'g1', 25, { hideOthers: true });
    const names = b.list.map(r => r.name);
    expect(names).toEqual(['Anonymous learner', 'Anonymous learner', 'Guest Me']);
    expect(b.list.filter(r => !r.me).every(r => r.avatarUrl === null)).toBe(true);
  });
  it('AC-10: without the flag the board is as before', () => {
    const b = rankBoard([row('u1', 'Asha', 50), row('u2', 'Ravi', 40, true)], 'g1', 25);
    expect(b.list.map(r => r.name)).toEqual(['Asha', 'Anonymous learner']);
  });
});

describe('AC-11: invitations and roles', () => {
  it('AC-11: a learner invite upgrades a guest; a guest invite never downgrades a member', () => {
    expect(inviteRoleChange('hackathon_guest', 'learner')).toBe('learner');
    expect(inviteRoleChange('hackathon_guest', 'tenant_admin')).toBe('tenant_admin');
    expect(inviteRoleChange('learner', 'hackathon_guest')).toBeNull();
    expect(inviteRoleChange('tenant_admin', 'hackathon_guest')).toBeNull();
    expect(inviteRoleChange('learner', 'tenant_admin')).toBe('tenant_admin');
    expect(inviteRoleChange('hackathon_guest', 'hackathon_guest')).toBeNull();
    expect(inviteRoleChange('learner', 'learner')).toBeNull();
  });
});

describe('AC-12: the migration', () => {
  const sql = readFileSync(path.resolve(__dirname, '../../../packages/db/prisma/migrations/0042_hackathon_guests/migration.sql'), 'utf8');
  it('AC-12: adds the role, the table and the two columns, each guarded', () => {
    expect(sql).toMatch(/INSERT INTO "roles"[\s\S]*'hackathon_guest'[\s\S]*ON CONFLICT \("code"\) DO NOTHING/);
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS "hackathon_guests"/);
    expect(sql).toMatch(/ALTER TABLE "hackathons" ADD COLUMN IF NOT EXISTS "guestJoinCode" TEXT/);
    expect(sql).toMatch(/ALTER TABLE "invitations" ADD COLUMN IF NOT EXISTS "hackathonId" TEXT/);
    expect(sql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS "hackathon_guests_hackathonId_userId_key"/);
    expect(sql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS "hackathons_guestJoinCode_key"/);
    expect(sql).not.toMatch(/\bDROP\s+(TABLE|COLUMN|INDEX)\b|\bDELETE\s+FROM\b|\bTRUNCATE\b|\bUPDATE\s+"/i);
  });
});

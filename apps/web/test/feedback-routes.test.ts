/**
 * Ideas and issues routes: the order of the gates (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md 6b, AC-13).
 * Sign-in first (401), then the module switch (404), then the permission (403), then the body.
 * Pure: the session, the module switch and the database are stand-ins. Any touch of the database throws, so a request that
 * is stopped at a gate never reaches the domain code, and one that passes every gate does (and fails there with 500).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const state = vi.hoisted(() => ({ signedIn: true, perms: [] as string[], off: new Set<string>(), asked: [] as string[] }));

vi.mock('@/lib/server/context', async () => {
  const { unauthorized } = await import('@/lib/server/errors');
  const ctx = () => ({ userId: 'u1', email: 'x@y.z', name: 'X', tenantId: 't1', tenantSlug: 't', tenantName: 'T', role: 'learner', cohortId: null, superAdmin: false, perms: state.perms });
  return {
    requireCtx: async () => { if (!state.signedIn) throw unauthorized(); return ctx(); },
    hasPerm: (c: { perms: string[] }, p: string) => c.perms.includes(p),
  };
});
vi.mock('@/lib/domain/customize', async () => {
  const { notFound } = await import('@/lib/server/errors');
  return { requireModuleOn: async (_c: unknown, key: string) => { state.asked.push(key); if (state.off.has(key)) throw notFound(); } };
});
vi.mock('@/lib/prisma', () => ({ prisma: new Proxy({}, { get: () => { throw new Error('DATABASE_TOUCHED'); } }) }));
vi.mock('@/lib/auth', () => ({ auth: async () => (state.signedIn ? { user: { id: 'u1' } } : null) }));

import * as ideas from '@/app/api/v1/ideas/route';
import * as similar from '@/app/api/v1/ideas/similar/route';
import * as idea from '@/app/api/v1/ideas/[id]/route';
import * as vote from '@/app/api/v1/ideas/[id]/vote/route';
import * as issues from '@/app/api/v1/issues/route';
import * as issue from '@/app/api/v1/issues/[id]/route';
import * as verify from '@/app/api/v1/issues/[id]/verify/route';
import * as aIdeas from '@/app/api/v1/admin/ideas/route';
import * as aIdea from '@/app/api/v1/admin/ideas/[id]/route';
import * as merge from '@/app/api/v1/admin/ideas/[id]/merge/route';
import * as aIssues from '@/app/api/v1/admin/issues/route';
import * as aIssue from '@/app/api/v1/admin/issues/[id]/route';
import * as notes from '@/app/api/v1/admin/issues/[id]/notes/route';

type H = (req: NextRequest, c: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Row = { name: string; method: string; handler: H; module: 'feedback.ideas' | 'feedback.issues'; admin: boolean };
const R = (name: string, method: string, handler: unknown, module: Row['module'], admin = false): Row => ({ name, method, handler: handler as H, module, admin });
const ROWS: Row[] = [
  R('GET /ideas', 'GET', ideas.GET, 'feedback.ideas'), R('POST /ideas', 'POST', ideas.POST, 'feedback.ideas'),
  R('GET /ideas/similar', 'GET', similar.GET, 'feedback.ideas'), R('GET /ideas/[id]', 'GET', idea.GET, 'feedback.ideas'),
  R('POST /ideas/[id]/vote', 'POST', vote.POST, 'feedback.ideas'), R('DELETE /ideas/[id]/vote', 'DELETE', vote.DELETE, 'feedback.ideas'),
  R('GET /issues', 'GET', issues.GET, 'feedback.issues'), R('POST /issues', 'POST', issues.POST, 'feedback.issues'),
  R('GET /issues/[id]', 'GET', issue.GET, 'feedback.issues'), R('POST /issues/[id]/verify', 'POST', verify.POST, 'feedback.issues'),
  R('GET /admin/ideas', 'GET', aIdeas.GET, 'feedback.ideas', true), R('GET /admin/ideas/[id]', 'GET', aIdea.GET, 'feedback.ideas', true),
  R('PATCH /admin/ideas/[id]', 'PATCH', aIdea.PATCH, 'feedback.ideas', true), R('POST /admin/ideas/[id]/merge', 'POST', merge.POST, 'feedback.ideas', true),
  R('GET /admin/issues', 'GET', aIssues.GET, 'feedback.issues', true), R('GET /admin/issues/[id]', 'GET', aIssue.GET, 'feedback.issues', true),
  R('PATCH /admin/issues/[id]', 'PATCH', aIssue.PATCH, 'feedback.issues', true), R('POST /admin/issues/[id]/notes', 'POST', notes.POST, 'feedback.issues', true),
];

const call = (r: Row) => r.handler(
  new NextRequest('http://localhost/api/v1/x?q=dark', { method: r.method, ...(r.method === 'GET' || r.method === 'DELETE' ? {} : { body: '{}', headers: { 'content-type': 'application/json' } }) }),
  { params: Promise.resolve({ id: 'abc' }) },
);

beforeEach(() => { state.signedIn = true; state.perms = ['learn:self']; state.off = new Set(); state.asked = []; vi.spyOn(console, 'error').mockImplementation(() => {}); });

describe('ideas and issues routes: gates in order', () => {
  it('covers every route of spec 6b (13 files, 18 handlers)', () => { expect(ROWS).toHaveLength(18); });

  for (const r of ROWS) {
    it(`${r.name}: signed out gets 401, even when the module is off, and the module is not asked`, async () => {
      state.signedIn = false; state.off = new Set(['feedback.ideas', 'feedback.issues']);
      expect((await call(r)).status).toBe(401);
      expect(state.asked).toEqual([]);
    });

    it(`${r.name}: module off gets 404 before any permission or body check`, async () => {
      state.off = new Set([r.module]); state.perms = r.admin ? [] : ['learn:self'];
      const res = await call(r);
      expect(res.status).toBe(404);
      expect(state.asked).toEqual([r.module]);
    });

    if (r.admin) {
      it(`${r.name}: a learner gets 403`, async () => {
        state.perms = ['learn:self'];
        expect((await call(r)).status).toBe(403);
      });
      it(`${r.name}: institute:manage passes every gate and reaches the domain code`, async () => {
        state.perms = ['institute:manage'];
        const s = (await call(r)).status;
        expect([401, 403, 404]).not.toContain(s);
      });
    } else {
      it(`${r.name}: a signed-in member passes every gate`, async () => {
        const s = (await call(r)).status;
        expect([401, 403, 404]).not.toContain(s);
      });
    }
  }
});

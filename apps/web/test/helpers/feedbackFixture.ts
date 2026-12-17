/** Test people for the ideas and issues suites. Runs on the test database (needs TEST_DATABASE_URL); never imported by a pure test. */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { register } from '@/lib/domain/account';

const PW = 'Feedback-pass-12345';

export async function person(tag: string, opts: { admin?: boolean; birthYear?: number } = {}): Promise<Ctx> {
  const email = `fb.${tag}@test.in`;
  const birthYear = opts.birthYear ?? 1990;
  const minor = new Date().getFullYear() - birthYear - 1 < 18;
  await register({ name: `FB ${tag}`, email, password: PW, birthYear, acceptTerms: true, confirmNewAccount: true, // test people share a name pattern, so the look-alike check would stop them
    ...(minor ? { guardianEmail: `guardian.${tag}@test.in` } : {}) });
  const u = await prisma.user.findUniqueOrThrow({ where: { email } });
  const m = await prisma.membership.findFirstOrThrow({ where: { userId: u.id } });
  const t = await prisma.tenant.findUniqueOrThrow({ where: { id: m.tenantId }, select: { slug: true, name: true } });
  if (opts.admin) {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: 'tenant_admin' } });
    await prisma.membership.update({ where: { id: m.id }, data: { roleId: role.id } });
  }
  return {
    userId: u.id, email, name: `FB ${tag}`, tenantId: m.tenantId, tenantSlug: t.slug, tenantName: t.name, role: opts.admin ? 'tenant_admin' : 'learner', cohortId: m.cohortId, superAdmin: false,
    perms: opts.admin ? ['institute:manage', 'learn:self'] : ['learn:self'],
  };
}

let n = 0;
export const imageFile = (ctx: Ctx, over: Partial<{ mime: string; avStatus: string; entityType: string | null; entityId: string | null; ownerId: string; tenantId: string; sizeBytes: number }> = {}) =>
  prisma.file.create({ data: { tenantId: over.tenantId ?? ctx.tenantId, ownerId: over.ownerId ?? ctx.userId, s3Key: `test/fb/${Date.now()}-${++n}.png`, mime: over.mime ?? 'image/png', sizeBytes: over.sizeBytes ?? 100, avStatus: over.avStatus ?? 'validated', entityType: over.entityType ?? null, entityId: over.entityId ?? null } });

export const goodIdea = (title: string, extra: Record<string, unknown> = {}) => ({ title, body: 'A clear description of what would help and why it matters.', area: 'tools' as const, ...extra });
export const goodIssue = (title: string, extra: Record<string, unknown> = {}) => ({ title, actual: 'I pressed the button and nothing happened at all.', severity: 'minor' as const, ...extra });

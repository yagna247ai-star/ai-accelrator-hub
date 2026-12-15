/** Customize: read and save which modules an institution offers (docs/CUSTOMIZE_MODULES_SPEC.md). Rules are in customizeCore.ts. */
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { forbidden, notFound } from '@/lib/server/errors';
import { audit } from '@/lib/server/audit';
import { parseSettings } from './journeyAccess';
import { MODULES, cleanHidden, hiddenFromSettings, isOff } from './customizeCore';

export const canCustomize = (ctx: Ctx) => ctx.superAdmin || hasPerm(ctx, 'institute:manage');

/** What is off for an institution. Used by the menu, the redirect and the Tools page. */
export async function hiddenModules(tenantId: string): Promise<string[]> {
  const t = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { settings: true } });
  return hiddenFromSettings(t?.settings);
}

/**
 * Customize for API routes: a module that is off answers 404, never 403, so a closed module does not reveal itself.
 * Call it first in every route of the module, after signing in (a signed-out caller still gets 401).
 */
export async function requireModuleOn(ctx: Ctx, key: string): Promise<void> {
  if (isOff(await hiddenModules(ctx.tenantId), key)) throw notFound();
}

export async function getCustomize(ctx: Ctx) {
  if (!canCustomize(ctx)) throw forbidden();
  const hidden = await hiddenModules(ctx.tenantId);
  return {
    hidden,
    modules: MODULES.map(m => ({
      key: m.key, label: m.label, info: m.info, required: !!m.required, on: !isOff(hidden, m.key),
      subs: (m.subs ?? []).map(s => ({ key: s.key, label: s.label, on: !isOff(hidden, s.key) })),
    })),
  };
}

export async function setCustomize(ctx: Ctx, keys: unknown) {
  if (!canCustomize(ctx)) throw forbidden('Only a Super Admin or Institution Admin can change this.');
  const clean = cleanHidden(keys);
  await prisma.$transaction(async tx => {
    const t = await tx.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { settings: true } });
    const settings = parseSettings(t.settings);
    const before = hiddenFromSettings(t.settings);
    await tx.tenant.update({ where: { id: ctx.tenantId }, data: { settings: JSON.stringify({ ...settings, hiddenModules: clean }) } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'settings.customize', resourceType: 'Tenant', resourceId: ctx.tenantId, before: { hidden: before }, after: { hidden: clean } });
  });
  return getCustomize(ctx);
}

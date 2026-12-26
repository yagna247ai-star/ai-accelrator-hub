/**
 * Hackathon guests (docs/HACKATHON_GUEST_SPEC.md): outsiders who join an institution only for a hackathon,
 * by the hackathon's join link or by an email invitation from staff.
 */
import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, forbidden, notFound } from '@/lib/server/errors';
import { audit, notify } from '@/lib/server/audit';
import { appUrl, sendMail } from '@/lib/server/mail';
import { findUserByAnyEmail } from './identity';
import { inviteExpiry } from './invitationCore';
import { GUEST_ROLE, isJoinCode, joinPlan, newJoinCode } from './hackathonGuestCore';

type Tx = Prisma.TransactionClient;
const need = (ctx: Ctx) => { if (!hasPerm(ctx, 'cohort:manage')) throw forbidden('Only hackathon organisers can manage guests.'); };
const DEAD_LINK = 'This join link does not work. Ask the organiser for a new one.';
export const joinLink = (code: string) => `${appUrl()}/join/hackathon/${code}`;

/** The hackathon behind a join code, for the public join page: title and institution only (rule 9). */
export async function describeJoinCode(code: string) {
  if (!isJoinCode(code)) return null;
  const h = await prisma.hackathon.findUnique({ where: { guestJoinCode: code }, select: { title: true, slug: true, tenant: { select: { name: true, status: true } } } });
  if (!h || h.tenant.status !== 'active') return null;
  return { title: h.title, institution: h.tenant.name };
}

/**
 * Child safety for a person who already has an account: their settings in the new institution copy the most protective ones they
 * have anywhere (a minor stays a minor, keeps their guardian, and stays private). A brand-new account sets these at sign-up instead.
 */
async function protectiveSettings(userId: string) {
  const all = await prisma.userSetting.findMany({ where: { userId }, select: { ageBand: true, guardianEmail: true, guardianConsent: true } });
  const minor = all.find(s => s.ageBand === 'minor');
  return minor
    ? { ageBand: 'minor', guardianEmail: minor.guardianEmail, guardianConsent: minor.guardianConsent, leaderboardVisibility: 'private', globalOptIn: false }
    : { ageBand: 'adult', guardianConsent: 'not_required' };
}

/** Make `userId` a guest of the hackathon (rules 10–12). Used by the join link, guest invitations and sign-up. Runs inside `tx`. */
export async function addGuest(tx: Tx, a: { tenantId: string; hackathonId: string; userId: string; via: 'link' | 'invite'; newAccount?: boolean }) {
  const m = await tx.membership.findUnique({ where: { tenantId_userId: { tenantId: a.tenantId, userId: a.userId } }, include: { role: { select: { code: true } } } });
  const plan = joinPlan(m ? { role: m.role.code, status: m.status } : null);
  if (plan === 'suspended') throw forbidden('Your account in this institution is suspended.');
  if (plan === 'member') return { plan, changed: false };
  if (plan === 'create') {
    const role = await tx.role.findUniqueOrThrow({ where: { code: GUEST_ROLE } });
    await tx.membership.create({ data: { tenantId: a.tenantId, userId: a.userId, roleId: role.id, cohortId: null, status: 'active' } });
    if (!a.newAccount) {
      const safe = await protectiveSettings(a.userId);
      await tx.userSetting.upsert({ where: { tenantId_userId: { tenantId: a.tenantId, userId: a.userId } }, update: {}, create: { tenantId: a.tenantId, userId: a.userId, ...safe } });
    }
  } else if (m && m.status !== 'active') {
    await tx.membership.update({ where: { id: m.id }, data: { status: 'active' } }); // an "invited" guest membership becomes active on joining
  }
  const had = await tx.hackathonGuest.findUnique({ where: { hackathonId_userId: { hackathonId: a.hackathonId, userId: a.userId } } });
  if (!had) {
    await tx.hackathonGuest.create({ data: { tenantId: a.tenantId, hackathonId: a.hackathonId, userId: a.userId, via: a.via } });
    await audit(tx, { tenantId: a.tenantId, actorUserId: a.userId, action: 'hackathon.guest_joined', resourceType: 'Hackathon', resourceId: a.hackathonId, after: { via: a.via, newMembership: plan === 'create' } });
  }
  return { plan, changed: !had || plan === 'create' };
}

/** Rule 10: a signed-in person presses Join on the join page. */
export async function joinByCode(user: { userId: string }, code: string) {
  if (!isJoinCode(code)) throw notFound(DEAD_LINK);
  const h = await prisma.hackathon.findUnique({ where: { guestJoinCode: code }, select: { id: true, slug: true, tenantId: true, tenant: { select: { status: true } } } });
  if (!h || h.tenant.status !== 'active') throw notFound(DEAD_LINK);
  const r = await prisma.$transaction(tx => addGuest(tx, { tenantId: h.tenantId, hackathonId: h.id, userId: user.userId, via: 'link' }));
  return { tenantId: h.tenantId, slug: h.slug, plan: r.plan };
}

/** The hackathon a join code opens, for sign-up (rule 11). */
export async function hackathonForCode(code: string) {
  if (!isJoinCode(code)) return null;
  const h = await prisma.hackathon.findUnique({ where: { guestJoinCode: code }, select: { id: true, slug: true, title: true, tenantId: true, tenant: { select: { status: true } } } });
  return h && h.tenant.status === 'active' ? h : null;
}

/* ───────── Staff: the Guests block of the Hackathon builder (rules 8, 12, 15) ───────── */

async function staffHackathon(ctx: Ctx, id: string) {
  need(ctx);
  const h = await prisma.hackathon.findFirst({ where: { id, tenantId: ctx.tenantId }, select: { id: true, title: true, guestJoinCode: true } });
  if (!h) throw notFound('Hackathon not found.');
  return h;
}

export async function guestsView(ctx: Ctx, id: string) {
  const h = await staffHackathon(ctx, id);
  const [guests, pending] = await Promise.all([
    prisma.hackathonGuest.count({ where: { tenantId: ctx.tenantId, hackathonId: h.id } }),
    prisma.invitation.findMany({ where: { tenantId: ctx.tenantId, hackathonId: h.id, role: GUEST_ROLE, usedAt: null, withdrawnAt: null, expiresAt: { gt: new Date() } }, select: { id: true, email: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 50 }),
  ]);
  return { link: h.guestJoinCode ? joinLink(h.guestJoinCode) : null, guests, pending };
}

export async function setGuestLink(ctx: Ctx, id: string, action: 'link_on' | 'link_new' | 'link_off') {
  const h = await staffHackathon(ctx, id);
  const code = action === 'link_off' ? null : action === 'link_on' && h.guestJoinCode ? h.guestJoinCode : newJoinCode();
  await prisma.$transaction(async tx => {
    await tx.hackathon.update({ where: { id: h.id }, data: { guestJoinCode: code } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'hackathon.guest_link_changed', resourceType: 'Hackathon', resourceId: h.id, before: { on: !!h.guestJoinCode }, after: { on: !!code, action } });
  });
  return guestsView(ctx, id);
}

/** Rule 12: invite one outsider by email. Mail is best effort; the link is returned to share by hand. */
export async function inviteGuest(ctx: Ctx, id: string, input: { email: string; name?: string }) {
  const h = await staffHackathon(ctx, id);
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw badRequest('Enter a valid email address.', { email: 'Enter a valid email address.' });
  const existing = await findUserByAnyEmail(email);
  const inv = await prisma.$transaction(async tx => {
    const i = await tx.invitation.create({ data: { tenantId: ctx.tenantId, email, name: input.name?.trim().slice(0, 100) || null, role: GUEST_ROLE, hackathonId: h.id, cohortId: null, token: randomBytes(24).toString('base64url'), createdById: ctx.userId, expiresAt: inviteExpiry(new Date()) } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'invitation.created', resourceType: 'Invitation', resourceId: i.id, after: { email, role: GUEST_ROLE, hackathonId: h.id } });
    if (existing) await notify(tx, ctx.tenantId, existing.id, 'invitation', { title: `You are invited to the hackathon ${h.title}`, href: `/invite/${i.token}`, tone: 'info' }).catch(() => undefined);
    return i;
  });
  const link = `${appUrl()}/invite/${inv.token}`;
  let emailed = false;
  try {
    await sendMail({
      to: email, subject: `You are invited to ${h.title} on AI Accelerator Hub`,
      text: `${inv.name ? `Hi ${inv.name},\n\n` : ''}${ctx.tenantName} has invited you to take part in the hackathon "${h.title}".\n\nOpen this link, using this email address (${email}), to join:\n${link}\n\nThe invitation works once and expires in 14 days. If you did not expect it, ignore this email.`,
    });
    emailed = true;
  } catch (e) { console.error('guest invitation email not sent', e instanceof Error ? e.message : e); }
  return { id: inv.id, link, emailed };
}

/**
 * Invitations (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §4 steps 1 and 5): an owner admin invited by email, and a class list added in bulk.
 * An invitation never holds a password. It works once, for its own email, for 14 days. Mail is best effort: when SMTP is not set up the
 * admin still gets the link to share by hand.
 */
import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, conflict, forbidden, notFound } from '@/lib/server/errors';
import { audit, notify } from '@/lib/server/audit';
import { appUrl, sendMail } from '@/lib/server/mail';
import { findUserByAnyEmail } from './identity';
import { enrollInJourney, defaultJourney } from './journeyAccess';
import { GUEST_ROLE, inviteRoleChange } from './hackathonGuestCore';
import { addGuest } from './hackathonGuest';
import { inviteExpiry, inviteProblem, parseBulkList, previewBulk, MAX_BULK_ROWS, type PreviewRow } from './invitationCore';

const need = (ctx: Ctx) => { if (!hasPerm(ctx, 'members:manage')) throw forbidden('You cannot invite people to this institution.'); };
const ROLES = ['tenant_admin', 'learner'] as const;
const newToken = () => randomBytes(24).toString('base64url');
export const inviteLink = (token: string) => `${appUrl()}/invite/${token}`;

async function deliver(ctx: Ctx, inv: { email: string; role: string; token: string; name: string | null }, cohortName: string | null): Promise<boolean> {
  const as = inv.role === 'tenant_admin' ? 'an Institution Admin' : cohortName ? `a learner in ${cohortName}` : 'a learner';
  const link = inviteLink(inv.token);
  try {
    await sendMail({
      to: inv.email, subject: `You are invited to ${ctx.tenantName} on AI Accelerator Hub`,
      text: `${inv.name ? `Hi ${inv.name},\n\n` : ''}You have been invited to join ${ctx.tenantName} as ${as}.\n\nOpen this link, using this email address (${inv.email}), to accept:\n${link}\n\nThe invitation works once and expires in 14 days. If you did not expect it, ignore this email.`,
    });
    return true;
  } catch (e) { console.error('invitation email not sent', e instanceof Error ? e.message : e); return false; }
}

export async function listInvitations(ctx: Ctx) {
  need(ctx);
  const rows = await prisma.invitation.findMany({ where: { tenantId: ctx.tenantId, usedAt: null, withdrawnAt: null }, orderBy: { createdAt: 'desc' }, take: 200 });
  const now = Date.now();
  return rows.map(i => ({ id: i.id, email: i.email, name: i.name, role: i.role, cohortId: i.cohortId, createdAt: i.createdAt, expiresAt: i.expiresAt, expired: i.expiresAt.getTime() < now, link: inviteLink(i.token) }));
}

/** Invite one person by email, as an Institution Admin (the owner admin or a co-admin) or as a learner. */
export async function inviteByEmail(ctx: Ctx, input: { email: string; name?: string; role?: string; cohortId?: string | null }) {
  need(ctx);
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw badRequest('Enter a valid email address.', { email: 'Not a valid email.' });
  const role = input.role ?? 'tenant_admin';
  if (!(ROLES as readonly string[]).includes(role)) throw badRequest('Invite people as an Institution Admin or a learner.', { role: 'Choose a role.' });
  const existing = await findUserByAnyEmail(email);
  if (existing && await prisma.membership.findUnique({ where: { tenantId_userId: { tenantId: ctx.tenantId, userId: existing.id } } })) throw conflict('This person is already a member. To make them a co-admin, use People.');
  if (await prisma.invitation.findFirst({ where: { tenantId: ctx.tenantId, email, usedAt: null, withdrawnAt: null, expiresAt: { gt: new Date() } } })) throw conflict('This email already has a pending invitation. Resend it from the list instead.');
  let cohortName: string | null = null;
  if (input.cohortId) { const c = await prisma.cohort.findFirst({ where: { id: input.cohortId, tenantId: ctx.tenantId }, select: { name: true } }); if (!c) throw badRequest('That cohort is not in this institution.'); cohortName = c.name; }
  const inv = await prisma.$transaction(async tx => {
    const i = await tx.invitation.create({ data: { tenantId: ctx.tenantId, email, name: input.name?.trim().slice(0, 100) || null, role, cohortId: input.cohortId || null, token: newToken(), createdById: ctx.userId, expiresAt: inviteExpiry(new Date()) } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'invitation.created', resourceType: 'Invitation', resourceId: i.id, after: { email, role, cohortId: i.cohortId } });
    if (existing) await notify(tx, ctx.tenantId, existing.id, 'invitation', { title: `You are invited to ${ctx.tenantName}`, href: `/invite/${i.token}`, tone: 'info' }).catch(() => undefined);
    return i;
  });
  const emailed = await deliver(ctx, inv, cohortName);
  return { id: inv.id, link: inviteLink(inv.token), emailed };
}

export async function withdrawInvitation(ctx: Ctx, id: string) {
  need(ctx);
  const i = await prisma.invitation.findFirst({ where: { id, tenantId: ctx.tenantId, usedAt: null, withdrawnAt: null } });
  if (!i) throw notFound('That invitation is no longer pending.');
  await prisma.$transaction(async tx => {
    await tx.invitation.update({ where: { id }, data: { withdrawnAt: new Date() } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'invitation.withdrawn', resourceType: 'Invitation', resourceId: id, before: { email: i.email } });
  });
  return { ok: true as const };
}

/** Resend: a fresh 14 days from now and the same link, mailed again. */
export async function resendInvitation(ctx: Ctx, id: string) {
  need(ctx);
  const i = await prisma.invitation.findFirst({ where: { id, tenantId: ctx.tenantId, usedAt: null, withdrawnAt: null } });
  if (!i) throw notFound('That invitation is no longer pending.');
  const upd = await prisma.invitation.update({ where: { id }, data: { expiresAt: inviteExpiry(new Date()) } });
  const cohort = i.cohortId ? await prisma.cohort.findUnique({ where: { id: i.cohortId }, select: { name: true } }) : null;
  const emailed = await deliver(ctx, upd, cohort?.name ?? null);
  return { link: inviteLink(upd.token), emailed };
}

async function bulkContext(ctx: Ctx, defaultCohortId: string | null) {
  const [members, pending, cohorts] = await Promise.all([
    prisma.membership.findMany({ where: { tenantId: ctx.tenantId }, select: { user: { select: { email: true, emails: { select: { email: true } } } } } }),
    prisma.invitation.findMany({ where: { tenantId: ctx.tenantId, usedAt: null, withdrawnAt: null, expiresAt: { gt: new Date() } }, select: { email: true } }),
    prisma.cohort.findMany({ where: { tenantId: ctx.tenantId }, select: { id: true, name: true } }),
  ]);
  if (defaultCohortId && !cohorts.some(c => c.id === defaultCohortId)) throw badRequest('That cohort is not in this institution.');
  return {
    members: new Set(members.flatMap(m => [m.user.email, ...m.user.emails.map(e => e.email)].map(e => e.toLowerCase()))),
    pending: new Set(pending.map(p => p.email.toLowerCase())),
    cohorts: new Map(cohorts.map(c => [c.name.toLowerCase(), c.id])), defaultCohortId,
  };
}

/** Preview only: nothing is written. Shows which rows would become invitations and why the others would not. */
export async function previewBulkAdd(ctx: Ctx, text: string, defaultCohortId: string | null) {
  need(ctx);
  const parsed = parseBulkList(text);
  const rows: PreviewRow[] = parsed.rows.length ? previewBulk(parsed.rows, await bulkContext(ctx, defaultCohortId)) : [];
  return { rows, errors: parsed.errors, valid: rows.filter(r => r.status === 'valid').length, max: MAX_BULK_ROWS };
}

/** Create invitations for the valid rows only. No account is created and no password is sent. */
export async function bulkAdd(ctx: Ctx, text: string, defaultCohortId: string | null) {
  need(ctx);
  const { rows, errors } = await previewBulkAdd(ctx, text, defaultCohortId);
  if (errors.length && !rows.length) throw badRequest(errors[0].message);
  const valid = rows.filter(r => r.status === 'valid');
  if (!valid.length) throw badRequest('No row can be invited. Check the preview for the reasons.');
  const cohortNames = new Map((await prisma.cohort.findMany({ where: { tenantId: ctx.tenantId }, select: { id: true, name: true } })).map(c => [c.id, c.name]));
  const created = await prisma.$transaction(async tx => {
    const out = [];
    for (const r of valid) out.push(await tx.invitation.create({ data: { tenantId: ctx.tenantId, email: r.email, name: r.name || null, role: 'learner', cohortId: r.cohortId, token: newToken(), createdById: ctx.userId, expiresAt: inviteExpiry(new Date()) } }));
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'invitation.bulk_created', resourceType: 'Invitation', resourceId: out[0].id, after: { count: out.length, defaultCohortId } });
    return out;
  }, { timeout: 30_000, maxWait: 10_000 });
  let emailed = 0;
  for (let i = 0; i < created.length; i += 10) emailed += (await Promise.all(created.slice(i, i + 10).map(inv => deliver(ctx, inv, inv.cohortId ? cohortNames.get(inv.cohortId) ?? null : null)))).filter(Boolean).length;
  return { created: created.length, emailed, skipped: rows.length - valid.length };
}

/* ───────── The person who was invited ───────── */

export async function invitationByToken(token: string) {
  const i = await prisma.invitation.findUnique({ where: { token }, include: { tenant: { select: { name: true, code: true, status: true } } } });
  if (!i || i.tenant.status !== 'active') return null;
  return i;
}

/** What the invitation page shows before anyone signs in: who invited you, as what, and whether it still works. */
export async function describeInvitation(token: string) {
  const i = await invitationByToken(token);
  if (!i) return null;
  const problem = inviteProblem(i, i.email, new Date());
  const hackathon = i.role === GUEST_ROLE && i.hackathonId ? (await prisma.hackathon.findFirst({ where: { id: i.hackathonId, tenantId: i.tenantId }, select: { title: true } }))?.title ?? null : null;
  return { institution: i.tenant.name, code: i.tenant.code, role: i.role, email: i.email, hackathon, problem: problem && !/different email/.test(problem) ? problem : null };
}

/** Accept while signed in. The signed-in account must own the invited email. */
export async function acceptInvitation(ctx: { userId: string }, token: string) {
  const i = await invitationByToken(token);
  if (!i) throw notFound('This invitation was not found.');
  const user = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { email: true, emails: { select: { email: true } } } });
  if (!user) throw forbidden();
  const mine = [user.email, ...user.emails.map(e => e.email)].map(e => e.toLowerCase());
  const problem = mine.includes(i.email.toLowerCase()) ? inviteProblem(i, i.email, new Date()) : inviteProblem(i, user.email, new Date());
  if (problem) throw badRequest(problem);
  // docs/HACKATHON_GUEST_SPEC.md rule 12: a guest invitation adds the person to its hackathon only.
  if (i.role === GUEST_ROLE) {
    if (!i.hackathonId) throw badRequest('This invitation has no hackathon. Ask the organiser for a new one.');
    const hackathonId = i.hackathonId;
    const h = await prisma.hackathon.findFirst({ where: { id: hackathonId, tenantId: i.tenantId }, select: { slug: true } });
    if (!h) throw notFound('This hackathon no longer exists.');
    await prisma.$transaction(async tx => {
      await addGuest(tx, { tenantId: i.tenantId, hackathonId, userId: ctx.userId, via: 'invite' });
      await tx.invitation.update({ where: { id: i.id }, data: { usedAt: new Date() } });
      await audit(tx, { tenantId: i.tenantId, actorUserId: ctx.userId, action: 'invitation.used', resourceType: 'Invitation', resourceId: i.id, after: { role: i.role, hackathonId } });
    });
    return { tenantId: i.tenantId, role: i.role, href: `/hackathons/${h.slug}` };
  }
  const role = await prisma.role.findUniqueOrThrow({ where: { code: i.role } });
  const already = await prisma.membership.findUnique({ where: { tenantId_userId: { tenantId: i.tenantId, userId: ctx.userId } }, include: { role: { select: { code: true } } } });
  // Rule 13: a guest invited as a learner becomes one, with the course, as a new learner would. A member is never lowered.
  const change = already ? inviteRoleChange(already.role.code, i.role) : null;
  const becomesLearner = !already || (change === 'learner' && already.role.code === GUEST_ROLE);
  const journey = i.role === 'learner' && becomesLearner ? await joinCourse(i.tenantId, i.cohortId) : null;
  await prisma.$transaction(async tx => {
    if (already && change) {
      await tx.membership.update({ where: { id: already.id }, data: { roleId: role.id, ...(change === 'learner' && i.cohortId ? { cohortId: i.cohortId } : {}) } });
      if (change === 'learner') {
        await tx.streak.upsert({ where: { tenantId_userId: { tenantId: i.tenantId, userId: ctx.userId } }, update: {}, create: { tenantId: i.tenantId, userId: ctx.userId } });
        if (journey) await enrollInJourney(tx, { tenantId: i.tenantId, userId: ctx.userId, journeyId: journey, cohortId: i.cohortId });
      }
    }
    if (!already) {
      await tx.membership.create({ data: { tenantId: i.tenantId, userId: ctx.userId, roleId: role.id, cohortId: i.cohortId, status: 'active' } });
      await tx.userSetting.upsert({ where: { tenantId_userId: { tenantId: i.tenantId, userId: ctx.userId } }, update: {}, create: { tenantId: i.tenantId, userId: ctx.userId } });
      if (i.role === 'learner') {
        await tx.streak.upsert({ where: { tenantId_userId: { tenantId: i.tenantId, userId: ctx.userId } }, update: {}, create: { tenantId: i.tenantId, userId: ctx.userId } });
        if (journey) await enrollInJourney(tx, { tenantId: i.tenantId, userId: ctx.userId, journeyId: journey, cohortId: i.cohortId });
      }
    }
    await tx.invitation.update({ where: { id: i.id }, data: { usedAt: new Date() } });
    await audit(tx, { tenantId: i.tenantId, actorUserId: ctx.userId, action: 'invitation.used', resourceType: 'Invitation', resourceId: i.id, after: { role: i.role, cohortId: i.cohortId } });
  });
  return { tenantId: i.tenantId, role: i.role, href: '/dashboard' };
}

/** A learner invited to a cohort joins its course when it has one that is open, else the institution default. */
async function joinCourse(tenantId: string, cohortId: string | null): Promise<string | null> {
  if (cohortId) {
    const j = await prisma.journey.findFirst({ where: { tenantId, isPublished: true, levels: { some: { idx: 1 } }, cohorts: { some: { id: cohortId } } }, select: { id: true } });
    if (j) return j.id;
  }
  return (await defaultJourney(prisma, tenantId))?.id ?? null;
}

/** At sign-up: a pending invitation for this email in this institution sets the role and cohort. Returns it so the caller can mark it used. */
export async function invitationForSignup(tenantId: string, email: string) {
  const i = await prisma.invitation.findFirst({ where: { tenantId, email: email.toLowerCase(), usedAt: null, withdrawnAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
  return i;
}

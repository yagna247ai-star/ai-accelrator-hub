/**
 * Accounts: registration (public or via institution invite code), age-aware safety defaults (§21),
 * privacy settings, DPDP-style data export and deletion requests (§28).
 */
import { GUEST_ROLE } from './hackathonGuestCore';
import { addGuest, hackathonForCode } from './hackathonGuest';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { badRequest, conflict } from '@/lib/server/errors';
import { audit, notify } from '@/lib/server/audit';
import { signupSlug } from './joinCodeCore';
import { courseIn, defaultJourney, enrollInJourney, publicJourneyConfig, signupCourses } from './journeyAccess';
import { areaSchema, DEFAULT_AREA } from './areas';
import { assertNoDuplicate, recordPrimaryEmail } from './identity';
import { inviteProblem } from './invitationCore';
import { invitationByToken, invitationForSignup } from './invitations';

export const registerSchema = z.object({
  name: z.string({ error: 'Enter your name.' }).trim().min(2, 'Enter your full name.').max(100, 'Keep your name under 100 characters.'),
  email: z.string({ error: 'Enter your email.' }).trim().toLowerCase().email('Enter a valid email address.').max(254, 'That email is too long.'),
  password: z.string({ error: 'Choose a password.' }).min(10, 'Use at least 10 characters.').max(200, 'Use at most 200 characters.').regex(/[A-Za-z]/, 'Include at least one letter.').regex(/[0-9]/, 'Include at least one number.'),
  // Read the current year per request (a module-level value would go stale across New Year on a long-running server).
  birthYear: z.coerce.number({ error: 'Enter your year of birth.' }).int('Enter a whole year, e.g. 2001.').refine(y => y >= 1920 && y <= new Date().getFullYear(), { error: 'Enter a valid year of birth.' }),
  inviteCode: z.string().trim().max(40, 'That code is too long.').optional().or(z.literal('')), // institution code or cohort invite code
  journeySlug: z.string().trim().max(60).regex(/^[a-z0-9-]*$/, 'Choose a journey from the list.').optional().or(z.literal('')),
  guardianEmail: z.string().trim().toLowerCase().email('Enter a valid parent or guardian email.').optional().or(z.literal('')),
  acceptTerms: z.literal(true, { error: 'Accept the terms and privacy notice to continue.' }),
  // Critical tracks only: the learner confirms the Critical track rules (safety, privacy and ethics) before the track opens.
  trackAck: z.boolean().optional(),
  // The link from an invitation email: it brings the person to the institution that invited them, with the role it names.
  inviteToken: z.string().trim().max(80).optional().or(z.literal('')),
  // A hackathon join link (docs/HACKATHON_GUEST_SPEC.md rule 11): the account becomes a guest of that hackathon only.
  hackathonCode: z.string().trim().max(40).optional().or(z.literal('')),
  // Set after the person sees "You may already have an account" and says it is someone else (docs/IDENTITY_DEDUP_RESEARCH.md).
  confirmNewAccount: z.boolean().optional(),
}).refine(v => !v.guardianEmail || v.guardianEmail !== v.email, { path: ['guardianEmail'], error: 'Use your parent or guardian’s email, not your own.' });

/** Which institution a sign-up joins: an institution code, a cohort invite code, or AIHUB (docs/INSTITUTIONS_SPEC.md). */
export async function registrationTenant(inviteCode?: string): Promise<{ tenantId: string; cohortId: string | null }> {
  const { institutionForCode } = await import('./institutions');
  const r = await institutionForCode(inviteCode);
  return { tenantId: r.tenantId, cohortId: r.cohortId };
}

/** The course a batch follows, when its code is used and it has one that is open: this institution's published course with a Level 1. */
async function cohortCourseFor(tenantId: string, cohortId: string | null) {
  if (!cohortId) return null;
  const co = await prisma.cohort.findUnique({ where: { id: cohortId }, select: { name: true, journeyId: true } });
  if (!co?.journeyId) return null;
  const j = await prisma.journey.findFirst({ where: { id: co.journeyId, tenantId, isPublished: true, levels: { some: { idx: 1 } } }, select: { id: true, slug: true, title: true, config: true } });
  return j ? { cohortName: co.name, ...j } : null;
}

/** Journeys a new learner may pick on the sign-up form (published only, default first). */
export async function journeysForSignup(inviteCode?: string) {
  const { tenantId } = await registrationTenant(inviteCode);
  return signupCourses(prisma, tenantId);
}

/** The sign-up form's data for a code: the courses to show, and the batch when the code is a cohort's (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §6). */
export async function signupOptions(inviteCode?: string) {
  const { tenantId, cohortId } = await registrationTenant(inviteCode);
  const [courses, fixed] = await Promise.all([signupCourses(prisma, tenantId), cohortCourseFor(tenantId, cohortId)]);
  if (!fixed) return { courses, cohort: null as null | { name: string; fixedCourse: boolean } };
  const mine = courses.filter(c => c.slug === fixed.slug); // the batch's course, as the one tile
  return { courses: mine.length ? mine : courses, cohort: { name: fixed.cohortName, fixedCourse: mine.length > 0 } };
}

export async function register(input: z.infer<typeof registerSchema>) {
  // Only the birth year is collected (data minimisation), so use the youngest age the learner could be:
  // someone born in December 2008 is still 17 in January 2026. Child safety policy §2.
  const age = new Date().getFullYear() - input.birthYear - 1;
  if (age < 13) throw badRequest('Learners under 13 must be enrolled by their school or guardian.');
  const minor = age < 18;
  if (minor && !input.guardianEmail) throw badRequest('Learners under 18 need a parent or guardian email for consent.', { guardianEmail: 'Required for learners under 18.' });
  await assertNoDuplicate({ name: input.name, email: input.email }, { confirmedNew: input.confirmNewAccount }); // docs/IDENTITY_DEDUP_SPEC.md: same mailbox or same person, no second account

  const joinH = input.hackathonCode ? await hackathonForCode(input.hackathonCode) : null;
  if (input.hackathonCode && !joinH) throw badRequest('This join link does not work. Ask the organiser for a new one.');
  const base = joinH ? { tenantId: joinH.tenantId, cohortId: null } : await registrationTenant(input.inviteCode);
  // An invitation for this email (by its link, or found by email in the institution being joined) sets the role and the cohort. Adults only.
  let invite = null as Awaited<ReturnType<typeof invitationForSignup>>;
  if (!minor) {
    const byToken = input.inviteToken ? await invitationByToken(input.inviteToken) : null;
    if (byToken && !inviteProblem(byToken, input.email, new Date())) invite = byToken;
    else invite = await invitationForSignup(base.tenantId, input.email);
  }
  // A guest invitation only counts when no join link was used, or when it is for the same institution.
  if (joinH && invite && invite.tenantId !== joinH.tenantId) invite = null;
  const guestInvite = invite?.role === GUEST_ROLE && invite.hackathonId ? invite.hackathonId : null;
  const guestOf = joinH ? { hackathonId: joinH.id, via: 'link' as const } : guestInvite ? { hackathonId: guestInvite, via: 'invite' as const } : null;
  const tenantId = invite?.tenantId ?? base.tenantId;
  const cohortId = guestOf ? null : invite ? invite.cohortId ?? (invite.tenantId === base.tenantId ? base.cohortId : null) : base.cohortId;
  const asAdmin = invite?.role === 'tenant_admin';
  const guestSlug = guestOf ? (await prisma.hackathon.findFirst({ where: { id: guestOf.hackathonId, tenantId }, select: { slug: true } }))?.slug ?? null : null;
  if (guestOf && !guestSlug) throw badRequest('This hackathon no longer exists.');
  // The learner's chosen course: one published in this institution or in the shared catalogue; otherwise the institution's default.
  let journey: { id: string; slug?: string; title?: string; fromTenantId: string } | null;
  const batch = asAdmin || guestOf ? null : await cohortCourseFor(tenantId, cohortId); // a cohort's own course wins over any choice (spec AC-5)
  if (asAdmin || guestOf) {
    journey = null; // an invited admin runs the institution; a hackathon guest has no course (docs/HACKATHON_GUEST_SPEC.md)
  } else if (batch) {
    if (publicJourneyConfig(batch.config)?.track === 'critical' && !input.trackAck) throw badRequest('Confirm the Critical track rules to start the Critical track.', { trackAck: 'Tick the box to confirm the rules for the Critical track.' });
    journey = { id: batch.id, slug: batch.slug, title: batch.title, fromTenantId: tenantId };
  } else if (signupSlug(null, input.journeySlug ?? '')) {
    journey = (await signupCourses(prisma, tenantId)).find(j => j.slug === input.journeySlug) ?? null;
    if (!journey) throw badRequest('That journey is not open for registration.', { journeySlug: 'Choose a journey from the list.' });
    const track = (journey as { config?: { track?: string } | null }).config?.track;
    if (track === 'critical' && !input.trackAck) throw badRequest('Confirm the Critical track rules to start the Critical track.', { trackAck: 'Tick the box to confirm the rules for the Critical track.' });
  } else {
    const own = await defaultJourney(prisma, tenantId);
    journey = own ? { id: own.id, fromTenantId: tenantId } : (await signupCourses(prisma, tenantId)).find(j => j.isDefault) ?? null;
  }
  const fromCatalogue = !!journey && journey.fromTenantId !== tenantId; // copied into this institution right after the account exists
  const l1 = journey ? await prisma.level.findFirst({ where: { journeyId: journey.id, idx: 1 } }) : null;
  const learner = await prisma.role.findUniqueOrThrow({ where: { code: invite?.role === 'tenant_admin' ? 'tenant_admin' : 'learner' } });
  const hash = await bcrypt.hash(input.password, 11);

  const created = await prisma.$transaction(async tx => {
    const user = await tx.user.create({ data: { email: input.email, name: input.name, passwordHash: hash, emailVerified: false, area: DEFAULT_AREA } });
    await recordPrimaryEmail(tx, user.id, input.email);
    if (!guestOf) await tx.membership.create({ data: { tenantId, userId: user.id, roleId: learner.id, cohortId, status: 'active' } });
    await tx.userSetting.create({ data: { tenantId, userId: user.id, ageBand: minor ? 'minor' : 'adult', guardianEmail: minor ? input.guardianEmail || null : null, guardianConsent: minor ? 'pending' : 'not_required', leaderboardVisibility: minor ? 'private' : 'cohort', globalOptIn: false } });
    await tx.streak.create({ data: { tenantId, userId: user.id } });
    await tx.entitlement.create({ data: { tenantId, userId: user.id, feature: 'ai_credits', remaining: 40 } });
    if (journey && l1 && !fromCatalogue) await enrollInJourney(tx, { tenantId, userId: user.id, journeyId: journey.id, cohortId });
    if (guestOf) await addGuest(tx, { tenantId, hackathonId: guestOf.hackathonId, userId: user.id, via: guestOf.via, newAccount: true });
    await audit(tx, { tenantId, actorUserId: user.id, action: 'user.registered', resourceType: 'User', resourceId: user.id, after: { viaInvite: !!cohortId, minor } });
    if (invite) {
      await tx.invitation.update({ where: { id: invite.id }, data: { usedAt: new Date() } });
      await audit(tx, { tenantId, actorUserId: user.id, action: 'invitation.used', resourceType: 'Invitation', resourceId: invite.id, after: { role: invite.role, cohortId } });
    }
    if (guestSlug) await notify(tx, tenantId, user.id, 'welcome', { title: 'Welcome to the hackathon', body: minor ? 'Guardian consent is pending. Team features unlock once your guardian approves.' : 'Open the hackathon to see this week’s tasks.', href: `/hackathons/${guestSlug}`, tone: 'gold' });
    else await notify(tx, tenantId, user.id, 'welcome', { title: 'Welcome to AI Accelerator Hub', body: !l1 ? 'Your account is ready. Choose your course to begin.' : minor ? 'Guardian consent is pending. Learning is open now; community features unlock once your guardian approves.' : `Start with Level 1 — ${l1.title}.`, href: l1 ? `/levels/${l1.code}` : '/levels', tone: 'gold' });
    return { userId: user.id, minor, guardianConsent: minor ? 'pending' : 'not_required', next: guestSlug ? `/hackathons/${guestSlug}` : null };
  }, { maxWait: 10_000, timeout: 15_000 }).catch((e: unknown) => {
    // Two submits racing past the findUnique check above: the unique index on email decides.
    if ((e as { code?: string })?.code === 'P2002') throw conflict('An account with this email already exists. Try signing in.');
    throw e;
  });
  // A catalogue course is copied into this institution now and the learner starts on it. If that fails, the account is still good:
  // the learner meets "Choose your course" on first sign-in (docs/REGISTRATION_REDESIGN_SPEC.md §2b).
  if (fromCatalogue && journey && l1) {
    try {
      const journeyId = await courseIn(tenantId, { id: journey.id, slug: journey.slug ?? '', title: journey.title ?? '', fromTenantId: journey.fromTenantId }, created.userId);
      await prisma.$transaction(tx => enrollInJourney(tx, { tenantId, userId: created.userId, journeyId, cohortId }));
    } catch (e) { console.error('catalogue course not started at sign-up', e instanceof Error ? e.message : e); }
  }
  return created;
}

export async function getSettings(ctx: Ctx) {
  return prisma.userSetting.upsert({ where: { tenantId_userId: { tenantId: ctx.tenantId, userId: ctx.userId } }, update: {}, create: { tenantId: ctx.tenantId, userId: ctx.userId } });
}

export const settingsSchema = z.object({ leaderboardVisibility: z.enum(['cohort', 'private']).optional(), globalOptIn: z.boolean().optional(), quietHours: z.boolean().optional(), preferredLanguage: z.enum(['en', 'hi', 'te', 'ta', 'kn', 'ml']).optional(), area: areaSchema.optional() });
export async function updateSettings(ctx: Ctx, input: z.infer<typeof settingsSchema>) {
  const cur = await getSettings(ctx);
  if (cur.ageBand === 'minor' && (input.globalOptIn || input.leaderboardVisibility === 'cohort') && cur.guardianConsent !== 'granted') throw badRequest('Your guardian needs to approve this setting first.');
  const { preferredLanguage, area, ...rest } = input;
  return prisma.$transaction(async tx => {
    const s = await tx.userSetting.update({ where: { id: cur.id }, data: rest });
    if (preferredLanguage) await tx.user.update({ where: { id: ctx.userId }, data: { preferredLanguage } });
    if (area !== undefined) await tx.user.update({ where: { id: ctx.userId }, data: { area } });
    if (input.globalOptIn !== undefined && input.globalOptIn !== cur.globalOptIn) await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: input.globalOptIn ? 'consent.global_granted' : 'consent.global_withdrawn', resourceType: 'UserSetting', resourceId: s.id });
    if (input.leaderboardVisibility && input.leaderboardVisibility !== cur.leaderboardVisibility) await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'privacy.visibility_changed', resourceType: 'UserSetting', resourceId: s.id, after: { v: input.leaderboardVisibility } });
    return s;
  });
}

/** The person's own ideas, the ideas they voted for, and their issue reports (public history only: no internal notes, assignee or release text). */
async function exportFeedback(ctx: Ctx) {
  const [ideas, votes, reports] = await Promise.all([
    prisma.idea.findMany({ where: { tenantId: ctx.tenantId, authorId: ctx.userId }, orderBy: { createdAt: 'asc' }, select: { id: true, title: true, body: true, area: true, status: true, declineReason: true, publicNote: true, shippedNote: true, shippedAt: true, voteCount: true, createdAt: true } }),
    prisma.ideaVote.findMany({ where: { userId: ctx.userId, idea: { tenantId: ctx.tenantId } }, orderBy: { createdAt: 'asc' }, select: { ideaId: true, createdAt: true, idea: { select: { title: true } } } }),
    prisma.issueReport.findMany({ where: { tenantId: ctx.tenantId, reporterId: ctx.userId }, orderBy: { createdAt: 'asc' }, select: { id: true, title: true, actual: true, expected: true, severity: true, status: true, pageUrl: true, role: true, device: true, lastError: true, createdAt: true, events: { orderBy: { createdAt: 'asc' }, select: { fromStatus: true, toStatus: true, note: true, createdAt: true } } } }),
  ]);
  const shots = await prisma.feedbackFile.findMany({ where: { OR: [{ kind: 'idea', parentId: { in: ideas.map(i => i.id) } }, { kind: 'issue', parentId: { in: reports.map(r => r.id) } }] }, select: { kind: true, parentId: true, fileId: true } });
  const of = (kind: string, id: string) => shots.filter(s => s.kind === kind && s.parentId === id).map(s => s.fileId);
  return {
    ideas: ideas.map(i => ({ ...i, screenshotFileIds: of('idea', i.id) })),
    ideaVotes: votes.map(v => ({ ideaId: v.ideaId, ideaTitle: v.idea.title, votedAt: v.createdAt })),
    issueReports: reports.map(r => ({ ...r, screenshotFileIds: of('issue', r.id) })),
  };
}

export async function exportMyData(ctx: Ctx) {
  const where = { tenantId: ctx.tenantId, userId: ctx.userId };
  const [user, settings, enrollments, progress, submissions, xp, streak, badges, notifications, ai] = await Promise.all([
    prisma.user.findUnique({ where: { id: ctx.userId }, select: { id: true, email: true, name: true, preferredLanguage: true, createdAt: true } }),
    prisma.userSetting.findUnique({ where: { tenantId_userId: where } }),
    prisma.enrollment.findMany({ where }), prisma.progress.findMany({ where, include: { activityProgress: true } }),
    prisma.submission.findMany({ where, include: { reviews: { select: { verdict: true, weightedAvg: true, rubricScores: true, feedbackMd: true, reviewedAt: true } } } }),
    prisma.xpLedger.findMany({ where, orderBy: { createdAt: 'asc' } }), prisma.streak.findUnique({ where: { tenantId_userId: where } }),
    prisma.userBadge.findMany({ where: { userId: ctx.userId }, include: { badge: { select: { code: true, name: true } } } }),
    prisma.notification.findMany({ where }), prisma.aiConversation.findMany({ where, include: { messages: { select: { role: true, contentMd: true, createdAt: true } } } }),
  ]);
  const [learnerProfile, agentLabRuns, helpRequests] = await Promise.all([prisma.learnerProfile.findUnique({ where: { tenantId_userId: where } }), prisma.agentLabRun.findMany({ where }), prisma.helpRequest.findMany({ where: { tenantId: where.tenantId, learnerId: where.userId }, include: { messages: true } })]);
  const feedback = await exportFeedback(ctx);
  await audit(prisma, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'privacy.data_exported', resourceType: 'User', resourceId: ctx.userId });
  return { exportedAt: new Date().toISOString(), institution: ctx.tenantName, user, settings, enrollments, progress, submissions, xpLedger: xp, streak, badges, notifications, aiConversations: ai, learnerProfile, agentLabRuns, helpRequests, ...feedback };
}

export async function requestDeletion(ctx: Ctx) {
  const s = await getSettings(ctx);
  if (s.deletionRequestedAt) throw conflict('A deletion request is already in progress.');
  await prisma.$transaction(async tx => { await tx.userSetting.update({ where: { id: s.id }, data: { deletionRequestedAt: new Date() } }); await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'privacy.deletion_requested', resourceType: 'User', resourceId: ctx.userId }); });
  return { ok: true, note: 'Your request is recorded. Personal data is deleted within 30 days after institution review; you can cancel within 7 days.' };
}

import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { hiddenModules } from '@/lib/domain/customize';
import { pathHidden, visibleNav } from '@/lib/domain/customizeCore';
import { getCtx, hasPerm, isLearner } from '@/lib/server/context';
import { ROLE_LABEL } from '@/lib/server/rbac';
import { prisma } from '@/lib/prisma';
import { totalXp } from '@/lib/domain/xp';
import { streakView } from '@/lib/domain/streak';
import { journeyOverview } from '@/lib/domain/journey';
import { profileBadge } from '@/lib/domain/levelTitles';
import { areaStandings } from '@/lib/domain/standings';
import { myAreaCrown } from '@/lib/domain/standingsCore';
import { proofChecks } from '@/lib/domain/proofConfirm';
import { Shell, type NavItem } from '@/components/app/Shell';
import { isGuest, guestPathAllowed, guestNav } from '@/lib/domain/hackathonGuestCore';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getCtx();
  if (!ctx) redirect('/login');
  if (ctx.mustChangePassword) redirect('/settings/password'); // an admin asked for a new password (lives outside this layout)
  // docs/HACKATHON_GUEST_SPEC.md rules 2 and 4: a hackathon guest gets only the hackathon menu, and any other page sends them to Hackathons.
  if (isGuest(ctx)) {
    if (!guestPathAllowed(ctx, (await headers()).get('x-pathname') ?? '')) redirect('/hackathons');
    const [tenantRow, me, unread, memberships] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: ctx.tenantId }, select: { name: true, logoUrl: true } }),
      prisma.user.findUnique({ where: { id: ctx.userId }, select: { avatarUrl: true } }),
      prisma.notification.count({ where: { tenantId: ctx.tenantId, userId: ctx.userId, channel: 'in_app', state: { not: 'read' } } }),
      prisma.membership.count({ where: { userId: ctx.userId, status: 'active', tenant: { status: 'active' } } }),
    ]);
    return <Shell user={{ name: ctx.name, roleLabel: ROLE_LABEL[ctx.role], tenant: ctx.tenantName, avatarUrl: me?.avatarUrl ?? null, badge: null, crown: null }} nav={guestNav()} unread={unread} institution={{ name: tenantRow?.name ?? ctx.tenantName, logoUrl: tenantRow?.logoUrl ?? null, canSwitch: memberships > 1 }} xp={null} streak={null} reportButton={false}>{children}</Shell>;
  }
  const nav: NavItem[] = [];
  const learner = isLearner(ctx);
  if (learner) nav.push(
    { href: '/dashboard', label: 'Mission Control', icon: 'rocket', group: 'Learn' },
    { href: '/levels', label: 'Journey', icon: 'map', group: 'Learn' },
    { href: '/onboarding', label: 'My Path', icon: 'compass', group: 'Learn' },
    { href: '/agent-lab', label: 'Agent Lab', icon: 'rocket', group: 'Learn' },
    { href: '/hackathons', label: 'Hackathons', icon: 'users', group: 'Learn' },
    { href: '/achievements', label: 'Achievements', icon: 'award', group: 'Learn' },
    { href: '/ranks', label: 'Ranks', icon: 'ranks', group: 'Community' },
    { href: '/feed', label: 'Feed', icon: 'compass', group: 'Community' },
    { href: '/showcase', label: 'Showcase', icon: 'award', group: 'Community' },
    { href: '/library', label: 'Open-source Library', icon: 'book', group: 'Community' },
    { href: '/ideas', label: 'Idea Lab', icon: 'star', group: 'Community' }, // docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md
    { href: '/issues', label: 'Report a Problem', icon: 'lifebuoy', group: 'Support' },
  );
  if (hasPerm(ctx, 'ai:use')) nav.push({ href: '/coach', label: 'AI Coaches', icon: 'lifebuoy', group: 'Support' });
  nav.push({ href: '/help', label: 'Help', icon: 'book', group: 'Support' }); // the Simple Guide; the "?" button in the top bar opens the same guide for the current page. Hideable in Settings, Customize.
  if (hasPerm(ctx, 'review:read')) {
    const pending = await prisma.submission.count({ where: { tenantId: ctx.tenantId, state: 'pending', userId: { not: ctx.userId } } });
    nav.push({ href: '/review', label: 'Review Queue', icon: 'inbox', group: 'Review', count: pending });
    const labPending = await prisma.agentLabRun.count({ where: { tenantId: ctx.tenantId, state: 'submitted', userId: { not: ctx.userId } } });
    nav.push({ href: '/review/agent-lab', label: 'Agent Lab Proofs', icon: 'shield', group: 'Review', count: labPending });
    const proofsOpen = (await proofChecks(ctx)).length; // docs/PROOF_CONFIRM_SPEC.md
    nav.push({ href: '/review/proofs', label: 'Screenshot Proofs', icon: 'shield', group: 'Review', count: proofsOpen });
    const helpOpen = await prisma.helpRequest.count({ where: { tenantId: ctx.tenantId, state: 'open', learnerId: { not: ctx.userId } } });
    nav.push({ href: '/review/help', label: 'Help Requests', icon: 'lifebuoy', group: 'Review', count: helpOpen });
  }
  // Staff menu grouped by what an admin does (docs/ACCESS_MODULES_AND_NAV_SPEC.md).
  if (hasPerm(ctx, 'analytics:read')) nav.push({ href: '/admin', label: 'Analytics', icon: 'chart', group: 'Overview' });
  if (hasPerm(ctx, 'members:read')) nav.push({ href: '/settings/people', label: 'People', icon: 'users', group: 'People' });
  if (hasPerm(ctx, 'institute:manage')) nav.push({ href: '/settings/setup', label: 'Setup', icon: 'layers', group: 'Overview' }); // docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md
  if (ctx.superAdmin) nav.push({ href: '/settings/institute', label: 'Institutions', icon: 'layers', group: 'Overview' });
  if (ctx.superAdmin) nav.push({ href: '/settings/access', label: 'Access', icon: 'shield', group: 'People' });
  if (hasPerm(ctx, 'cohort:read')) nav.push({ href: '/admin/cohorts', label: 'Cohorts & Sessions', icon: 'layers', group: 'People' });
  if (hasPerm(ctx, 'materials:manage') || hasPerm(ctx, 'content:manage')) nav.push({ href: '/admin/materials', label: 'Day materials', icon: 'book', group: 'Content' });
  if (hasPerm(ctx, 'content:manage')) nav.push({ href: '/admin/content', label: 'Content review', icon: 'book', group: 'Content' });
  if (hasPerm(ctx, 'content:manage')) nav.push({ href: '/admin/journeys', label: 'Journey Builder', icon: 'map', group: 'Content' });
  if (!learner) nav.push({ href: '/ranks', label: 'Ranks', icon: 'ranks', group: 'Community' });
  if (!learner && hasPerm(ctx, 'community:moderate')) nav.push({ href: '/admin/showcase', label: 'Showcase', icon: 'star', group: 'Community' });
  else if (!learner) nav.push({ href: '/showcase', label: 'Showcase', icon: 'star', group: 'Community' });
  if (hasPerm(ctx, 'community:moderate')) nav.push({ href: '/admin/moderation', label: 'Moderation', icon: 'shield', group: 'Community' });
  if (hasPerm(ctx, 'institute:manage')) { // learner ideas and problem reports: the staff side (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md)
    nav.push({ href: '/admin/ideas', label: 'Ideas inbox', icon: 'inbox', group: 'People' });
    nav.push({ href: '/admin/issues', label: 'Issues board', icon: 'lifebuoy', group: 'People' });
  }
  if (hasPerm(ctx, 'cohort:manage')) nav.push({ href: '/admin/hackathons', label: 'Hackathon Builder', icon: 'users', group: 'Community' });
  if (hasPerm(ctx, 'audit:read')) nav.push({ href: '/admin/audit', label: 'Audit Log', icon: 'shield', group: 'Governance' });
  if (hasPerm(ctx, 'institute:manage')) nav.push({ href: '/api-docs', label: 'API docs', icon: 'book', group: 'Governance' }); // docs/API_DOCS_SPEC.md
  if (!learner) nav.push({ href: '/library', label: 'Open-source Library', icon: 'book', group: 'Resources' });
  if (learner) nav.push({ href: '/career', label: 'Career', icon: 'award', group: 'Grow' });
  if (learner) nav.push({ href: '/resources', label: 'Resources', icon: 'book', group: 'Resources' }); // docs/RESOURCES_MODULE_SPEC.md
  if (learner) nav.push({ href: '/tools', label: 'Tools to Elevate Skills', icon: 'award', group: 'Grow' }); // docs/PROFILE_TOOLS_SPEC.md
  if (hasPerm(ctx, 'talent:discover')) nav.push({ href: '/talent', label: 'Talent', icon: 'users', group: 'Governance' });
  if (hasPerm(ctx, 'billing:self')) nav.push({ href: '/billing', label: 'Plans & Billing', icon: 'card', group: 'Account' });
  nav.push({ href: '/settings', label: 'Settings', icon: 'settings', group: 'Account' });

  // Customize (docs/CUSTOMIZE_MODULES_SPEC.md): what this institution turned off leaves the menu and its pages close.
  const off = await hiddenModules(ctx.tenantId);
  if (off.length && pathHidden(off, (await headers()).get('x-pathname') ?? '')) redirect(learner ? '/dashboard' : '/settings');
  nav.splice(0, nav.length, ...visibleNav(nav, off));

  const me = await prisma.user.findUnique({ where: { id: ctx.userId }, select: { avatarUrl: true } });
  // Institution switcher (docs/INSTITUTIONS_SPEC.md): Super Admin → any institution; others → when they belong to more than one.
  const [tenantRow, activeMemberships] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: ctx.tenantId }, select: { name: true, logoUrl: true } }),
    ctx.superAdmin ? Promise.resolve(2) : prisma.membership.count({ where: { userId: ctx.userId, status: 'active', tenant: { status: 'active' } } }),
  ]);
  const overview = learner ? await journeyOverview(ctx).catch(() => null) : null;
  // The crown on the photo is the live area crown from Ranks (top 3 of the learner's area in this course): it goes when they drop out.
  const areaCrown = overview ? myAreaCrown((await areaStandings(ctx, undefined, overview.enrollment.journeyId).catch(() => null))?.areas) : null;
  // The finished level shown next to the profile photo (docs/PROFILE_LEVELS_SPEC.md AC-6).
  const badge = overview ? profileBadge(overview.enrollment.journey.title, overview.levels) : null;
  const [unread, xp, streak] = await Promise.all([
    prisma.notification.count({ where: { tenantId: ctx.tenantId, userId: ctx.userId, channel: 'in_app', state: { not: 'read' } } }),
    learner ? totalXp(ctx.tenantId, ctx.userId) : Promise.resolve(null),
    learner ? prisma.streak.findUnique({ where: { tenantId_userId: { tenantId: ctx.tenantId, userId: ctx.userId } } }) : Promise.resolve(null),
  ]);
  const sv = learner ? streakView(streak) : null;
  return <Shell user={{ name: ctx.name, roleLabel: ROLE_LABEL[ctx.role], tenant: ctx.tenantName, avatarUrl: me?.avatarUrl ?? null, badge, crown: areaCrown ? `Area crown #${areaCrown.tier} · ${areaCrown.area}` : null }} nav={nav} unread={unread} institution={{ name: tenantRow?.name ?? ctx.tenantName, logoUrl: tenantRow?.logoUrl ?? null, canSwitch: ctx.superAdmin || activeMemberships > 1 }} xp={xp} streak={sv ? { status: sv.status, current: sv.current } : null} reportButton={!pathHidden(off, '/issues')}>{children}</Shell>;
}

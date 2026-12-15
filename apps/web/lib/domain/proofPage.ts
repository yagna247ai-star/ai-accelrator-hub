/**
 * Skill Elevation Kit and Proof Page (docs/SKILL_ELEVATION_SPEC.md). Evidence comes only from what the platform recorded;
 * the page is private until an adult learner publishes it.
 */
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, conflict, forbidden } from '@/lib/server/errors';
import { audit } from '@/lib/server/audit';
import { appUrl } from '@/lib/server/mail';
import { addCertificationUrl, githubProfileReadme, linkedinAbout, linkedinHeadline, linkedinSkills, makeHandle, platformPlan, postTemplate, projectBullets, validateLink, visibilityScore, type Evidence, type LinkKind } from './elevateCore';

const parseList = (raw: string | null | undefined): string[] => { try { const v = JSON.parse(raw ?? '[]'); return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []; } catch { return []; } };
const trackOf = (slug: string) => /data|analy|sql/i.test(slug) ? 'data' : /agent/i.test(slug) ? 'agents' : /ml|machine/i.test(slug) ? 'ml' : 'genai';
const siteUrl = () => { try { return appUrl(); } catch { return ''; } };
export const proofUrl = (handle: string) => `${siteUrl()}/p/${handle}`;

/** Why this person cannot publish a public page, or null. Under 18 and deletion requests are never public. */
export async function publishBlock(userId: string): Promise<string | null> {
  const settings = await prisma.userSetting.findMany({ where: { userId }, select: { ageBand: true, deletionRequestedAt: true } });
  if (settings.some(s => s.ageBand !== 'adult')) return 'Under-18 learners cannot publish a public page.';
  if (settings.some(s => s.deletionRequestedAt)) return 'A data-deletion request is in progress.';
  return null;
}

/** Everything the platform knows about this person's work. `publicOnly` limits projects to those already made public in the showcase. */
export async function loadEvidence(userId: string, opts: { publicOnly?: boolean; proofPageUrl?: string | null } = {}): Promise<Evidence & { handleLinks: Record<LinkKind, string | null> }> {
  const [user, pp, progress, projects, badges, talent, xp, enrol] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, githubUsername: true } }),
    prisma.publicProfile.findUnique({ where: { userId } }),
    prisma.progress.findMany({ where: { userId, state: 'approved' }, orderBy: { completedAt: 'asc' }, include: { level: { select: { idx: true, title: true } }, submissions: { where: { state: 'approved' }, orderBy: { submittedAt: 'desc' }, take: 1, include: { reviews: { orderBy: { reviewedAt: 'desc' }, take: 1 } } } } }),
    prisma.project.findMany({ where: { userId, status: 'visible', ...(opts.publicOnly ? { isPublic: true } : {}) }, orderBy: { createdAt: 'desc' }, take: 12, include: { repos: { select: { repoUrl: true, linkStatus: true } } } }),
    prisma.userBadge.findMany({ where: { userId }, include: { badge: { select: { name: true } } }, take: 20 }),
    prisma.talentProfile.findMany({ where: { userId }, select: { skills: true } }),
    prisma.xpLedger.aggregate({ where: { userId }, _sum: { amount: true } }),
    prisma.enrollment.findFirst({ where: { userId }, orderBy: { enrolledAt: 'asc' }, select: { journey: { select: { slug: true } } } }),
  ]);
  const links: Record<LinkKind, string | null> = { linkedin: pp?.linkedinUrl ?? null, dev: pp?.devUrl ?? null, kaggle: pp?.kaggleUrl ?? null, blog: pp?.blogUrl ?? null };
  return {
    name: user.name ?? 'Learner', track: trackOf(enrol?.journey.slug ?? ''), xp: xp._sum.amount ?? 0,
    skills: talent.flatMap(t => parseList(t.skills)),
    levels: progress.map(p => { const r = p.submissions[0]?.reviews[0]; return { idx: p.level.idx, title: p.level.title, verdict: 'approved', review: r?.isAiReview === false ? 'mentor' as const : 'rubric' as const, score: r?.weightedAvg != null ? Math.round(r.weightedAvg) : null, approvedAt: (p.completedAt ?? p.updatedAt).toISOString().slice(0, 10) }; }),
    projects: projects.map(p => {
      const link = (() => { try { const l = JSON.parse(p.links || '[]') as { url?: string; status?: string }[]; return l.find(x => x.url && x.status !== 'broken')?.url ?? null; } catch { return null; } })();
      return { title: p.title, problem: p.problem ?? p.description ?? '', solution: p.solution ?? '', tech: parseList(p.tech), repoUrl: p.repos.find(r => r.linkStatus !== 'broken' && r.linkStatus !== 'private')?.repoUrl ?? null, liveUrl: link };
    }).filter(p => p.title),
    badges: badges.map(b => b.badge.name),
    links: { github: user.githubUsername, ...links }, proofPageUrl: opts.proofPageUrl ?? (pp?.published ? proofUrl(pp.handle) : null), handleLinks: links,
  };
}

export async function getKit(ctx: Ctx) {
  if (!hasPerm(ctx, 'learn:self')) throw forbidden();
  const pp = await prisma.publicProfile.findUnique({ where: { userId: ctx.userId } });
  const ev = await loadEvidence(ctx.userId);
  const headline = linkedinHeadline(ev);
  const score = visibilityScore(ev, { published: !!pp?.published, headline: pp?.headline || '' });
  const block = await publishBlock(ctx.userId);
  const taken = new Set((await prisma.publicProfile.findMany({ select: { handle: true } })).map(h => h.handle));
  const [year, month] = [new Date().getFullYear(), new Date().getMonth() + 1];
  return {
    evidence: { name: ev.name, track: ev.track, levels: ev.levels, projects: ev.projects, badges: ev.badges, skills: linkedinSkills(ev).all },
    saved: pp ? { handle: pp.handle, published: pp.published, searchable: pp.searchable, headline: pp.headline, linkedinUrl: pp.linkedinUrl ?? '', devUrl: pp.devUrl ?? '', kaggleUrl: pp.kaggleUrl ?? '', blogUrl: pp.blogUrl ?? '', url: pp.published ? proofUrl(pp.handle) : null } : null,
    suggestedHandle: pp?.handle ?? makeHandle(ev.name, taken),
    githubUsername: ev.links.github,
    canPublish: block ? { ok: false as const, reason: block } : ev.levels.length || ev.projects.length ? { ok: true as const } : { ok: false as const, reason: 'Complete a level or add a showcase project first, so the page has real evidence.' },
    score,
    linkedin: { headline, about: linkedinAbout(ev), skills: linkedinSkills(ev), projectBullets: ev.projects.map(p => ({ title: p.title, bullets: projectBullets(p) })), certificates: [...ev.levels.map(l => ({ label: `Level ${l.idx}: ${l.title}`, url: addCertificationUrl({ name: `AI Accelerator Hub: Level ${l.idx} ${l.title}`, year: Number(l.approvedAt.slice(0, 4)) || year, month: Number(l.approvedAt.slice(5, 7)) || month, credentialUrl: ev.proofPageUrl }) }))], featured: [ev.proofPageUrl, ...ev.projects.map(p => p.repoUrl)].filter((x): x is string => !!x) },
    github: githubProfileReadme(ev),
    plan: platformPlan(ev.track),
    posts: ev.projects.slice(0, 3).map(p => ({ title: p.title, linkedin: postTemplate(p, 'linkedin'), dev: postTemplate(p, 'dev') })),
    certificatesNote: 'LinkedIn\'s "Add to profile" link opens a pre-filled form. It is community-documented; if it does not pre-fill, add the certificate by hand.',
  };
}

export const proofPageSchema = z.object({
  published: z.boolean().optional(), searchable: z.boolean().optional(), understandPublic: z.boolean().optional(),
  handle: z.string().trim().toLowerCase().max(30).optional(), headline: z.string().trim().max(220).optional(),
  linkedinUrl: z.string().trim().max(300).optional(), devUrl: z.string().trim().max(300).optional(), kaggleUrl: z.string().trim().max(300).optional(), blogUrl: z.string().trim().max(300).optional(),
});

export async function saveProofPage(ctx: Ctx, input: z.infer<typeof proofPageSchema>) {
  if (!hasPerm(ctx, 'learn:self')) throw forbidden();
  const errors: Record<string, string> = {};
  const link = (k: LinkKind, field: string, v: string | undefined) => { if (v === undefined) return undefined; const r = validateLink(k, v); if (!r.ok) { errors[field] = r.error; return undefined; } return r.url || null; };
  const linkedinUrl = link('linkedin', 'linkedinUrl', input.linkedinUrl), devUrl = link('dev', 'devUrl', input.devUrl), kaggleUrl = link('kaggle', 'kaggleUrl', input.kaggleUrl), blogUrl = link('blog', 'blogUrl', input.blogUrl);
  if (Object.keys(errors).length) throw badRequest('Check the highlighted links.', errors);

  const existing = await prisma.publicProfile.findUnique({ where: { userId: ctx.userId } });
  let handle = existing?.handle;
  if (input.handle && input.handle !== handle) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(input.handle) || input.handle.length < 3) throw badRequest('Use 3 to 30 lowercase letters, digits or hyphens.', { handle: 'Use 3 to 30 lowercase letters, digits or hyphens.' });
    if (makeHandle(input.handle, new Set()) !== input.handle) throw badRequest('That address is reserved. Choose another.', { handle: 'That address is reserved.' });
    if (await prisma.publicProfile.findUnique({ where: { handle: input.handle } })) throw conflict('That address is taken. Choose another.');
    handle = input.handle;
  }
  if (!handle) { const me = await prisma.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { name: true } }); handle = makeHandle(me.name ?? ctx.name, new Set((await prisma.publicProfile.findMany({ select: { handle: true } })).map(h => h.handle))); }

  const wantsPublic = input.published === true;
  if (wantsPublic) {
    const block = await publishBlock(ctx.userId); if (block) throw forbidden(block);
    if (!input.understandPublic && !existing?.published) throw badRequest('Tick the box to confirm you understand this page is public.', { understandPublic: 'Tick the box to publish.' });
    const ev = await loadEvidence(ctx.userId); if (!ev.levels.length && !ev.projects.length) throw badRequest('Complete a level or add a showcase project first, so the page has real evidence.');
  }
  const data = { handle, ...(input.headline !== undefined ? { headline: input.headline } : {}), ...(input.searchable !== undefined ? { searchable: input.searchable } : {}), ...(linkedinUrl !== undefined ? { linkedinUrl } : {}), ...(devUrl !== undefined ? { devUrl } : {}), ...(kaggleUrl !== undefined ? { kaggleUrl } : {}), ...(blogUrl !== undefined ? { blogUrl } : {}),
    ...(input.published !== undefined ? { published: input.published, ...(input.published && !existing?.published ? { publishedAt: new Date() } : {}) } : {}) };
  const row = await prisma.$transaction(async tx => {
    const r = await tx.publicProfile.upsert({ where: { userId: ctx.userId }, create: { userId: ctx.userId, ...data }, update: data }).catch((e: unknown) => { if ((e as { code?: string })?.code === 'P2002') throw conflict('That address is taken. Choose another.'); throw e; });
    if (input.published !== undefined && input.published !== !!existing?.published) await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: input.published ? 'proof_page.published' : 'proof_page.unpublished', resourceType: 'PublicProfile', resourceId: r.id, after: { handle: r.handle, searchable: r.searchable } });
    return r;
  });
  return { handle: row.handle, published: row.published, url: row.published ? proofUrl(row.handle) : null };
}

/** The public page's data, or null for an unknown, unpublished, under-18 or deleted handle (all look the same). */
export async function getPublicPage(handleRaw: string) {
  const handle = handleRaw.toLowerCase();
  if (!/^[a-z0-9-]{3,30}$/.test(handle)) return null;
  const pp = await prisma.publicProfile.findUnique({ where: { handle }, include: { user: { select: { id: true } } } });
  if (!pp || !pp.published) return null;
  if (await publishBlock(pp.userId)) return null; // someone who became ineligible disappears immediately
  const ev = await loadEvidence(pp.userId, { publicOnly: true, proofPageUrl: proofUrl(pp.handle) });
  if (!ev.levels.length && !ev.projects.length) return null;
  const talent = await prisma.talentProfile.findFirst({ where: { userId: pp.userId, headline: { not: '' } }, select: { headline: true } });
  return {
    handle: pp.handle, searchable: pp.searchable, name: ev.name,
    headline: pp.headline || talent?.headline || linkedinHeadline(ev),
    skills: linkedinSkills(ev).all.slice(0, 20),
    levels: ev.levels.map(l => ({ idx: l.idx, title: l.title, review: l.review, score: l.score, approvedAt: l.approvedAt })),
    projects: ev.projects, badges: ev.badges,
    links: { github: ev.links.github ? `https://github.com/${ev.links.github}` : null, linkedin: pp.linkedinUrl, dev: pp.devUrl, kaggle: pp.kaggleUrl, blog: pp.blogUrl },
  };
}

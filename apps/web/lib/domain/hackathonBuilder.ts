/**
 * Hackathon Builder (docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md §2a, §5a, §6, §10 AC-7).
 * Staff save a template's four parts and its challenges, a named reviewer signs off, then publish.
 * Rules live in lib/hackathon/templateCore.ts. Answer keys are stored server-side and never returned to learners.
 */
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, forbidden, notFound } from '@/lib/server/errors';
import { audit } from '@/lib/server/audit';
import {
  CHALLENGE_KINDS, teamSizeProblem, publishProblems,
  type ChallengeDraft, type ChallengeKind, type TemplateParts,
} from '@/lib/hackathon/templateCore';

const staff = (ctx: Ctx) => hasPerm(ctx, 'cohort:manage');

const worksheetSchema = z.object({
  subQuestions: z.array(z.string().max(300)).max(20),
  assumptions: z.array(z.object({ text: z.string().max(300), kind: z.enum(['fact', 'assumption']), riskiest: z.boolean().optional() })).max(30),
  experiments: z.array(z.object({ tried: z.string().max(500), result: z.string().max(500) })).max(20),
});

/** Parts 1, 2 and 4 of the template shape (part 3, the challenges, is stored in its own table). */
const partsSchema = z.object({
  problem: z.object({ statement: z.string().max(5000), judgingCriteria: z.array(z.string().max(300)).max(20) }),
  approach: z.object({ worksheet: worksheetSchema }),
  showcase: z.object({
    demoMinutes: z.number().int().min(0).max(30),
    deliverables: z.array(z.string().max(200)).max(20),
    scoringTable: z.array(z.string().max(300)).max(30),
  }),
});

const challengeSchema = z.object({
  day: z.number().int().min(1).max(60),
  position: z.number().int().min(1).max(50),
  kind: z.enum(CHALLENGE_KINDS),
  title: z.string().min(1).max(200),
  bodyMd: z.string().max(20000).default(''),
  points: z.number().int().min(0).max(1000),
  releaseAt: z.string().refine(s => !Number.isNaN(Date.parse(s)), 'Release time must be a date and time.'),
  answerKey: z.unknown(),
});

export const builderSchema = z.object({
  templateCode: z.string().min(1).max(100),
  templateVersion: z.string().min(1).max(50),
  teamSize: z.object({ min: z.number().int(), max: z.number().int() }).default({ min: 1, max: 1 }),
  parts: partsSchema,
  challenges: z.array(challengeSchema).max(200),
});
export type BuilderInput = z.infer<typeof builderSchema>;

async function hackathonFor(ctx: Ctx, id: string) {
  const h = await prisma.hackathon.findFirst({
    where: { id, tenantId: ctx.tenantId },
    include: { build: true, challenges: { orderBy: [{ day: 'asc' }, { position: 'asc' }] } },
  });
  if (!h) throw notFound('Hackathon not found.');
  return h;
}

type ChallengeRow = Awaited<ReturnType<typeof hackathonFor>>['challenges'][number];

/** Staff view of a challenge, answer key included. Never used for learner responses. */
function toDraft(c: ChallengeRow): ChallengeDraft {
  return {
    id: c.id, day: c.day, position: c.position, kind: c.kind as ChallengeKind, title: c.title, bodyMd: c.bodyMd,
    points: c.points, releaseAt: c.releaseAt, answerKey: JSON.parse(c.answerKeyJson),
  };
}

function partsOf(json: string): BuilderInput['parts'] {
  return partsSchema.parse(JSON.parse(json));
}

function toTemplateParts(parts: BuilderInput['parts'], challenges: ChallengeDraft[]): TemplateParts {
  return { ...parts, build: { challenges } };
}

/** Staff editor: the build, its challenges (with answer keys) and the publish problems that still block it. */
export async function builderEditor(ctx: Ctx, hackathonId: string) {
  if (!staff(ctx)) throw forbidden();
  const h = await hackathonFor(ctx, hackathonId);
  const challenges = h.challenges.map(toDraft);
  const b = h.build;
  const parts = b ? partsOf(b.partsJson) : null;
  return {
    hackathon: { id: h.id, slug: h.slug, title: h.title, status: h.status },
    build: b ? {
      templateCode: b.templateCode, templateVersion: b.templateVersion,
      teamSize: { min: b.teamSizeMin, max: b.teamSizeMax }, parts,
      reviewedBy: b.reviewedBy, reviewedAt: b.reviewedAt, publishedAt: b.publishedAt,
    } : null,
    challenges,
    problems: b && parts ? publishProblems(toTemplateParts(parts, challenges), { reviewedBy: b.reviewedBy, reviewedAt: b.reviewedAt }) : ['No build saved yet.'],
  };
}

/**
 * Save the draft. Released challenges (release time passed) cannot change their kind, points or answer key,
 * and cannot be removed once the build is published (AC-7). Text fixes are allowed.
 */
export async function saveBuilder(ctx: Ctx, hackathonId: string, input: unknown, now = new Date()) {
  if (!staff(ctx)) throw forbidden();
  const h = await hackathonFor(ctx, hackathonId);
  const parsed = builderSchema.safeParse(input);
  if (!parsed.success) throw badRequest('The build is not valid.', Object.fromEntries(parsed.error.issues.map((i, n) => [`issue${n + 1}`, `${i.path.join('.') || 'build'}: ${i.message}`])));
  const data = parsed.data;

  const sizeProblems = [teamSizeProblem(data.teamSize.min), teamSizeProblem(data.teamSize.max)].filter((m): m is string => !!m);
  if (data.teamSize.min > data.teamSize.max) sizeProblems.push('The smallest team cannot be bigger than the largest.');
  if (sizeProblems.length) throw badRequest('The team size is not allowed.', Object.fromEntries(sizeProblems.map((p, i) => [`problem${i + 1}`, p])));

  const keys = new Set<string>();
  for (const c of data.challenges) {
    const k = `${c.day}.${c.position}`;
    if (keys.has(k)) throw badRequest(`Challenge ${k} appears twice. Each day and position must be unique.`);
    keys.add(k);
  }

  const published = !!h.build?.publishedAt;
  if (published) {
    for (const old of h.challenges.filter(c => c.releaseAt.getTime() <= now.getTime())) {
      const next = data.challenges.find(c => c.day === old.day && c.position === old.position);
      const changed = !next || next.kind !== old.kind || next.points !== old.points || JSON.stringify(next.answerKey ?? null) !== old.answerKeyJson;
      if (changed) throw badRequest(`Challenge ${old.day}.${old.position} has already been released. Its kind, points, answer key and existence are locked; only text can change.`);
    }
  }

  const partsJson = JSON.stringify(data.parts);
  const built = await prisma.$transaction(async tx => {
    const contentChanged = !h.build || h.build.partsJson !== partsJson || h.build.templateCode !== data.templateCode || h.build.templateVersion !== data.templateVersion;
    const b = await tx.hackathonBuild.upsert({
      where: { hackathonId },
      update: {
        templateCode: data.templateCode, templateVersion: data.templateVersion,
        teamSizeMin: data.teamSize.min, teamSizeMax: data.teamSize.max, partsJson,
        // A review applies to the content it read. Any content change clears it until a reviewer signs off again (unpublished builds only).
        ...(!published && contentChanged ? { reviewedBy: null, reviewedAt: null } : {}),
      },
      create: {
        tenantId: ctx.tenantId, hackathonId, templateCode: data.templateCode, templateVersion: data.templateVersion,
        teamSizeMin: data.teamSize.min, teamSizeMax: data.teamSize.max, partsJson,
      },
    });
    const keep: string[] = [];
    for (const c of data.challenges) {
      const row = {
        kind: c.kind, title: c.title, bodyMd: c.bodyMd, points: c.points, releaseAt: new Date(c.releaseAt),
        answerKeyJson: JSON.stringify(c.answerKey ?? null),
      };
      const saved = await tx.hackathonChallenge.upsert({
        where: { hackathonId_day_position: { hackathonId, day: c.day, position: c.position } },
        update: row,
        create: { tenantId: ctx.tenantId, hackathonId, day: c.day, position: c.position, ...row },
      });
      keep.push(saved.id);
    }
    await tx.hackathonChallenge.deleteMany({ where: { hackathonId, id: { notIn: keep } } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: h.build ? 'hackathon.build_updated' : 'hackathon.build_created', resourceType: 'HackathonBuild', resourceId: b.id });
    return b;
  });
  return { id: built.id, publishedAt: built.publishedAt, reviewedBy: built.reviewedBy };
}

/** Record the named SLN mentor who reviewed the challenges (decision 7). Publish is blocked until this is set. */
export async function reviewBuilder(ctx: Ctx, hackathonId: string, reviewerName: string, now = new Date()) {
  if (!staff(ctx)) throw forbidden();
  const h = await hackathonFor(ctx, hackathonId);
  if (!h.build) throw badRequest('Save the build before a reviewer signs it off.');
  const name = reviewerName.trim();
  if (!name || name.length > 120) throw badRequest('Enter the reviewer\'s name (up to 120 characters).');
  await prisma.$transaction(async tx => {
    await tx.hackathonBuild.update({ where: { id: h.build!.id }, data: { reviewedBy: name, reviewedAt: now } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'hackathon.build_reviewed', resourceType: 'HackathonBuild', resourceId: h.build!.id });
  });
  return { reviewedBy: name, reviewedAt: now };
}

/** Publish: every publish problem must be clear (decision 7 and §2a). Already-published builds return as they are. */
export async function publishBuilder(ctx: Ctx, hackathonId: string, now = new Date()) {
  if (!staff(ctx)) throw forbidden();
  const h = await hackathonFor(ctx, hackathonId);
  if (!h.build) throw badRequest('Save the build before publishing it.');
  const parts = partsOf(h.build.partsJson);
  const problems = publishProblems(toTemplateParts(parts, h.challenges.map(toDraft)), { reviewedBy: h.build.reviewedBy, reviewedAt: h.build.reviewedAt });
  if (problems.length) throw badRequest('The build cannot be published yet.', Object.fromEntries(problems.map((p, i) => [`problem${i + 1}`, p])));
  if (h.build.publishedAt) return { publishedAt: h.build.publishedAt };
  await prisma.$transaction(async tx => {
    await tx.hackathonBuild.update({ where: { id: h.build!.id }, data: { publishedAt: now } });
    await audit(tx, { tenantId: ctx.tenantId, actorUserId: ctx.userId, action: 'hackathon.build_published', resourceType: 'HackathonBuild', resourceId: h.build!.id });
  });
  return { publishedAt: now };
}

/** Server side of Profile Doctor and Profile to Web Page (docs/PROFILE_TOOLS_SPEC.md). Nothing is stored or logged. */
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Ctx } from '@/lib/server/context';
import { hasPerm } from '@/lib/server/context';
import { badRequest, forbidden } from '@/lib/server/errors';
import { analyzeProfile, checkProfileText, compareProfiles, parseProfileText, renderResumeSite, toJsonResume, THEMES, type Evidence, type TargetRole } from '@/lib/tools/profileCore';
import { loadEvidence } from './proofPage';

/** Learners only, 18 and over (Career opportunities follow the same rule). */
export async function assertAdultLearner(ctx: Ctx) {
  if (!hasPerm(ctx, 'learn:self')) throw forbidden();
  if (await prisma.userSetting.findFirst({ where: { userId: ctx.userId, ageBand: { not: 'adult' } }, select: { id: true } })) throw forbidden('These tools are for learners aged 18 and over.');
}

export const doctorSchema = z.object({
  resume: z.string().max(70_000).optional(), linkedin: z.string().max(70_000).optional(),
  targetRole: z.enum(['data', 'agents', 'genai', 'ml']).optional(), extraKeywords: z.array(z.string().trim().max(40)).max(20).optional(),
});
export const siteSchema = z.object({ text: z.string().max(70_000), theme: z.enum(THEMES) });

async function evidenceFor(userId: string): Promise<Evidence> {
  const ev = await loadEvidence(userId);
  return { levels: ev.levels.map(l => `Level ${l.idx}: ${l.title}`), projects: ev.projects.map(p => p.title), tools: [...new Set([...ev.skills, ...ev.projects.flatMap(p => p.tech)])] };
}

export async function runDoctor(ctx: Ctx, input: z.infer<typeof doctorSchema>) {
  await assertAdultLearner(ctx);
  const resume = input.resume?.trim() ?? '', linkedin = input.linkedin?.trim() ?? '';
  if (!resume && !linkedin) throw badRequest('Paste your resume, your LinkedIn profile text, or both.');
  for (const [k, v] of [['resume', resume], ['linkedin', linkedin]] as const) if (v) { const e = checkProfileText(v); if (e) throw badRequest(e, { [k]: e }); }
  const evidence = await evidenceFor(ctx.userId);
  const opts = { targetRole: input.targetRole as TargetRole | undefined, extraKeywords: input.extraKeywords, evidence };
  const r = resume ? parseProfileText(resume) : null, l = linkedin ? parseProfileText(linkedin) : null;
  return {
    resume: r ? analyzeProfile(r, opts) : null,
    linkedin: l ? analyzeProfile(l, { ...opts, evidence: r ? undefined : evidence }) : null, // evidence gaps are shown once, against the resume when there is one
    compare: r && l ? compareProfiles(r, l) : null,
  };
}

export async function buildSite(ctx: Ctx, input: z.infer<typeof siteSchema>) {
  await assertAdultLearner(ctx);
  const e = checkProfileText(input.text); if (e) throw badRequest(e, { text: e });
  const jsonResume = toJsonResume(parseProfileText(input.text));
  return { jsonResume, html: renderResumeSite(jsonResume, input.theme) };
}

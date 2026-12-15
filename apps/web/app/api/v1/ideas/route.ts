import { NextRequest } from 'next/server';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { requireModuleOn } from '@/lib/domain/customize';
import { createIdea, createIdeaSchema, listIdeas, listIdeasSchema } from '@/lib/domain/ideas';
/** Idea Lab list and create (docs/specs/LEARNER_IDEAS_AND_ISSUES_SPEC.md 6b). Sign in first (401), then the module switch (404), then the body. */
export const GET = route(async (req: NextRequest) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.ideas');
  return listIdeas(ctx, listIdeasSchema.parse(Object.fromEntries(req.nextUrl.searchParams)));
});
export const POST = route(async (req: NextRequest) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.ideas');
  return createIdea(ctx, await body(req, createIdeaSchema));
}, { limit: { name: 'idea-create', max: 10, windowMs: 3600_000 } });

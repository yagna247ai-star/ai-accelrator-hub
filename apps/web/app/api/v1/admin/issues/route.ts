import { NextRequest } from 'next/server';
import { route } from '@/lib/server/http';
import { requireCtx, hasPerm } from '@/lib/server/context';
import { forbidden } from '@/lib/server/errors';
import { requireModuleOn } from '@/lib/domain/customize';
import { adminListIssues, adminListIssuesSchema } from '@/lib/domain/issues';
export const GET = route(async (req: NextRequest) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.issues');
  if (!hasPerm(ctx, 'institute:manage')) throw forbidden();
  return adminListIssues(ctx, adminListIssuesSchema.parse(Object.fromEntries(req.nextUrl.searchParams)));
});

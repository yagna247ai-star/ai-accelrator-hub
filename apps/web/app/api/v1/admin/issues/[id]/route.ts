import { route, body } from '@/lib/server/http';
import { requireCtx, hasPerm } from '@/lib/server/context';
import { forbidden } from '@/lib/server/errors';
import { requireModuleOn } from '@/lib/domain/customize';
import { adminGetIssue, adminUpdateIssue, updateIssueSchema } from '@/lib/domain/issues';
const gate = async () => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.issues');
  if (!hasPerm(ctx, 'institute:manage')) throw forbidden();
  return ctx;
};
export const GET = route(async (_req, p) => adminGetIssue(await gate(), p.id));
export const PATCH = route(async (req, p) => { const ctx = await gate(); return adminUpdateIssue(ctx, p.id, await body(req, updateIssueSchema)); }, { limit: { name: 'admin-issue', max: 120, windowMs: 60_000 } });

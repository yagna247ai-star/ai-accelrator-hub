import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { requireModuleOn } from '@/lib/domain/customize';
import { createIssue, createIssueSchema, myIssues } from '@/lib/domain/issues';
/** Report a Problem: a person's own reports, and a new report. Never anyone else's. */
export const GET = route(async () => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.issues');
  return myIssues(ctx);
});
export const POST = route(async req => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.issues');
  return createIssue(ctx, await body(req, createIssueSchema));
}, { limit: { name: 'issue-create', max: 10, windowMs: 3600_000 } });

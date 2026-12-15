import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { requireModuleOn } from '@/lib/domain/customize';
import { myIssue } from '@/lib/domain/issues';
/** The reporter only: anyone else gets 404, so a report's existence is not revealed. */
export const GET = route(async (_req, p) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.issues');
  return myIssue(ctx, p.id);
});

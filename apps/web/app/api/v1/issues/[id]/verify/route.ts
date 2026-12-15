import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { requireModuleOn } from '@/lib/domain/customize';
import { verifyFix, verifyFixSchema } from '@/lib/domain/issues';
export const POST = route(async (req, p) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.issues');
  return verifyFix(ctx, p.id, await body(req, verifyFixSchema));
}, { limit: { name: 'issue-verify', max: 30, windowMs: 60_000 } });

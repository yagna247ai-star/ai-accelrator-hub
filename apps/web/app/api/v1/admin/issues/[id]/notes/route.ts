import { route, body } from '@/lib/server/http';
import { requireCtx, hasPerm } from '@/lib/server/context';
import { forbidden } from '@/lib/server/errors';
import { requireModuleOn } from '@/lib/domain/customize';
import { addIssueNote, issueNoteSchema } from '@/lib/domain/issues';
export const POST = route(async (req, p) => {
  const ctx = await requireCtx(); await requireModuleOn(ctx, 'feedback.issues');
  if (!hasPerm(ctx, 'institute:manage')) throw forbidden();
  return addIssueNote(ctx, p.id, await body(req, issueNoteSchema));
}, { limit: { name: 'admin-issue', max: 120, windowMs: 60_000 } });

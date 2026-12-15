// docs/RESOURCES_MODULE_SPEC.md: the one PDF of a level (card, activities, plan, check). An old ?activity=N link gets the same PDF. Owner only, never cached.
import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { levelPdf } from '@/lib/domain/resources';

export const maxDuration = 60;
export const GET = route(async (_req, p) => {
  const { bytes, filename } = await levelPdf(await requireCtx(), p.levelId);
  return new Response(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${filename}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}, { limit: { name: 'resources-pdf', max: 40, windowMs: 60_000 } });

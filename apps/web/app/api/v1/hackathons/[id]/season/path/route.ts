import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { pathEditor, savePath } from '@/lib/domain/seasonPath';

/** docs/HACKATHON_SEASON_TEMPLATE_SPEC.md AC-8, AC-10, AC-13: staff read the path editor, save a path, apply a template or import a template file. */
const input = z.union([z.object({ template: z.string().min(1).max(60) }), z.object({ import: z.string().min(1).max(500_000) }), z.object({ path: z.unknown() })]);
export const GET = route(async (_r, p) => pathEditor(await requirePerm('cohort:manage'), p.id));
export const PUT = route(async (req, p) => savePath(await requirePerm('cohort:manage'), p.id, await body(req, input)), { limit: { name: 'season-path', max: 30, windowMs: 60_000 } });

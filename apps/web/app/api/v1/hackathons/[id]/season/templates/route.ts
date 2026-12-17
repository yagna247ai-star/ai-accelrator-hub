import { route, body } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { z } from 'zod';
import { saveAsTemplate } from '@/lib/domain/seasonPath';

// Same rules as templateMetaSchema in seasonPathCore, written here so the API docs can read the body.
const input = z.object({ name: z.string().trim().min(1, 'This cannot be empty.').max(80), description: z.string().trim().max(400).default('') });

/** docs/HACKATHON_SEASON_TEMPLATE_SPEC.md AC-17: save this season's path and weekly tasks as the institution's own template. */
export const POST = route(async (req, p) => saveAsTemplate(await requirePerm('cohort:manage'), p.id, await body(req, input)), { limit: { name: 'season-template-save', max: 20, windowMs: 60_000 } });

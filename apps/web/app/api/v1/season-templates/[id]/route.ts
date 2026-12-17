import { route, body } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { z } from 'zod';
import { updateTemplate, deleteTemplate } from '@/lib/domain/seasonPath';

// Same rules as templateMetaSchema in seasonPathCore, written here so the API docs can read the body.
const input = z.object({ name: z.string().trim().min(1, 'This cannot be empty.').max(80), description: z.string().trim().max(400).default('') });

/** docs/HACKATHON_SEASON_TEMPLATE_SPEC.md AC-18: rename or delete one of this institution's season templates. */
export const PATCH = route(async (req, p) => updateTemplate(await requirePerm('cohort:manage'), p.id, await body(req, input)), { limit: { name: 'season-template-edit', max: 30, windowMs: 60_000 } });
export const DELETE = route(async (_r, p) => deleteTemplate(await requirePerm('cohort:manage'), p.id), { limit: { name: 'season-template-edit', max: 30, windowMs: 60_000 } });

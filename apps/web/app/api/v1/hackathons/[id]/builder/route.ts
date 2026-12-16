import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { builderEditor, saveBuilder } from '@/lib/domain/hackathonBuilder';

/** docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md §5a: staff read and save the Hackathon Builder build (draft until published). */
export const GET = route(async (_r, p) => builderEditor(await requirePerm('cohort:manage'), p.id));
export const PUT = route(async (req, p) => saveBuilder(await requirePerm('cohort:manage'), p.id, await body(req, z.unknown())), { limit: { name: 'builder', max: 30, windowMs: 60_000 } });

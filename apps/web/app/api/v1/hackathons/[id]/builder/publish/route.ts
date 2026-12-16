import { route } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { publishBuilder } from '@/lib/domain/hackathonBuilder';

/** Publish the build once every publish problem is clear (reviewer sign-off, complete parts, answer keys). */
export const POST = route(async (_r, p) => publishBuilder(await requirePerm('cohort:manage'), p.id), { limit: { name: 'builder', max: 30, windowMs: 60_000 } });

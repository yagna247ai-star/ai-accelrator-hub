// docs/SKILL_ELEVATION_SPEC.md §4: my Skill Elevation Kit (GET) and my Proof Page settings (PUT).
import { NextRequest } from 'next/server';
import { route, body } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { getKit, proofPageSchema, saveProofPage } from '@/lib/domain/proofPage';
export const GET = route(async () => getKit(await requireCtx()));
export const PUT = route(async (req: NextRequest) => saveProofPage(await requireCtx(), await body(req, proofPageSchema)), { limit: { name: 'proof-page-save', max: 30, windowMs: 3_600_000 } });

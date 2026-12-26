// docs/HACKATHON_GUEST_SPEC.md rules 8, 12, 15: organisers manage the join link and invite guests by email.
import { z } from 'zod';
import { route, body } from '@/lib/server/http';
import { requirePerm } from '@/lib/server/context';
import { guestsView, setGuestLink, inviteGuest } from '@/lib/domain/hackathonGuest';
const input = z.discriminatedUnion('action', [
  z.object({ action: z.enum(['link_on', 'link_new', 'link_off']) }),
  z.object({ action: z.literal('invite'), email: z.string().trim().max(254), name: z.string().trim().max(100).optional() }),
]);
export const GET = route(async (_r, p) => guestsView(await requirePerm('cohort:manage'), p.id));
export const POST = route(async (req, p) => {
  const ctx = await requirePerm('cohort:manage');
  const b = await body(req, input);
  return b.action === 'invite' ? inviteGuest(ctx, p.id, b) : setGuestLink(ctx, p.id, b.action);
}, { limit: { name: 'hackathon-guests', max: 30, windowMs: 60_000 } });

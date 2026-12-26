import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requirePerm } from '@/lib/server/context';
import { notFound } from '@/lib/server/errors';
import { guarded } from '@/lib/server/page';
import { guestsView } from '@/lib/domain/hackathonGuest';
import { HackathonGuests } from '@/components/admin/HackathonGuests';

export const metadata = { title: 'Hackathon guests' };
export const dynamic = 'force-dynamic';

/** docs/HACKATHON_GUEST_SPEC.md §5: people from outside the institution who join only this hackathon. */
async function Guests({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requirePerm('cohort:manage');
  const { id } = await params;
  const h = await prisma.hackathon.findFirst({ where: { id, tenantId: ctx.tenantId }, select: { id: true, title: true } });
  if (!h) throw notFound('Hackathon not found.');
  const v = await guestsView(ctx, h.id);
  return (<>
    <section className="ph ph-plain"><p className="small"><Link className="link" href="/admin/hackathons">← Hackathon builder</Link></p><h1 id="pageTitle">Guests · {h.title}</h1><p className="desc">Let people from outside {ctx.tenantName} take part in this hackathon. They see this hackathon only.</p></section>
    <div style={{ marginTop: 18, maxWidth: 860 }}>
      <HackathonGuests hackathonId={h.id} initial={{ ...v, pending: v.pending.map(p => ({ ...p, createdAt: p.createdAt.toISOString() })) }} />
    </div>
  </>);
}
export default guarded(Guests);

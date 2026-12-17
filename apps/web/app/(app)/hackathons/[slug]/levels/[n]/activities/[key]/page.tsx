import { notFound } from 'next/navigation';
import { requireCtx } from '@/lib/server/context';
import { guarded } from '@/lib/server/page';
import { activityView, hackathonIdBySlug } from '@/lib/domain/seasonPath';
import { ActivityCards } from '@/components/hackathon/path/ActivityCards';
import { ActivitySteps } from '@/components/hackathon/path/ActivitySteps';

export const metadata = { title: 'Season activity' };
export const dynamic = 'force-dynamic';

/** docs/HACKATHON_SEASON_TEMPLATE_SPEC.md §5.2: one activity of a season Level, read card by card. */
async function ActivityPage({ params }: { params: Promise<{ slug: string; n: string; key: string }> }) {
  const ctx = await requireCtx();
  const { slug, n, key } = await params;
  const id = await hackathonIdBySlug(ctx, slug);
  if (!id) notFound();
  let v;
  try { v = await activityView(ctx, id, Number(n), key); } catch { notFound(); }
  return v.activity.kind === 'steps' && v.steps ? <ActivitySteps v={v} /> : <ActivityCards v={v} />;
}
export default guarded(ActivityPage);

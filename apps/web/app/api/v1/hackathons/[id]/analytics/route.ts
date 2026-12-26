// docs/HACKATHON_ANALYTICS_SPEC.md: one hackathon's analytics for staff; ?format=csv downloads the people table.
import { NextRequest, NextResponse } from 'next/server';
import { route } from '@/lib/server/http';
import { requireCtx } from '@/lib/server/context';
import { hackathonAnalytics } from '@/lib/domain/hackathonAnalytics';
import { peopleCsv } from '@/lib/domain/hackathonAnalyticsCore';

export const GET = route(async (req: NextRequest, p) => {
  const r = await hackathonAnalytics(await requireCtx(), p.id);
  if (req.nextUrl.searchParams.get('format') !== 'csv') return r;
  const csv = peopleCsv(r.data?.people ?? []);
  return new NextResponse(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="hackathon-${r.hackathon.slug}-people.csv"`, 'cache-control': 'no-store' } });
}, { limit: { name: 'hackathon-analytics', max: 60, windowMs: 60_000 } });

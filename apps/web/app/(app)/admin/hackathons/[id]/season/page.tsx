import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

/** The season builder moved to the Seasons module (/admin/seasons/[id]). Old links keep working. */
export default async function SeasonRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/admin/seasons/${id}`);
}

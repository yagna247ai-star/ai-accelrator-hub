// docs/HACKATHON_GUEST_SPEC.md rule 9: the public join page of a hackathon. Shows only the hackathon title and the institution.
import { auth } from '@/lib/auth';
import { describeJoinCode } from '@/lib/domain/hackathonGuest';
import { HackathonJoin } from '@/components/auth/HackathonJoin';

export const metadata = { title: 'Join a hackathon' };
export const dynamic = 'force-dynamic';

export default async function JoinHackathonPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [d, session] = await Promise.all([describeJoinCode(code), auth()]);
  return <HackathonJoin code={code} title={d?.title ?? null} institution={d?.institution ?? null} signedInAs={session?.user ? (session.user.email ?? 'you') : null} />;
}

import { auth } from '@/lib/auth';
import { describeInvitation } from '@/lib/domain/invitations';
import { InviteAccept } from '@/components/auth/InviteAccept';

export const metadata = { title: 'Invitation' };
export const dynamic = 'force-dynamic';

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [inv, session] = await Promise.all([describeInvitation(token), auth()]);
  if (!inv) return <InviteAccept missing token={token} institution="" code={null} role="" email="" problem={null} signedInAs={null} />;
  return <InviteAccept token={token} institution={inv.institution} code={inv.code} role={inv.role} email={inv.email} problem={inv.problem} hackathon={inv.hackathon} signedInAs={session?.user ? (session.user.email ?? 'you') : null} />;
}

import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { LoginStage } from './LoginStage';

/** Register, forgot/reset password, invite and change password share the login page's map stage (decision 2026-12-11). */
export function AuthCard({ title, subtitle, children, wide }: { title: string; subtitle: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <LoginStage intro={null} wide={wide}>
      <p className="muted xs" style={{ margin: '0 0 6px' }}><Tr>Learn AI. Build Solutions. Become Future-Ready.</Tr></p>
      <h2 className="login-card-title"><Tv v={title} /></h2>
      <p className="text-2 small" style={{ margin: '4px 0 18px' }}><Tv v={subtitle} /></p>
      {children}
    </LoginStage>
  );
}

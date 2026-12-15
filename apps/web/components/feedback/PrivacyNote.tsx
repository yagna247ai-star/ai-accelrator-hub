import { Tr } from '@/components/i18n/Tr';

/** One plain sentence under every form: what is kept and who can see it (spec section 7). */
export function PrivacyNote({ kind }: { kind: 'idea' | 'issue' }) {
  return (
    <p className="muted small" style={{ margin: 0 }}>
      {kind === 'idea'
        ? <Tr>Your name is shown unless your profile is private. Please do not put phone numbers, emails or passwords in your idea.</Tr>
        : <Tr>Only you and the institution team can see this report. We keep the page you were on and your browser type. Please do not put passwords, phone numbers or emails in it.</Tr>}
    </p>
  );
}

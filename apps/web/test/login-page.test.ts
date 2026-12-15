// Login redesign (docs/specs/FRONT_LOGIN_REDESIGN_SPEC.md, login page only). Pure: reads the page, layout and styles.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const WEB = join(__dirname, '..');
const page = readFileSync(join(WEB, 'app/(auth)/login/page.tsx'), 'utf8');
const stage = readFileSync(join(WEB, 'components/auth/LoginStage.tsx'), 'utf8');
const authCard = readFileSync(join(WEB, 'components/auth/AuthCard.tsx'), 'utf8');
const css = readFileSync(join(WEB, 'app/styles/core.css'), 'utf8');
const loginCss = css.slice(css.indexOf('login-redesign:start'), css.indexOf('login-redesign:end'));

describe('login page redesign', () => {
  it('uses the stage; register, forgot/reset password, invite and change password share it through AuthCard', () => {
    expect(page).toContain("from '@/components/auth/LoginStage'");
    expect(page).not.toContain('<AuthCard');
    expect(authCard).toContain('<LoginStage intro={null} wide={wide}>');
    expect(authCard).toContain('<Tr>Learn AI. Build Solutions. Become Future-Ready.</Tr>'); // tagline kept (user, 2026-12-11)
    expect(authCard).toContain('<h2 className="login-card-title"><Tv v={title} /></h2>'); // the stage headline is the page's one h1
    expect(loginCss).toMatch(/\.login-stage-wide\{grid-template-columns:minmax\(0,1fr\)/);
  });

  it('AC-5: keeps the existing credentials flow and every state', () => {
    expect(page).toContain("signIn('credentials'");
    expect(page).toContain('/csrf/i.test(r.error)) r = await go()'); // one CSRF retry
    expect(page).toContain('safeNext(sp.get(\'next\'))');
    for (const s of ['Account created. Sign in with the password you just chose.', 'Password changed. Sign in with your new password.',
      'Your sign-in page had expired.', 'temporarily locked', 'Could not reach the server.', "'Signing in…'", "'Forgot password?'", "'Create an account'"]) expect(page, s).toContain(s);
    expect(page).toContain('aria-pressed={showPw}');
    expect(page).toContain('aria-busy={busy}');
  });

  it('AC-5, AC-9: the names automated checks and screen readers use are unchanged, and errors are tied to the fields', () => {
    expect(page).toContain('htmlFor="email">{t(\'Email\')}');
    expect(page).toContain('htmlFor="password">{t(\'Password\')}');
    expect(page).toContain("t(busy ? 'Signing in…' : 'Sign in')");
    expect(page).toContain('id="login-error"');
    expect(page).toMatch(/aria-describedby=\{error \? 'login-error' : undefined\}[\s\S]*aria-describedby=\{error \? 'login-error' : undefined\}/);
    expect(page).toContain('aria-invalid={!!error}');
  });

  it('AC-6: no Google, magic-link or other provider control appears', () => {
    for (const s of [/google/i, /magic/i, /signIn\('(?!credentials)/, /email link/i]) { expect(page).not.toMatch(s); expect(stage).not.toMatch(s); }
  });

  it('AC-12, AC-13: one h1 with the Hub headline, the form card, the Learn → Build → Improve → Show your proof path, the language switcher', () => {
    expect(stage.match(/<h1\b/g)).toHaveLength(1);
    expect(stage).toContain("t('Pick up where your proof begins.')");
    expect(stage).toContain('<LanguageSwitcher />');
    for (const s of ["'Learn'", "'Build'", "'Improve'", "'Show your proof'"]) expect(stage).toContain(s);
    expect(page).toMatch(/<h2[^>]*>\{t\(registered \? 'Your account is ready\. Sign in to start Level 1\.' : 'Welcome back\.'\)\}/);
    expect(stage).not.toMatch(/violet|#8b5cf6|#7c3aed/i);
  });

  it('AC-7: colours come from the existing theme variables (no new theme system); the gold button keeps dark text', () => {
    expect(loginCss.length).toBeGreaterThan(200);
    expect(loginCss).toContain('var(--surface)');
    expect(loginCss).toContain('var(--text)');
    expect(loginCss).not.toMatch(/\[data-theme/); // follows the existing light/dark variables only
    expect(css).toContain('.btn-gold{background:var(--gold-fill);color:var(--gold-on)');
    expect(stage).not.toMatch(/aih_theme|localStorage/);
  });

  it('AC-8: narrow screens stack in one column with 44px+ touch targets and no fixed widths', () => {
    expect(loginCss).toMatch(/@media\s*\(max-width:\s*460px\)/);
    expect(loginCss).toMatch(/\.login-form \.btn\{[^}]*min-height:48px/);
    expect(loginCss).toMatch(/\.login-show\{[^}]*min-height:44px/);
    expect(loginCss).not.toMatch(/(?<![\w-])width:\s*\d{3,}px/); // max-width limits and media queries are fine
  });

  it('AC-10: motion lives only inside prefers-reduced-motion: no-preference, so reduced-motion visitors get a still map', () => {
    const at = loginCss.indexOf('@media (prefers-reduced-motion:no-preference){');
    expect(at).toBeGreaterThan(0);
    const before = loginCss.slice(0, at), block = loginCss.slice(at);
    expect(before).not.toMatch(/animation|@keyframes|transition/);
    expect(block).toMatch(/\.login-arc\{animation:/);
    expect(loginCss).not.toMatch(/transition/);
  });

  it('decision 2026-12-11: the dotted map with streaks into the Hub is decoration only (hidden from screen readers, not clickable)', () => {
    const world = readFileSync(join(WEB, 'components/auth/LoginWorld.tsx'), 'utf8');
    expect(stage).toContain('<LoginWorld />');
    expect(world).toContain('aria-hidden="true"');
    expect(world).toContain('focusable="false"');
    expect(loginCss).toMatch(/\.login-world\{[^}]*pointer-events:none/);
    // decision 2026-12-11 (later): big map in the left column, sign-in card on the right on wide screens
    const desk = loginCss.slice(loginCss.indexOf('@media (min-width:980px){'));
    expect(desk).toMatch(/\.login-stage\{min-height:calc\(100vh - 72px\);border-radius:0;[^}]*grid-template-columns:minmax\(0,1fr\) 440px/); // full screen, card on the right
    expect(desk).toMatch(/\.login-main\{width:100%;max-width:none;margin:0;padding:0/);
    expect(stage.indexOf('<LoginWorld />')).toBeLessThan(stage.indexOf('className="login-card"'));
    // content on top of the map: the map is the left column's background layer
    expect(stage.indexOf('className="login-copy"')).toBeLessThan(stage.indexOf('<LoginWorld />'));
    expect(loginCss).toMatch(/\.login-world\{position:absolute;z-index:-1/);
  });
});

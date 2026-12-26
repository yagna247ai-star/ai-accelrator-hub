/**
 * Hackathon guests, pure rules (docs/HACKATHON_GUEST_SPEC.md). No database.
 * A guest is an outsider who joined an institution only for one or more hackathons: they see those hackathons, Ranks, Help and
 * their own account, and nothing else.
 */
import { randomBytes } from 'node:crypto';

export const GUEST_ROLE = 'hackathon_guest' as const;

/** A Super Admin is never limited, even with a guest membership somewhere. */
export const isGuest = (ctx: { role: string; superAdmin: boolean }) => !ctx.superAdmin && ctx.role === GUEST_ROLE;

/** Rule 3. Each entry allows the path itself and everything below it; `exact` entries allow only the path. */
const PREFIX = ['/hackathons', '/ranks', '/help', '/api/v1/hackathons', '/api/v1/notifications', '/api/v1/profile', '/api/v1/help', '/api/v1/files'];
const EXACT = ['/settings', '/settings/profile', '/settings/password', '/api/v1/me', '/api/v1/me/password', '/api/v1/me/avatar', '/api/v1/me/tenant', '/api/v1/me/tenants'];

export function guestPathAllowed(ctx: { role: string; superAdmin: boolean }, rawPath: string): boolean {
  if (!isGuest(ctx)) return true;
  let p = (rawPath || '').split(/[?#]/)[0];
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  if (!p.startsWith('/')) return false;
  return EXACT.includes(p) || PREFIX.some(x => p === x || p.startsWith(`${x}/`));
}

/** Rule 4: the whole menu of a guest. */
export const guestNav = () => [
  { href: '/hackathons', label: 'Hackathons', icon: 'users', group: 'Hackathon' },
  { href: '/ranks', label: 'Ranks', icon: 'ranks', group: 'Hackathon' },
  { href: '/help', label: 'Help', icon: 'book', group: 'Support' },
  { href: '/settings', label: 'Settings', icon: 'settings', group: 'Account' },
];

/** Rule 5: a guest's list holds only their hackathons. */
export function filterForGuest<T extends { id: string }>(rows: T[], ctx: { role: string; superAdmin: boolean }, guestOf: string[]): T[] {
  if (!isGuest(ctx)) return rows;
  const mine = new Set(guestOf);
  return rows.filter(r => mine.has(r.id));
}

/** Rule 10: what joining does, from the person's current membership in the hackathon's institution. */
export function joinPlan(m: { role: string; status: string } | null): 'create' | 'add' | 'member' | 'suspended' {
  if (!m) return 'create';
  if (m.status === 'suspended') return 'suspended';
  return m.role === GUEST_ROLE ? 'add' : 'member';
}

/**
 * Rules 12–13: the role an existing member ends with when they accept an invitation, or null for no change.
 * A guest is raised to the invited role; a full member is never lowered to guest; an admin invitation still raises a learner.
 */
export function inviteRoleChange(current: string, invited: string): string | null {
  if (current === invited) return null;
  if (invited === GUEST_ROLE) return null;
  if (current === GUEST_ROLE) return invited;
  return invited === 'tenant_admin' ? 'tenant_admin' : null;
}

/** Rule 8: join codes are 24 URL-safe characters (18 random bytes). */
export const newJoinCode = () => randomBytes(18).toString('base64url');
export const isJoinCode = (c: string) => /^[A-Za-z0-9_-]{24}$/.test(c);

/**
 * Rule 5: a Prisma `where` fragment for hackathon lookups. A guest only ever matches hackathons they joined; everyone else is unchanged.
 * Spread it into every hackathon query made for a viewer, so another hackathon reads as "not found".
 */
export const guestScope = (ctx: { role: string; superAdmin: boolean; userId: string }) =>
  isGuest(ctx) ? { guests: { some: { userId: ctx.userId } } } : {};

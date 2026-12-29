/**
 * Customize: which modules and sub-modules an institution offers (docs/CUSTOMIZE_MODULES_SPEC.md). Pure rules, no database.
 * The saved list holds what is OFF, so a missing list means everything is on.
 */
/** A sub-module belongs to one path (`path`) or several (`paths`: for example a learner page and its admin page). */
export type Sub = { key: string; label: string; path?: string; paths?: string[] };
export type Mod = { key: string; label: string; info: string; required?: boolean; path?: string; exact?: boolean; subs?: Sub[] };

export const MODULES: Mod[] = [
  { key: 'dashboard', label: 'Mission Control', info: 'The first screen after sign-in.', required: true },
  { key: 'learn', label: 'Learning', info: 'The learner journey, hackathons and achievements.', subs: [
    { key: 'learn.journey', label: 'Journey', path: '/levels' }, { key: 'learn.path', label: 'My Path', path: '/onboarding' },
    { key: 'learn.agent-lab', label: 'Agent Lab', path: '/agent-lab' }, { key: 'learn.hackathons', label: 'Hackathons', path: '/hackathons' },
    { key: 'learn.achievements', label: 'Achievements', path: '/achievements' }] },
  { key: 'community', label: 'Community', info: 'Ranks, the feed, the showcase and the library.', subs: [
    { key: 'community.ranks', label: 'Ranks', path: '/ranks' }, { key: 'community.feed', label: 'Feed', path: '/feed' },
    { key: 'community.showcase', label: 'Showcase', path: '/showcase' }, { key: 'community.library', label: 'Open-source Library', path: '/library' }] },
  { key: 'coach', label: 'AI Coaches', info: 'The AI coaching chat.', path: '/coach' },
  { key: 'help', label: 'Help', info: 'The Simple Guide (sidebar link and /help page).', path: '/help' },
  { key: 'grow', label: 'Grow', info: 'Career and Resources.', subs: [
    { key: 'grow.career', label: 'Career', path: '/career' }, { key: 'grow.resources', label: 'Resources', path: '/resources' }] },
  { key: 'tools', label: 'Tools to Elevate Skills', info: 'Profile tools for learners aged 18 and over.', path: '/tools', subs: [
    { key: 'tools.elevate', label: 'Elevate my profile', path: '/career/elevate' }, { key: 'tools.profile-doctor', label: 'Profile Doctor', path: '/tools/profile-doctor' },
    { key: 'tools.profile-site', label: 'Profile to Web Page', path: '/tools/profile-site' }] },
  { key: 'review', label: 'Review', info: 'The review queue, Agent Lab proofs and help requests.', subs: [
    { key: 'review.queue', label: 'Review Queue', path: '/review' }, { key: 'review.agent-lab', label: 'Agent Lab Proofs', path: '/review/agent-lab' },
    { key: 'review.proofs', label: 'Screenshot Proofs', path: '/review/proofs' },
    { key: 'review.help', label: 'Help Requests', path: '/review/help' }] },
  { key: 'content', label: 'Content', info: 'Day materials, content review and the Journey Builder.', subs: [
    { key: 'content.materials', label: 'Day materials', path: '/admin/materials' }, { key: 'content.review', label: 'Content review', path: '/admin/content' },
    { key: 'content.journeys', label: 'Journey Builder', path: '/admin/journeys' }] },
  { key: 'community-admin', label: 'Community admin', info: 'Showcase and moderation screens and the Hackathon Builder.', subs: [
    { key: 'community-admin.showcase', label: 'Showcase', path: '/admin/showcase' }, { key: 'community-admin.moderation', label: 'Moderation', path: '/admin/moderation' },
    { key: 'community-admin.hackathons', label: 'Hackathon Builder', path: '/admin/hackathons' },
    { key: 'community-admin.seasons', label: 'Seasons', path: '/admin/seasons' }] },
  { key: 'feedback', label: 'Ideas and problem reports', info: 'Idea Lab, Report a Problem and their admin screens.', subs: [
    { key: 'feedback.ideas', label: 'Idea Lab', paths: ['/ideas', '/admin/ideas'] }, { key: 'feedback.issues', label: 'Report a Problem', paths: ['/issues', '/admin/issues'] }] },
  { key: 'talent', label: 'Talent', info: 'Opportunities and talent profiles.', path: '/settings/talent' },
  { key: 'analytics', label: 'Analytics', info: 'The admin analytics overview.', path: '/admin', exact: true },
  { key: 'people', label: 'People', info: 'Needed to manage everyone.', required: true },
  { key: 'setup', label: 'Setup', info: 'Needed to get an institution ready.', required: true },
  { key: 'cohorts', label: 'Cohorts', info: 'Needed to run batches.', required: true },
  { key: 'audit', label: 'Audit log', info: 'Needed to see who changed what.', required: true },
  { key: 'settings', label: 'Settings', info: 'Includes this page.', required: true },
];

export const REQUIRED_KEYS = MODULES.filter(m => m.required).map(m => m.key);
const ALL_KEYS = new Set(MODULES.flatMap(m => [m.key, ...(m.subs ?? []).map(s => s.key)]));
const parentOf = (key: string) => (key.includes('.') ? key.slice(0, key.indexOf('.')) : null);
const subsOf = (key: string) => MODULES.find(m => m.key === key)?.subs?.map(s => s.key) ?? [];

/** Only known, non-required keys, no duplicates, sorted. Anything else is dropped rather than refused. */
export function cleanHidden(keys: unknown): string[] {
  if (!Array.isArray(keys)) return [];
  const req = new Set(REQUIRED_KEYS);
  return [...new Set(keys.filter((k): k is string => typeof k === 'string' && ALL_KEYS.has(k) && !req.has(k)))].sort();
}

export function hiddenFromSettings(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try { return cleanHidden((JSON.parse(raw) as { hiddenModules?: unknown })?.hiddenModules); } catch { return []; }
}

/** Off when listed, or when its module is listed. */
export function isOff(hidden: readonly string[], key: string): boolean {
  if (hidden.includes(key)) return true;
  const p = parentOf(key);
  return !!p && hidden.includes(p);
}

/** Turn a module or sub-module on or off. A module off takes its sub-modules with it; one sub-module on brings its module back. */
export function toggleKey(hidden: readonly string[], key: string, on: boolean): string[] {
  if (!ALL_KEYS.has(key) || REQUIRED_KEYS.includes(key)) return cleanHidden(hidden);
  const set = new Set(hidden);
  const subs = subsOf(key); const p = parentOf(key);
  if (on) { set.delete(key); subs.forEach(s => set.delete(s)); if (p) set.delete(p); }
  else { set.add(key); subs.forEach(s => set.add(s)); }
  return cleanHidden([...set]);
}

const ENTRIES = MODULES.flatMap(m => [
  ...(m.path ? [{ key: m.key, path: m.path, exact: !!m.exact }] : []),
  ...(m.subs ?? []).flatMap(s => [...(s.path ? [s.path] : []), ...(s.paths ?? [])].map(path => ({ key: s.key, path, exact: false }))),
]);
const covers = (e: { path: string; exact: boolean }, path: string) => path === e.path || (!e.exact && path.startsWith(e.path + '/'));

/** The entry a path belongs to: the longest matching path, whole segments only. Settings and required screens have none. */
export function pathKey(path: string): string | null {
  const clean = path.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  let best: { key: string; path: string } | null = null;
  for (const e of ENTRIES) if (covers(e, clean) && (!best || e.path.length > best.path.length)) best = e;
  return best?.key ?? null;
}

export const pathHidden = (hidden: readonly string[], path: string): boolean => { const k = pathKey(path); return !!k && isOff(hidden, k); };
export const visibleNav = <T extends { href: string }>(items: T[], hidden: readonly string[]): T[] => (hidden.length ? items.filter(i => !pathHidden(hidden, i.href)) : items);

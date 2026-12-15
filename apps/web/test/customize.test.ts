import { describe, it, expect } from 'vitest';
import { MODULES, cleanHidden, toggleKey, isOff, pathHidden, pathKey, visibleNav, hiddenFromSettings, REQUIRED_KEYS } from '@/lib/domain/customizeCore';

describe('Customize: modules on or off for an institution', () => {
  it('AC-1: with nothing saved everything is on', () => {
    for (const m of MODULES) { expect(isOff([], m.key)).toBe(false); for (const s of m.subs ?? []) expect(isOff([], s.key)).toBe(false); }
    expect(hiddenFromSettings(null)).toEqual([]); expect(hiddenFromSettings('not json')).toEqual([]); expect(hiddenFromSettings(JSON.stringify({ hiddenModules: 'x' }))).toEqual([]);
  });
  it('AC-2: a module off turns its sub-modules off; one sub-module on turns the module back on', () => {
    const off = toggleKey([], 'community', false);
    expect(isOff(off, 'community')).toBe(true);
    for (const s of MODULES.find(m => m.key === 'community')!.subs!) expect(isOff(off, s.key)).toBe(true);
    const back = toggleKey(off, 'community.ranks', true);
    expect(isOff(back, 'community')).toBe(false); expect(isOff(back, 'community.ranks')).toBe(false); expect(isOff(back, 'community.feed')).toBe(true);
    expect(toggleKey(back, 'community.feed', true)).toEqual(['community.library', 'community.showcase']);
    expect(isOff(toggleKey([], 'tools.profile-doctor', false), 'tools')).toBe(false); // one tool off leaves the page on
  });
  it('AC-3: a required module can never be off', () => {
    for (const k of ['dashboard', 'people', 'setup', 'cohorts', 'audit', 'settings']) expect(REQUIRED_KEYS).toContain(k);
    expect(cleanHidden(['dashboard', 'people', 'tools'])).toEqual(['tools']);
    expect(toggleKey([], 'dashboard', false)).toEqual([]);
  });
  it('AC-4: unknown keys and duplicates are dropped and the list is sorted', () => {
    expect(cleanHidden(['tools', 'nope', 'community.feed', 'tools', 42, null])).toEqual(['community.feed', 'tools']);
    expect(cleanHidden('x')).toEqual([]); expect(cleanHidden(undefined)).toEqual([]);
  });
  it('AC-5: a path belongs to the longest matching entry', () => {
    expect(pathKey('/career/elevate')).toBe('tools.elevate');
    expect(pathKey('/career')).toBe('grow.career');
    expect(pathKey('/tools')).toBe('tools');
    expect(pathKey('/tools/profile-doctor/anything')).toBe('tools.profile-doctor');
    expect(pathKey('/toolsx')).toBeNull(); // whole segments only
    expect(pathKey('/settings/people')).toBeNull(); expect(pathKey('/settings/customize')).toBeNull();
  });
  it('AC-6: a hidden module removes its menu entries and its pages redirect; other paths are untouched', () => {
    const hidden = ['tools.profile-doctor', 'community'];
    expect(pathHidden(hidden, '/tools/profile-doctor')).toBe(true);
    expect(pathHidden(hidden, '/tools/profile-site')).toBe(false);
    expect(pathHidden(hidden, '/tools')).toBe(false);
    expect(pathHidden(hidden, '/ranks')).toBe(true); expect(pathHidden(hidden, '/showcase/abc')).toBe(true); expect(pathHidden(hidden, '/levels')).toBe(false);
    expect(pathHidden(['tools'], '/tools/profile-site')).toBe(true); expect(pathHidden(['tools'], '/career/elevate')).toBe(true); expect(pathHidden(['tools'], '/career')).toBe(false);
    expect(pathHidden(hidden, '/settings/people')).toBe(false); expect(pathHidden(hidden, '/dashboard')).toBe(false);
    const nav = [{ href: '/ranks' }, { href: '/levels' }, { href: '/tools' }, { href: '/settings' }];
    expect(visibleNav(nav, hidden).map(n => n.href)).toEqual(['/levels', '/tools', '/settings']);
    expect(visibleNav(nav, ['tools']).map(n => n.href)).toEqual(['/ranks', '/levels', '/settings']);
  });
  it('the learner and staff menu entries each have a key, so each can be turned off', () => {
    for (const href of ['/levels', '/onboarding', '/agent-lab', '/hackathons', '/achievements', '/ranks', '/feed', '/showcase', '/library', '/coach', '/help', '/career', '/resources', '/tools', '/review', '/review/agent-lab', '/review/help', '/admin/materials', '/admin/content', '/admin/journeys', '/admin/showcase', '/admin/moderation', '/admin/hackathons', '/settings/talent', '/admin', '/ideas', '/admin/ideas', '/issues', '/admin/issues']) expect(pathKey(href), href).not.toBeNull();
  });
  it('AC-13: the feedback module covers the learner and the admin pages of each sub-module', () => {
    expect(pathKey('/ideas')).toBe('feedback.ideas'); expect(pathKey('/ideas/new')).toBe('feedback.ideas'); expect(pathKey('/ideas/abc')).toBe('feedback.ideas');
    expect(pathKey('/admin/ideas')).toBe('feedback.ideas');
    expect(pathKey('/issues')).toBe('feedback.issues'); expect(pathKey('/issues/abc')).toBe('feedback.issues'); expect(pathKey('/admin/issues/abc')).toBe('feedback.issues');
    expect(pathKey('/ideasx')).toBeNull(); expect(pathKey('/admin')).toBe('analytics'); // the longest whole-segment match still wins
    const off = ['feedback.ideas'];
    for (const p of ['/ideas', '/ideas/new', '/ideas/x', '/admin/ideas']) expect(pathHidden(off, p), p).toBe(true);
    for (const p of ['/issues', '/issues/x', '/admin/issues', '/admin/issues/x']) expect(pathHidden(off, p), p).toBe(false);
    expect(isOff(toggleKey([], 'feedback', false), 'feedback.issues')).toBe(true); // the module off takes both sub-modules
    expect(toggleKey(toggleKey([], 'feedback', false), 'feedback.issues', true)).toEqual(['feedback.ideas']);
    expect(visibleNav([{ href: '/ideas' }, { href: '/issues' }, { href: '/admin/ideas' }], off).map(n => n.href)).toEqual(['/issues']);
    expect(REQUIRED_KEYS).not.toContain('feedback'); // switchable, on by default
    expect(isOff([], 'feedback.ideas')).toBe(false);
  });
});

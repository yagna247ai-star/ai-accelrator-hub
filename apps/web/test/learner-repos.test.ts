/** Learner repos on the showcase (lib/github/learnerRepos.ts): owner and collaborator roles, hiding, and who sees what. */
import { describe, it, expect } from 'vitest';
import { learnerRepoList, forViewer, validRepoFullName, type RepoInput } from '@/lib/github/learnerRepos';

const repo = (over: Partial<RepoInput> & { full_name: string }): RepoInput => ({
  name: over.full_name.split('/')[1], html_url: `https://github.com/${over.full_name}`, private: false, description: null,
  updated_at: '2026-12-10T00:00:00Z', owner: { login: over.full_name.split('/')[0] }, fork: false, ...over,
});

const repos: RepoInput[] = [
  repo({ full_name: 'asha/churn-dashboard', updated_at: '2026-12-12T00:00:00Z' }),
  repo({ full_name: 'team/shared-api', owner: { login: 'team' }, private: true, updated_at: '2026-12-14T00:00:00Z' }),
  repo({ full_name: 'asha/forked-thing', fork: true }),
  repo({ full_name: 'asha/old-notes', updated_at: '2026-11-01T00:00:00Z' }),
];

describe('learner repo list', () => {
  it('lists owned and collaborator repos, leaving out forks, newest first', () => {
    const list = learnerRepoList(repos, 'Asha', new Set());
    expect(list.map(r => r.fullName)).toEqual(['team/shared-api', 'asha/churn-dashboard', 'asha/old-notes']);
  });
  it('marks the role from the owner login (case-insensitive)', () => {
    const list = learnerRepoList(repos, 'asha', new Set());
    expect(list.find(r => r.fullName === 'team/shared-api')?.role).toBe('collaborator');
    expect(list.find(r => r.fullName === 'asha/churn-dashboard')?.role).toBe('owner');
  });
  it('keeps private repos, flagged private', () => {
    const shared = learnerRepoList(repos, 'asha', new Set()).find(r => r.fullName === 'team/shared-api');
    expect(shared?.private).toBe(true);
  });
  it('marks hidden repos', () => {
    const list = learnerRepoList(repos, 'asha', new Set(['asha/old-notes']));
    expect(list.find(r => r.fullName === 'asha/old-notes')?.hidden).toBe(true);
    expect(list.find(r => r.fullName === 'asha/churn-dashboard')?.hidden).toBe(false);
  });
});

describe('who sees a hidden repo', () => {
  const list = learnerRepoList(repos, 'asha', new Set(['asha/old-notes']));
  it('other viewers do not see hidden repos', () => {
    expect(forViewer(list, false).map(r => r.fullName)).not.toContain('asha/old-notes');
    expect(forViewer(list, false)).toHaveLength(2);
  });
  it('the learner sees every repo, hidden ones included', () => {
    expect(forViewer(list, true)).toHaveLength(3);
  });
});

describe('repo full names', () => {
  it('accepts owner/name and refuses anything else', () => {
    expect(validRepoFullName('asha/churn-dashboard')).toBe(true);
    expect(validRepoFullName('asha')).toBe(false);
    expect(validRepoFullName('../etc/passwd')).toBe(false);
    expect(validRepoFullName('a/b/c')).toBe(false);
  });
});

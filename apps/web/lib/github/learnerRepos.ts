/**
 * A learner's repos on their showcase page (pure rules, no database or network).
 * Every repo the learner owns or collaborates on is listed. The learner can hide a repo; a hidden repo is
 * still shown to the learner (marked Hidden) but not to anyone else.
 */
export type RepoInput = {
  full_name: string;
  name: string;
  html_url: string;
  private: boolean;
  description: string | null;
  updated_at: string;
  owner: { login: string };
  fork: boolean;
};

export type LearnerRepo = {
  fullName: string;
  name: string;
  url: string;
  private: boolean;
  description: string | null;
  updatedAt: string;
  role: 'owner' | 'collaborator';
  hidden: boolean;
};

const FULL_NAME = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

export function validRepoFullName(s: string): boolean {
  return FULL_NAME.test(s);
}

/** Owner when the repo's owner is the learner's GitHub login, otherwise collaborator. Forks are left out. */
export function learnerRepoList(repos: RepoInput[], login: string, hidden: ReadonlySet<string>): LearnerRepo[] {
  const who = login.toLowerCase();
  return repos
    .filter(r => !r.fork)
    .map(r => ({
      fullName: r.full_name,
      name: r.name,
      url: r.html_url,
      private: r.private,
      description: r.description,
      updatedAt: r.updated_at,
      role: (r.owner.login.toLowerCase() === who ? 'owner' : 'collaborator') as 'owner' | 'collaborator',
      hidden: hidden.has(r.full_name),
    }))
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
}

/** Other viewers never see a hidden repo. The learner sees all of their repos. */
export function forViewer(list: LearnerRepo[], viewerIsLearner: boolean): LearnerRepo[] {
  return viewerIsLearner ? list : list.filter(r => !r.hidden);
}

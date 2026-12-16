/**
 * Tools to Elevate Your Skills (docs/ELEVATE_TOOLS_PLAN.md §2). One entry per tool; a new tool appears on /tools
 * by adding a line here. `status: 'soon'` shows as a disabled card.
 */
export type ToolDef = { id: string; title: string; promise: string; href: string; status: 'ready' | 'soon' };
export const TOOLS: ToolDef[] = [
  { id: 'elevate', title: 'Elevate my profile', promise: 'Your LinkedIn text, GitHub README and a public Proof Page, written from your reviewed work.', href: '/career/elevate', status: 'ready' },
  { id: 'profile-doctor', title: 'Profile Doctor', promise: 'Check your resume and LinkedIn profile: a score, a fix list, mismatches, and what you have done here but not yet written down.', href: '/tools/profile-doctor', status: 'ready' },
  { id: 'profile-site', title: 'Profile to Web Page', promise: 'Turn your resume or LinkedIn text into a highlighted one-page website you can download and host free.', href: '/tools/profile-site', status: 'ready' },
  { id: 'resume-skills', title: 'Skills from your resume', promise: 'Paste your resume and see which skills and journey levels it already shows. The text is not stored.', href: '/capability', status: 'ready' },
  { id: 'job-fit', title: 'Job Fit', promise: 'Paste a job description and see which skills you already show, which you lack, and which levels close the gap.', href: '/tools', status: 'soon' },
  { id: 'bullet-booster', title: 'Bullet Booster', promise: 'Answer three questions and get a strong resume bullet with a number to fill in.', href: '/tools', status: 'soon' },
  { id: 'post-studio', title: 'Post Studio', promise: 'Turn a finished project into a LinkedIn post and a four-week learning-in-public plan.', href: '/tools', status: 'soon' },
];

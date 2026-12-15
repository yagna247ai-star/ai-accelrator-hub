/** "Why is this course not offered?" (docs/REGISTRATION_REDESIGN_SPEC.md AC-14). Pure: turns what was found into plain reasons. */
import { MANDATORY_SLUGS } from './courseCatalogCore';

export type CourseProbe = { slug: string; title: string; tenantName: string; tenantSlug: string; tenantStatus: string; published: boolean; levelIdxs: number[] };

export function explainCourse(p: CourseProbe): { eligible: boolean; problems: string[]; matchedBy: 'slug' | 'title' } {
  const problems: string[] = [];
  if (p.tenantStatus !== 'active') problems.push(`The institution ${p.tenantName} is ${p.tenantStatus}, not active, so its courses are not offered.`);
  if (!p.published) problems.push('The course is not published.');
  if (!p.levelIdxs.length) problems.push('The course has no levels at all.');
  else if (!p.levelIdxs.includes(1)) problems.push(`There is no Level 1. The levels are numbered ${p.levelIdxs.slice(0, 8).join(', ')}${p.levelIdxs.length > 8 ? ', …' : ''}, and a course can only start at Level 1.`);
  return { eligible: problems.length === 0, problems, matchedBy: MANDATORY_SLUGS.includes(p.slug) ? 'slug' : 'title' };
}

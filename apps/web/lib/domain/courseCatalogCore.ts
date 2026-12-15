/**
 * Course choice rules for the sign-up page and the course chooser (docs/REGISTRATION_REDESIGN_SPEC.md). Pure.
 * The server decides what is open; these only arrange it and say what is still missing.
 */
export const DOMAIN_FAMILY = 'data-analytics-domain'; // domain courses are grouped under one "by industry" choice

export type CourseConfig = { family: string; domain: string; name: string; problem: string; track?: string };
export type CourseOption = {
  slug: string; title: string; description: string | null; levels: number; isDefault: boolean;
  config?: CourseConfig | null; outline?: { idx: number; title: string }[];
};
export type DomainGroup = { key: string; family: string; name: string; problem: string; tracked: boolean; main: CourseOption; list: CourseOption[] };
export type Family = { family: string; label: string; domains: DomainGroup[] };
export type Catalog = { general: CourseOption[]; domains: DomainGroup[]; families: Family[] };

export const familyLabel = (family: string) => family === DOMAIN_FAMILY ? 'Data Analytics by industry domain'
  : `${family.split('-').filter(w => w !== 'domain').map(w => w === 'genai' ? 'GenAI' : w[0]?.toUpperCase() + w.slice(1)).join(' ')} by domain`;

/** Plain courses stay in the order the server gave (default first). Courses of a family (for example by industry domain) become one entry per domain. */
export function buildCatalog(courses: CourseOption[]): Catalog {
  const general = courses.filter(c => !c.config?.family);
  const by = new Map<string, CourseOption[]>();
  for (const c of courses.filter(x => x.config?.family)) { const k = c.config!.domain; by.set(k, [...(by.get(k) ?? []), c]); }
  const domains: DomainGroup[] = [...by.entries()].map(([key, list]) => {
    // The Hard track (or the only course) names the domain.
    const main = list.find(c => !c.config!.track || c.config!.track === 'hard') ?? list[0];
    return { key, family: main.config!.family, name: main.config!.name, problem: main.config!.problem, tracked: list.some(c => c.config!.track), main, list };
  }).sort((x, y) => x.name.localeCompare(y.name));
  const families = [...new Set(domains.map(d => d.family))].map(family => ({ family, label: familyLabel(family), domains: domains.filter(d => d.family === family) }));
  return { general, domains, families };
}

export type Category = 'data' | 'genai';
export const CATEGORY_LABEL: Record<Category, string> = { data: 'Data Analytics', genai: 'GenAI' };
/** Data Analytics courses (the industry-domain family, or named for data and analytics); everything else is GenAI. */
export const categoryOf = (c: CourseOption): Category => c.config?.family === DOMAIN_FAMILY || /\b(data|analytics?|sql|power-?bi)\b/i.test(`${c.slug} ${c.title}`) ? 'data' : 'genai';
/** The categories present, Data Analytics first. A filter row is worth showing only when there are two. */
export const categoriesIn = (courses: CourseOption[]): Category[] => (['data', 'genai'] as Category[]).filter(k => courses.some(c => categoryOf(c) === k));
export const filterByCategory = (courses: CourseOption[], cat: Category | 'all') => cat === 'all' ? courses : courses.filter(c => categoryOf(c) === cat);

/** Keep the learner's pick if it is still listed; otherwise the recommended general course, then any general course, then the first. */
export function initialSlug(courses: CourseOption[], current: string): string {
  if (courses.some(c => c.slug === current)) return current;
  return (orderCourses(buildCatalog(courses).general)[0] ?? orderCourses(courses)[0])?.slug ?? '';
}

export type CourseState = 'loading' | 'error' | 'empty' | 'ready';
/** What the course area shows. It is never hidden, so a missing list is always explained. */
export function courseState(courses: CourseOption[] | null, failed: boolean): CourseState {
  if (failed) return 'error';
  if (courses === null) return 'loading';
  return courses.length === 0 ? 'empty' : 'ready';
}

/** What is still missing before the learner can go on; null when nothing. No open course is not an error: the account can still be made. */
export function courseError(courses: CourseOption[], slug: string, ack: boolean, domainKey: string): string | null {
  if (courses.length === 0) return null;
  const cat = buildCatalog(courses);
  const group = cat.domains.find(d => d.key === domainKey);
  if (group?.tracked && !group.list.some(c => c.slug === slug)) return 'Choose your track.';
  const chosen = courses.find(c => c.slug === slug);
  if (!chosen) return 'Choose your course.';
  if (chosen.config?.track === 'critical' && !ack) return 'Tick the box to confirm the rules for the Critical track.';
  return null;
}

/**
 * The sign-up list: the institution's own published courses plus the shared catalogue (docs/REGISTRATION_REDESIGN_SPEC.md §2b).
 * A catalogue course is left out when the institution already has a course with that slug, published or not: its own decision wins.
 * The institution's own default stays the default; the catalogue's default applies only when the institution has no course of its own.
 */
export function mergeCourses<T extends { slug: string; title: string; isDefault: boolean }>(own: T[], shared: T[], ownSlugs: Iterable<string> = []): T[] {
  const have = new Set<string>([...ownSlugs, ...own.map(c => c.slug)]);
  const extra = shared.filter(c => !have.has(c.slug)).map(c => (own.length ? { ...c, isDefault: false } : c));
  return [...own, ...extra].sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.title.localeCompare(b.title));
}

/* ───────── what a new learner sees first (docs/REGISTRATION_REDESIGN_SPEC.md §2c) ───────── */

/** The course that is best for most learners: the institution's default, and always the AI-Powered Data Analytics journey. */
export const RECOMMENDED_SLUGS = ['data-analytics-journey'];
/** Courses every institution always gets from the catalogue, even while the catalogue institution has not published them. */
export const MANDATORY_SLUGS = RECOMMENDED_SLUGS;
/** The mandatory course is named in the admin screens by its title only, so it is recognised by slug or by this title. */
export const MANDATORY_TITLE = 'AI-Powered Data Analytics';
export const isMandatory = (c: { slug: string; title: string }) => MANDATORY_SLUGS.includes(c.slug) || c.title.toLowerCase().includes(MANDATORY_TITLE.toLowerCase());
export const isRecommended = (c: CourseOption) => c.isDefault || isMandatory(c);

/** The mandatory course first, then the institution default, then the rest by title. */
export function orderCourses(courses: CourseOption[]): CourseOption[] {
  const rank = (c: CourseOption) => isMandatory(c) ? 0 : c.isDefault ? 1 : 2;
  return [...courses].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
}

/** How many courses each filter would show, so a chip never leads to an empty page. Industry courses of one domain count once. */
export function filterCounts(courses: CourseOption[]): Record<Category | 'all', number> {
  const n = (list: CourseOption[]) => { const cat = buildCatalog(list); return cat.general.length + cat.domains.length; };
  return { all: n(courses), data: n(filterByCategory(courses, 'data')), genai: n(filterByCategory(courses, 'genai')) };
}

/** Industries shown before "Show all": the first few by name, and always the chosen one. */
export function visibleDomains(domains: DomainGroup[], chosenKey: string, limit = 8, showAll = false): DomainGroup[] {
  if (showAll || domains.length <= limit) return domains;
  const head = domains.slice(0, limit);
  const picked = domains.find(d => d.key === chosenKey);
  return picked && !head.includes(picked) ? [...head.slice(0, limit - 1), picked] : head;
}

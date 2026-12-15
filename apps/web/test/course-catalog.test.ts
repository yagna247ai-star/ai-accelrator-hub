/** docs/REGISTRATION_REDESIGN_SPEC.md AC-1 to AC-4, AC-6: the course list rules on the sign-up page and the course chooser. Pure. */
import { describe, it, expect } from 'vitest';
import { buildCatalog, initialSlug, courseState, courseError, mergeCourses, categoryOf, categoriesIn, filterByCategory, familyLabel, MANDATORY_SLUGS, isMandatory, isRecommended, orderCourses, filterCounts, visibleDomains, type CourseOption } from '@/lib/domain/courseCatalogCore';
import { forbidden } from '@/lib/server/errors';
import { guarded } from '@/lib/server/page';
import { NOT_ENROLLED_MESSAGE, notEnrolled } from '@/lib/domain/enrolmentErrors';

const c = (slug: string, o: Partial<CourseOption> = {}): CourseOption => ({ slug, title: slug, description: null, levels: 15, isDefault: false, config: null, ...o });
const dom = (slug: string, domain: string, name: string, track?: string): CourseOption => c(slug, { config: { family: 'data-analytics-domain', domain, name, problem: 'p', ...(track ? { track } : {}) } });

describe('buildCatalog (AC-1)', () => {
  it('keeps plain courses in order, and groups industry courses under one entry per domain', () => {
    const cat = buildCatalog([c('b'), c('a', { isDefault: true }), dom('bank-hard', 'bank', 'Banking', 'hard'), dom('bank-easy', 'bank', 'Banking', 'easy'), dom('gov', 'gov', 'Government'), dom('air', 'air', 'Airlines')]);
    expect(cat.general.map(x => x.slug)).toEqual(['b', 'a']); // input order is kept: the server already put the default first
    expect(cat.domains.map(d => d.name)).toEqual(['Airlines', 'Banking', 'Government']);
    const bank = cat.domains.find(d => d.key === 'bank')!;
    expect(bank.tracked).toBe(true); expect(bank.main.slug).toBe('bank-hard'); expect(bank.list).toHaveLength(2);
    expect(cat.domains.find(d => d.key === 'gov')!.tracked).toBe(false);
  });
  it('an empty list is an empty catalogue', () => { expect(buildCatalog([])).toEqual({ general: [], domains: [], families: [] }); });
});

describe('initialSlug (AC-2)', () => {
  const list = [c('x'), c('y', { isDefault: true }), c('z')];
  it('keeps a pick that is still listed', () => expect(initialSlug(list, 'z')).toBe('z'));
  it('falls back to the default, then the first, then empty', () => {
    expect(initialSlug(list, 'gone')).toBe('y');
    expect(initialSlug([c('x'), c('z')], '')).toBe('x');
    expect(initialSlug([], 'x')).toBe('');
  });
});

describe('courseState (AC-3): the course area is never hidden', () => {
  it('names each situation', () => {
    expect(courseState(null, false)).toBe('loading');
    expect(courseState([], true)).toBe('error');
    expect(courseState(null, true)).toBe('error');
    expect(courseState([], false)).toBe('empty');
    expect(courseState([c('a')], false)).toBe('ready');
  });
});

describe('courseError (AC-4)', () => {
  const list = [c('plain', { isDefault: true }), dom('bank-hard', 'bank', 'Banking', 'hard'), dom('bank-critical', 'bank', 'Banking', 'critical'), dom('gov', 'gov', 'Government')];
  it('lets the account be made when no course is open', () => expect(courseError([], '', false, '')).toBeNull());
  it('asks for a course when some are open and none is chosen', () => expect(courseError(list, '', false, '')).toMatch(/choose your course/i));
  it('asks for a track in a tracked domain with none chosen', () => expect(courseError(list, '', false, 'bank')).toMatch(/track/i));
  it('asks for the rules tick on a Critical track only', () => {
    expect(courseError(list, 'bank-critical', false, 'bank')).toMatch(/critical/i);
    expect(courseError(list, 'bank-critical', true, 'bank')).toBeNull();
    expect(courseError(list, 'bank-hard', false, 'bank')).toBeNull();
  });
  it('accepts a plain course', () => expect(courseError(list, 'plain', false, '')).toBeNull());
  it('rejects a slug that is not listed', () => expect(courseError(list, 'nope', false, '')).toMatch(/choose your course/i));
});

describe('not enrolled (AC-6)', () => {
  it('has its own code, status 403 and the old message', () => {
    const e = notEnrolled();
    expect(e.status).toBe(403); expect(e.code).toBe('NOT_ENROLLED'); expect(e.message).toBe(NOT_ENROLLED_MESSAGE);
  });
  it('guarded shows the course chooser for that code only', async () => {
    const choose = await guarded(async () => { throw notEnrolled(); })({}) as { type: unknown; props: Record<string, unknown> };
    const other = await guarded(async () => { throw forbidden(NOT_ENROLLED_MESSAGE); })({}) as { props: { message?: string } };
    expect(choose.props.message).toBeUndefined();
    expect(other.props.message).toBe(NOT_ENROLLED_MESSAGE); // a plain 403 still gets the no-access card (bug-audit test)
    expect(choose.type).not.toBe((other as unknown as { type: unknown }).type);
  });
});

describe('mergeCourses (AC-9): every institution sees the shared catalogue', () => {
  const own = [c('mine', { title: 'Mine', isDefault: true })];
  const shared = [c('mine', { title: 'Shared copy of mine' }), c('data', { title: 'Data', isDefault: true }), c('ai', { title: 'AI' })];
  it('adds the catalogue courses an institution does not have, and keeps its own default first', () => {
    const m = mergeCourses(own, shared);
    expect(m.map(x => x.slug)).toEqual(['mine', 'ai', 'data']);
    expect(m.find(x => x.slug === 'mine')!.title).toBe('Mine'); // its own copy wins
    expect(m.filter(x => x.isDefault).map(x => x.slug)).toEqual(['mine']);
  });
  it('an institution with no course of its own gets the whole catalogue, with the catalogue default', () => {
    const m = mergeCourses([], shared);
    expect(m.map(x => x.slug)).toEqual(['data', 'ai', 'mine']);
    expect(m[0].isDefault).toBe(true);
  });
  it('a course the institution has hidden (unpublished copy) is not offered again', () => {
    expect(mergeCourses([], shared, ['data']).map(x => x.slug)).toEqual(['ai', 'mine']);
  });
  it('nothing in either list is nothing', () => expect(mergeCourses([], [])).toEqual([]));
});

describe('filters (AC-11): Data Analytics and GenAI, and a domain filter per family', () => {
  const list = [c('ai-accelerator', { title: 'AI Accelerator: GenAI for work', isDefault: true }), c('data-analytics-journey', { title: 'Data Analytics Journey' }), dom('bank-hard', 'bank', 'Banking', 'hard'), dom('gov', 'gov', 'Government')];
  it('sorts each course into Data Analytics or GenAI', () => {
    expect(list.map(categoryOf)).toEqual(['genai', 'data', 'data', 'data']);
    expect(filterByCategory(list, 'genai').map(x => x.slug)).toEqual(['ai-accelerator']);
    expect(filterByCategory(list, 'all')).toHaveLength(4);
  });
  it('offers the category filter only when both are present, Data Analytics first', () => {
    expect(categoriesIn(list)).toEqual(['data', 'genai']);
    expect(categoriesIn(filterByCategory(list, 'data'))).toEqual(['data']);
  });
  it('any course family gets its own domain filter, labelled', () => {
    const gen = (slug: string, domain: string) => c(slug, { config: { family: 'genai-domain', domain, name: domain, problem: 'p' } });
    const cat = buildCatalog([...list, gen('g1', 'sales'), gen('g2', 'support')]);
    expect(cat.families.map(f => f.family)).toEqual(['data-analytics-domain', 'genai-domain']);
    expect(cat.families[1].domains.map(d => d.key)).toEqual(['sales', 'support']);
    expect(familyLabel('data-analytics-domain')).toBe('Data Analytics by industry domain');
    expect(familyLabel('genai-domain')).toBe('GenAI by domain');
    expect(cat.general.map(x => x.slug)).toEqual(['ai-accelerator', 'data-analytics-journey']);
  });
});

describe('what a new learner sees first (AC-12)', () => {
  const ai = c('data-analytics-journey', { title: 'AI-Powered Data Analytics Journey' });
  const gen = c('genai-career-accelerator', { title: 'GenAI Career Accelerator' });
  const def = c('other-default', { title: 'Zeta', isDefault: true });
  it('AI-Powered Data Analytics is always recommended, and so is the default', () => {
    expect(isRecommended(ai)).toBe(true); expect(isRecommended(def)).toBe(true); expect(isRecommended(gen)).toBe(false);
  });
  it('orders recommended first (AI-Powered Data Analytics, then the default), then the rest by title', () => {
    expect(orderCourses([gen, def, c('alpha', { title: 'Alpha' }), ai]).map(x => x.slug)).toEqual(['data-analytics-journey', 'other-default', 'alpha', 'genai-career-accelerator']);
  });
  it('does not change the list it is given', () => { const l = [gen, ai]; orderCourses(l); expect(l[0]).toBe(gen); });
  it('counts what each filter would show; one entry per industry, however many tracks it has', () => {
    const list = [ai, gen, dom('bank-hard', 'bank', 'Banking', 'hard'), dom('bank-easy', 'bank', 'Banking', 'easy'), dom('gov', 'gov', 'Government')];
    expect(filterCounts(list)).toEqual({ all: 4, data: 3, genai: 1 });
  });
  it('shows the first few industries, always including the chosen one, until Show all', () => {
    const groups = buildCatalog(Array.from({ length: 12 }, (_, i) => dom('d' + i, 'k' + String(i).padStart(2, '0'), 'Name ' + String(i).padStart(2, '0')))).domains;
    expect(visibleDomains(groups, '')).toHaveLength(8);
    expect(visibleDomains(groups, 'k11').map(d => d.key)).toContain('k11');
    expect(visibleDomains(groups, 'k11')).toHaveLength(8);
    expect(visibleDomains(groups, '', 8, true)).toHaveLength(12);
    expect(visibleDomains(groups.slice(0, 5), '')).toHaveLength(5);
  });
});

describe('the course chosen when sign-up opens (AC-12)', () => {
  const ai = c('data-analytics-journey', { title: 'AI-Powered Data Analytics Journey' });
  const gen = c('genai-career-accelerator', { title: 'GenAI Career Accelerator' });
  const list = [dom('da-agriculture', 'agri', 'Agriculture'), gen, dom('da-bfsi', 'bfsi', 'Banking', 'hard'), ai];
  it('is the AI-Powered Data Analytics course, even when nothing is marked default', () => expect(initialSlug(list, '')).toBe('data-analytics-journey'));
  it('without it, a general course comes before any industry course', () => expect(initialSlug([dom('da-agriculture', 'agri', 'Agriculture'), gen], '')).toBe('genai-career-accelerator'));
  it('with only industry courses, takes the first by name', () => expect(initialSlug([dom('b', 'b', 'Banking'), dom('a', 'a', 'Agriculture')], '')).toBe('a'));
  it('keeps the learner pick when it is still listed', () => expect(initialSlug(list, 'da-bfsi')).toBe('da-bfsi'));
});

describe('mandatory course (AC-13)', () => {
  it('the AI-Powered Data Analytics journey is mandatory, and is also the recommended one', () => {
    expect(MANDATORY_SLUGS).toContain('data-analytics-journey');
    expect(isRecommended(c('data-analytics-journey'))).toBe(true);
  });
  it('an institution that does not have it still gets it from the catalogue, ahead of everything else', () => {
    const shared = [c('genai-career-accelerator', { title: 'GenAI Career Accelerator' }), c('data-analytics-journey', { title: 'AI-Powered Data Analytics Journey' })];
    expect(orderCourses(mergeCourses([], shared)).map(x => x.slug)).toEqual(['data-analytics-journey', 'genai-career-accelerator']);
  });
});

describe('the mandatory course is found by its name too (AC-13)', () => {
  const byTitle = c('some-other-slug', { title: 'AI-Powered Data Analytics Journey' });
  it('matches by slug or by the title, ignoring case, and never an industry or GenAI course', () => {
    expect(isMandatory(c('data-analytics-journey'))).toBe(true);
    expect(isMandatory(byTitle)).toBe(true);
    expect(isMandatory(c('x', { title: 'ai-powered DATA analytics journey (copy)' }))).toBe(true);
    expect(isMandatory(c('da-telecom', { title: 'Data Analytics · Telecommunications: Subscriber Churn' }))).toBe(false);
    expect(isMandatory(c('genai-career-accelerator', { title: 'GenAI Career Accelerator' }))).toBe(false);
  });
  it('a course matched by title is recommended and ordered first, whatever its slug', () => {
    expect(isRecommended(byTitle)).toBe(true);
    expect(orderCourses([c('genai', { title: 'GenAI Career Accelerator' }), byTitle]).map(x => x.slug)).toEqual(['some-other-slug', 'genai']);
    expect(initialSlug([c('genai', { title: 'GenAI Career Accelerator' }), byTitle], '')).toBe('some-other-slug');
  });
});

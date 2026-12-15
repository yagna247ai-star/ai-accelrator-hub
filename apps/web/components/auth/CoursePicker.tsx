'use client';
/**
 * Course tiles with filters on top, shared by the sign-up page and the "Choose your course" page
 * (docs/REGISTRATION_REDESIGN_SPEC.md §2c). A new learner sees, in order: the filters with counts, the recommended course,
 * then the way to go by industry. The learner picks; nothing is chosen for them except the recommended default.
 */
import { useState } from 'react';
import {
  buildCatalog, categoriesIn, CATEGORY_LABEL, DOMAIN_FAMILY, filterByCategory, filterCounts, isRecommended, orderCourses, visibleDomains,
  type Category, type CourseOption,
} from '@/lib/domain/courseCatalogCore';
import { TrackPicker } from '@/components/learn/TrackPicker';
import { useT } from '@/components/i18n/I18nProvider';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';

const SHOWN = 6; // level titles listed before "and N more"

export function CourseDetail({ course }: { course: CourseOption }) {
  const t = useT();
  const outline = course.outline ?? [];
  return (
    <section className="course-detail" aria-label={t('About this course')}>
      <div className="row gap-8 wrap" style={{ alignItems: 'baseline' }}>
        <h3 className="h4" style={{ margin: 0 }}><Tv v={course.title} /></h3>
        <span className="badge badge-info">{t('{n} levels', { n: course.levels })}</span>
      </div>
      {course.description && <p className="small text-2" style={{ margin: '6px 0 0' }}><Tv v={course.description} /></p>}
      {outline.length > 0 && (
        <ol className="course-outline">
          {outline.slice(0, SHOWN).map(l => <li key={l.idx}><span className="lvl-n">L{String(l.idx).padStart(2, '0')}</span> <Tv v={l.title} /></li>)}
          {outline.length > SHOWN && <li className="muted"><Tr>and</Tr> {outline.length - SHOWN} <Tr>more levels</Tr></li>}
        </ol>
      )}
      <p className="small" style={{ margin: '8px 0 0' }}><b><Tr>Level 1 opens as soon as you start.</Tr></b> <Tr>You earn points and a title at every level, and you can ask for help at any step.</Tr></p>
    </section>
  );
}

export function CoursePicker({ courses, slug, onPick, domainKey, onDomain, ack, onAck, error, disabled }: {
  courses: CourseOption[]; slug: string; onPick: (slug: string) => void; domainKey: string; onDomain: (key: string) => void;
  ack: boolean; onAck: (v: boolean) => void; error?: string; disabled?: boolean;
}) {
  const t = useT();
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const [showAll, setShowAll] = useState(false);
  const cats = categoriesIn(courses);
  const counts = filterCounts(courses);
  const all = buildCatalog(courses); // the choice is found among every course, so a filter never loses it
  const cat = buildCatalog(filterByCategory(courses, filter));
  const general = orderCourses(cat.general);
  const current = all.domains.find(d => d.key === domainKey) ?? all.domains.find(d => d.list.some(c => c.slug === slug));
  const domainActive = !!current && (current.list.some(c => c.slug === slug) || (current.tracked && slug === ''));
  const chosen = courses.find(c => c.slug === slug) ?? (domainActive ? current!.main : undefined);
  const chooseDomain = (key: string) => { const d = all.domains.find(x => x.key === key); if (!d) return; onDomain(key); onAck(false); onPick(d.tracked ? '' : d.main.slug); };
  const tracked = domainActive && current!.tracked;
  const recommended = general.filter(isRecommended); const others = general.filter(c => !isRecommended(c));
  const filtered = filter !== 'all' || domainActive;
  const clearAll = () => { setFilter('all'); setShowAll(false); onDomain(''); onAck(false); onPick(orderCourses(courses)[0]?.slug ?? ''); };

  const tile = (c: CourseOption, featured: boolean) => {
    const on = slug === c.slug && !domainActive;
    return (
      <label key={c.slug} className={`course-card${on ? ' on' : ''}${featured ? ' featured' : ''}`}>
        <input type="radio" name="course" value={c.slug} checked={on} disabled={disabled} onChange={() => { onDomain(''); onAck(false); onPick(c.slug); }} />
        <span className="course-body">
          <span className="course-title"><Tv v={c.title} />{featured && <span className="badge badge-gold"><Tr>Recommended</Tr></span>}</span>
          <span className="small text-2 course-desc"><Tv v={c.description || t('{n} levels', { n: c.levels })} /></span>
          <span className="xs muted course-foot">{t('{n} levels', { n: c.levels })}</span>
        </span>
      </label>
    );
  };

  return (
    <fieldset className="stack gap-8" style={{ border: 0, padding: 0, margin: 0 }} aria-describedby={error ? 'course-h' : undefined}>
      <legend className="sr-only"><Tr>Choose your course</Tr></legend>

      {cats.length > 1 && (
        <div className="stack gap-8">
          <div className="course-filter" role="group" aria-label={t('Filter courses')}>
            {(['all', ...cats] as const).map(k => (
              <button key={k} type="button" className={`chip${filter === k ? ' on' : ''}`} aria-pressed={filter === k} disabled={disabled} onClick={() => setFilter(k)}>
                {k === 'all' ? <Tr>All courses</Tr> : <Tv v={CATEGORY_LABEL[k]} />} <span className="chip-n">{counts[k]}</span>
              </button>
            ))}
          </div>
          <div className="course-applied small muted" role="status" aria-live="polite">
            <span>{t('Showing {n} courses', { n: counts[filter] })}</span>
            {filter !== 'all' && <button type="button" className="chip on" disabled={disabled} onClick={() => setFilter('all')} aria-label={t('Remove filter {f}', { f: CATEGORY_LABEL[filter] })}><Tv v={CATEGORY_LABEL[filter]} /> ✕</button>}
            {domainActive && <button type="button" className="chip on" disabled={disabled} onClick={clearAll} aria-label={t('Remove filter {f}', { f: current!.name })}>{current!.name} ✕</button>}
            {filtered && <button type="button" className="link small" disabled={disabled} onClick={clearAll}><Tr>Clear filters</Tr></button>}
          </div>
        </div>
      )}

      <div className="course-grid" id="journeySlug" tabIndex={-1}>
        {recommended.length > 0 && <div className="course-section"><Tr>Recommended for you</Tr></div>}
        {recommended.map(c => tile(c, true))}
        {others.length > 0 && <div className="course-section"><Tr>More courses</Tr></div>}
        {others.map(c => tile(c, false))}

        {cat.families.map(fam => {
          const mine = domainActive && fam.domains.some(d => d.key === current!.key);
          const first = fam.domains[0];
          const shownDomains = visibleDomains(fam.domains, mine ? current!.key : '', 8, showAll);
          return (
            <div key={fam.family} className="course-section-block">
              <div className="course-section"><Tr>Or go by your industry</Tr></div>
              <div className={`course-card wide${mine ? ' on' : ''}`}>
                <span className="course-body">
                  <span className="course-title"><Tv v={fam.label} /><span className="badge badge-info">{fam.domains.length} <Tr>industries</Tr></span></span>
                  {fam.family === DOMAIN_FAMILY
                    ? <span className="small text-2"><Tr>45 days on one real enterprise problem from your industry: Databricks, Unity Catalog, bronze/silver/gold, Power BI, ML and go-live.</Tr></span>
                    : first.main.description && <span className="small text-2"><Tv v={first.main.description} /></span>}
                  <span className="field-label" id={`ind-${fam.family}`} style={{ marginTop: 6 }}><Tr>Pick your industry</Tr></span>
                  <span className="industry-chips" role="group" aria-labelledby={`ind-${fam.family}`}>
                    {shownDomains.map(d => (
                      <button key={d.key} type="button" className={`chip${mine && current!.key === d.key ? ' on' : ''}`} aria-pressed={mine && current!.key === d.key} disabled={disabled} onClick={() => chooseDomain(d.key)}>{d.name}</button>
                    ))}
                    {fam.domains.length > shownDomains.length || showAll
                      ? <button type="button" className="chip more" onClick={() => setShowAll(v => !v)}>{showAll ? <Tr>Show fewer</Tr> : <>{t('Show all {n} industries', { n: fam.domains.length })}</>}</button> : null}
                  </span>
                  {mine && !current!.tracked && <span className="small text-2"><Tv v={current!.problem} /></span>}
                  {mine && current!.tracked && (
                    <TrackPicker domain={current!.key} options={current!.list.map(c => ({ slug: c.slug, track: c.config!.track ?? 'hard' }))} value={slug} disabled={disabled}
                      onPick={sl => { onAck(false); onPick(sl); }} ack={ack} onAck={onAck} error={error} />
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {error && !tracked && <div className="field-err" id="course-h" role="alert"><Tv v={error} /></div>}
      {chosen && <CourseDetail course={chosen} />}
    </fieldset>
  );
}

'use client';
/**
 * Mission Control schedule (docs/SCHEDULE_HISTORY_SPEC.md): any week or month of the course, with what was taught, the
 * materials, attendance and every missed day. The view and date live in the address, so Back returns to the same place.
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { learnerSchedule } from '@/lib/domain/cohortWeek';
import { titleHasDay, type ScheduleViewName } from '@/lib/domain/scheduleCore';
import { api } from '@/lib/client/api';
import { useLocale, useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';
import { CohortDayBody, cohortDayLabel } from './CohortWeek';
import { PlanDayBody } from './ThisWeek';

type Schedule = NonNullable<Awaited<ReturnType<typeof learnerSchedule>>>;
type Go = { view: ScheduleViewName; date: string };
const SYMBOL: Record<string, [string, string]> = { done: ['✓', 'ok'], missed: ['!', 'warn'], today: ['●', 'now'] };
const SHOW_MISSED = 3;

export function ScheduleCard({ s: initial }: { s: Schedule }) {
  const t = useT(); const locale = useLocale();
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(''); const [retry, setRetry] = useState<Go | null>(null);
  const [allMissed, setAllMissed] = useState(false);
  const last = useRef(0);
  const day = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(`${locale}-IN`, { ...o, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

  const remember = (to: Go) => {
    const u = new URL(window.location.href);
    if (to.view === 'week' && to.date === s.today) { u.searchParams.delete('view'); u.searchParams.delete('date'); }
    else { u.searchParams.set('view', to.view); u.searchParams.set('date', to.date); }
    window.history.replaceState(window.history.state, '', u);
  };
  const load = async (to: Go) => {
    const mine = ++last.current;
    setBusy(true); setErr(''); setRetry(null);
    try {
      const n = await api<Schedule>(`/api/v1/schedule?view=${to.view}&date=${to.date}`);
      if (mine !== last.current) return;
      setS(n); remember({ view: n.view, date: n.date });
    } catch (e) { if (mine === last.current) { setErr((e as Error).message); setRetry(to); } }
    finally { if (mine === last.current) setBusy(false); }
  };
  // Back from a day page can restore an older copy of this page: follow the address.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search); const date = q.get('date'); const view = q.get('view') === 'month' ? 'month' : 'week';
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && (date !== initial.date || view !== initial.view)) void load({ view, date });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = (iso: string) => {
    if (iso.slice(0, 7) !== s.date.slice(0, 7)) return void load({ view: 'month', date: iso });
    setS(v => ({ ...v, date: iso })); remember({ view: 'month', date: iso });
  };
  const checkIn = async (iso: string, block: string) => {
    setErr(''); setRetry(null);
    try {
      await api('/api/v1/attendance', { body: { date: iso, block } });
      setS(v => v.kind !== 'cohort' ? v : { ...v, attendance: { ...v.attendance, attended: v.attendance.attended + 1 }, days: v.days.map(d => d.iso !== iso ? d : { ...d, blocks: d.blocks.map(b => b.key !== block ? b : { ...b, canCheckIn: false, mark: { status: 'present' as const, source: 'learner' as const } }) }) });
    } catch (e) { setErr((e as Error).message); }
  };
  const opened = (id: string) => {
    const mark = <M extends { id: string; opened: boolean }>(m: M): M => m.id === id ? { ...m, opened: true } : m;
    setS(v => v.kind === 'cohort' ? { ...v, days: v.days.map(d => ({ ...d, materials: d.materials.map(mark) })) }
      : { ...v, days: v.days.map(d => ({ ...d, items: d.items.map(i => i.kind === 'study' && i.mats ? { ...i, mats: i.mats.map(mark) } : i) })) });
  };

  const month = s.view === 'month';
  const missed = s.kind === 'cohort' ? s.missed : [];
  const title = month ? day(s.date, { month: 'long', year: 'numeric' }) : s.isCurrent ? t('This week') : s.isPast ? t('Past week') : t('Coming week');
  // Missed days have their own strip, so the next step here is today's class or the next one.
  const step = s.kind === 'cohort' && s.isCurrent && s.nextStep && s.nextStep.why !== 'catchup' ? s.nextStep : null;
  const body = (iso: string) => {
    if (s.kind === 'cohort') { const d = s.days.find(x => x.iso === iso); return d ? <CohortDayBody d={d} onOpen={opened} onCheckIn={checkIn} /> : null; }
    const d = s.days.find(x => x.iso === iso); return d ? <PlanDayBody d={d} onOpen={opened} /> : null;
  };
  const cells = s.kind === 'cohort'
    ? s.days.map(d => ({ iso: d.iso, isToday: d.isToday, state: d.state as string | null, text: d.course?.title ?? cohortDayLabel(d), label: cohortDayLabel(d), more: d.extras.length }))
    : s.days.map(d => { const done = d.items.some(i => i.kind === 'study' && i.done); const first = d.items[0]; return { iso: d.iso, isToday: d.isToday, state: d.isToday ? 'today' : done ? 'done' : null, text: first?.title ?? '', label: d.isToday ? 'Today' : done ? 'Finished' : '', more: Math.max(0, d.items.length - 1) }; });

  return (
    <section className="card card-pad span-12 stack gap-12" aria-labelledby="weekT" aria-busy={busy} id="schedule">
      <div className="row between wrap gap-12">
        <div aria-live="polite">
          <h2 className="h3" id="weekT" style={{ margin: 0 }}>{title}</h2>
          <span className="muted small">{month ? t('Pick a date to review it') : s.range}</span>
        </div>
        <div className="row wrap gap-8">
          {(!s.isCurrent || (month && s.date !== s.today)) && <button type="button" className="btn btn-outline sc-btn" disabled={busy} onClick={() => load({ view: s.view, date: s.today })}>{t('Back to today')}</button>}
          <button type="button" className="btn btn-outline sc-arrow" disabled={busy || !s.prev} aria-label={month ? t('Previous month') : t('Previous week')} onClick={() => s.prev && load({ view: s.view, date: s.prev })}><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" className="btn btn-outline sc-arrow" disabled={busy || !s.next} aria-label={month ? t('Next month') : t('Next week')} onClick={() => s.next && load({ view: s.view, date: s.next })}><ChevronRight size={18} aria-hidden="true" /></button>
          <div className="seg sc-seg" role="group" aria-label={t('Schedule view')}>
            <button type="button" className={month ? '' : 'on'} aria-pressed={!month} disabled={busy} onClick={() => month && load({ view: 'week', date: s.date })}>{t('Week')}</button>
            <button type="button" className={month ? 'on' : ''} aria-pressed={month} disabled={busy} onClick={() => !month && load({ view: 'month', date: s.date })}>{t('Month')}</button>
          </div>
        </div>
      </div>

      {s.kind === 'cohort' && <div className="row gap-12 wrap small">
        <b>{t('{n} of {m} class days done', { n: s.progress.done, m: s.progress.total })}</b>
        <span className="wk-bar" role="progressbar" aria-valuenow={s.progress.pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('Class days done')}><i style={{ width: `${s.progress.pct}%` }} /></span>
        {s.attendance.held > 0 && <span className="muted">{t('Attended {n} of {m} sessions', { n: s.attendance.attended, m: s.attendance.held })}</span>}
      </div>}

      {err && <p className="callout warn small" role="alert"><Tv v={err} /> {retry && <button type="button" className="link" onClick={() => load(retry)}>{t('Try again')}</button>}</p>}

      {missed.length > 0 && (
        <div className="wk-next catchup sc-missed">
          <b>{t('{n} earlier day(s) to catch up', { n: missed.length })}</b>
          <span className="row wrap gap-8">
            {(allMissed ? missed : missed.slice(0, SHOW_MISSED)).map(m => <button key={m.iso} type="button" className="btn btn-outline sc-chip" disabled={busy} onClick={() => load({ view: s.view, date: m.iso })}>{day(m.iso, { day: 'numeric', month: 'short' })} · <Tv v={m.title} /></button>)}
            {missed.length > SHOW_MISSED && <button type="button" className="link small sc-btn" aria-expanded={allMissed} onClick={() => setAllMissed(x => !x)}>{allMissed ? t('Show fewer') : t('Show all {n}', { n: missed.length })}</button>}
          </span>
        </div>
      )}
      {step && (
        <div className={`wk-next ${step.why}`}>
          <span><b>{step.why === 'today' ? t('Today') : t('Next class')}:</b> {!titleHasDay(step.title) && <>{t('Day {n}', { n: step.day })} · </>}<Tv v={step.title} />{step.materials > 0 && <span className="muted"> · {t('{n} material(s)', { n: step.materials })}</span>}</span>
          <Link className="btn btn-gold btn-sm" href={step.href}>{t('Open the day')} →</Link>
        </div>
      )}

      {!month ? (
        <div className="week" role="list">
          {s.days.map(d => (
            <div key={d.iso} role="listitem" className={`day ${d.isToday ? 'today' : ''}`}>
              <span className="dn">{t(d.name)} {day(d.iso, { day: 'numeric', month: 'short' })}{d.isToday ? ` · ${t('today')}` : ''}</span>
              {body(d.iso)}
            </div>
          ))}
        </div>
      ) : (
        <div className="sc-month">
          <div>
            <div className="sc-grid sc-names" aria-hidden="true">{s.days.slice(0, 7).map(d => <span key={d.iso}>{day(d.iso, { weekday: 'short' })}</span>)}</div>
            <div className="sc-grid">
              {cells.map(c => { const [sym, tone] = (c.state && SYMBOL[c.state]) || ['', '']; return (
                <button key={c.iso} type="button" disabled={busy} aria-pressed={c.iso === s.date} aria-current={c.isToday ? 'date' : undefined}
                  aria-label={[day(c.iso, { weekday: 'long', day: 'numeric', month: 'long' }), c.label && t(c.label), c.text !== c.label && t(c.text)].filter(Boolean).join(', ')}
                  className={`sc-cell ${tone} ${c.iso.slice(0, 7) === s.date.slice(0, 7) ? '' : 'out'}`} onClick={() => pick(c.iso)}>
                  <span className="sc-num"><b>{Number(c.iso.slice(8))}</b><b className="sc-sym">{sym}</b></span>
                  <span className="sc-text"><Tv v={c.text} />{c.more > 0 && ` +${c.more}`}</span>
                </button>); })}
            </div>
            <p className="sc-key small muted"><span><b className="wk-ok">✓</b> {t('Done')}</span>{s.kind === 'cohort' && <span><b className="sc-warn">!</b> {t('Catch up')}</span>}<span><b className="sc-now">●</b> {t('Today')}</span></p>
          </div>
          <aside className="day sc-detail" aria-live="polite" aria-label={t('Chosen day')}>
            <b>{day(s.date, { weekday: 'long', day: 'numeric', month: 'long' })}</b>
            {body(s.date)}
            <button type="button" className="btn btn-outline sc-btn" disabled={busy} onClick={() => load({ view: 'week', date: s.date })}>{t('See this whole week')}</button>
          </aside>
        </div>
      )}

      {s.kind === 'plan' && !month && s.isCurrent && s.nextLive && <p className="small">{t('No live class this week. Next')}: <b><Tv v={s.nextLive.title} /></b> · {s.nextLive.when}</p>}
      {s.kind === 'plan' && !month && s.isCurrent && !s.nextLive && !s.summary.live && s.rhythm && <p className="small muted">{t('No live classes scheduled yet. Usual rhythm')}: <Tv v={s.rhythm} /></p>}
    </section>
  );
}

'use client';
/**
 * One date of the cohort calendar (docs/COHORT_WEEK_SPEC.md): its course day, Session and Lab (offline venue or online
 * Join), the day's materials opening right here, and attendance check-in. Shown in Week view and beside the month.
 */
import Link from 'next/link';
import { BookOpen, CheckCircle2, ExternalLink, FileSpreadsheet, FileText, Folder, MapPin, NotebookPen, Presentation, Radio, Trophy, Users, Video } from 'lucide-react';
import type { CohortDay } from '@/lib/domain/cohortCalendar';
import { titleHasDay } from '@/lib/domain/scheduleCore';
import type { PlanMaterial } from '@/lib/domain/weekPlanCore';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

const ICON = { slides: Presentation, doc: FileText, sheet: FileSpreadsheet, video: Video, folder: Folder, notebook: NotebookPen, other: BookOpen } as const;
const STATE: Record<string, [string, string]> = { done: ['✓ Done', 'ok'], missed: ['Catch up', 'warn'], today: ['Today', 'now'], upcoming: ['Upcoming', ''], before: ['Before you joined', ''] };

/** The day's state in words, for the badge and for screen readers. */
export const cohortDayLabel = (d: CohortDay) => d.state ? STATE[d.state][0] : d.kind === 'halfday' ? 'Half day · catch up' : d.kind === 'holiday' ? 'Holiday' : d.kind === 'before' ? 'Before the course starts' : 'No class';

export function Materials({ list, onOpen }: { list: PlanMaterial[]; onOpen: (id: string) => void }) {
  const t = useT();
  if (!list.length) return null;
  return (
    <ul className="wk-mats" aria-label={t('Materials')}>
      {list.map(m => { const I = ICON[m.kind as keyof typeof ICON] ?? BookOpen; return (
        <li key={m.id}><a href={`/api/v1/materials/${m.id}/open`} target="_blank" rel="noopener noreferrer" onClick={() => onOpen(m.id)} title={t('Open')}><I size={12} aria-hidden="true" /> <span><Tv v={m.title} /></span> <ExternalLink size={10} aria-hidden="true" /></a>{m.studied ? <span className="wk-ok xs" role="img" aria-label={t('Studied')}> ✓</span> : m.opened ? <span className="muted xs"> · {t('Opened')}</span> : null}</li>); })}
    </ul>
  );
}

export function CohortDayBody({ d, onOpen, onCheckIn }: { d: CohortDay; onOpen: (id: string) => void; onCheckIn: (iso: string, block: string) => void }) {
  const t = useT();
  return (<>
    <span className={`wk-st ${d.state ? STATE[d.state][1] : ''}`}>{t(cohortDayLabel(d))}</span>
    {d.course && <Link className="de link bold" href={d.course.href}>{!titleHasDay(d.course.title) && <>{t('Day {n}', { n: d.course.day })} · </>}<Tv v={d.course.title} /></Link>}
    {d.blocks.map(b => (
      <div key={b.key} className="wk-item live">
        <span className="wk-h"><Radio size={12} aria-hidden="true" /> <Tv v={b.label} /> · {b.time}</span>
        <span className="muted xs wk-line">{b.mode === 'offline' ? <><MapPin size={11} aria-hidden="true" /> <span>{t('Offline')}{b.venue ? <> · <Tv v={b.venue} /></> : null}</span></> : t('Online')}</span>
        {b.join && <a className="link bold small" href={b.join} target="_blank" rel="noopener noreferrer">{t('Join')} →</a>}
        {b.mark ? <span className={`xs bold wk-line ${b.mark.status === 'present' ? 'wk-ok' : 'wk-warn'}`}>{b.mark.status === 'present' ? <><CheckCircle2 size={11} aria-hidden="true" /> </> : null}<span>{b.mark.status === 'present' ? t('Attended') : b.mark.status === 'excused' ? t('Excused') : t('Marked absent')}{b.mark.source === 'mentor' ? ` · ${t('by mentor')}` : ''}</span></span>
          : b.canCheckIn ? <button type="button" className="btn btn-outline btn-sm wk-check" onClick={() => onCheckIn(d.iso, b.key)}>{t('I attended')}</button>
            : b.status === 'ended' && d.joined ? <span className="muted xs">{t('Attendance not marked')}</span> : null}
      </div>
    ))}
    <Materials list={d.materials} onOpen={onOpen} />
    {d.peer && <span className="muted xs wk-line"><Users size={11} aria-hidden="true" /> <span>{t('{n} of {m} classmates finished this day', { n: d.peer.done, m: d.peer.total })}</span></span>}
    {d.extras.map((x, k) => <span key={k} className="xs">{x.kind === 'hackathon' ? <Trophy size={11} aria-hidden="true" /> : <Radio size={11} aria-hidden="true" />} <Tv v={x.title} />{'time' in x ? ` · ${x.time}` : ''}{x.kind === 'live' && x.cta && x.href ? <> · <a className="link" href={x.href} target="_blank" rel="noopener noreferrer">{t(x.cta)}</a></> : null}</span>)}
  </>);
}

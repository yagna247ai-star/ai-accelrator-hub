'use client';
/** One date of the schedule when the cohort has no class calendar: live classes, hackathon dates, the study plan and finished days (docs/THIS_WEEK_SPEC.md). */
import Link from 'next/link';
import { BookOpen, CheckCircle2, Radio, Trophy } from 'lucide-react';
import type { weekPlan } from '@/lib/domain/weekPlanCore';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';
import { Materials } from './CohortWeek';

export type PlanDay = ReturnType<typeof weekPlan>['days'][number];

export function PlanDayBody({ d, onOpen }: { d: PlanDay; onOpen: (id: string) => void }) {
  const t = useT();
  if (!d.items.length) return <span className="de muted">{d.past ? t('Nothing on this day') : t('Free day')}</span>;
  return <>{d.items.map((i, k) => (
    <div key={k} className={`wk-item ${i.kind}`}>
      {i.kind === 'live' ? <>
        <span className="wk-h"><Radio size={13} aria-hidden="true" /> {i.time}</span>
        <span className="de"><b><Tv v={i.title} /></b> <span className="muted">· {t(i.sessionKind)}</span></span>
        {i.cta && i.href ? <a className="link bold small" href={i.href} target="_blank" rel="noopener noreferrer">{t(i.cta)} →</a> : <span className="muted xs">{i.status === 'ended' ? t('Ended') : i.status === 'live' ? t('Join link not posted yet') : t('Join opens 15 min before')}</span>}
      </> : i.kind === 'hackathon' ? <>
        <span className="wk-h"><Trophy size={13} aria-hidden="true" /> {i.time}</span>
        <span className="de"><Tv v={i.title} /></span>
      </> : <>
        <span className={`wk-h ${i.done ? 'wk-ok' : ''}`}>{i.done ? <><CheckCircle2 size={13} aria-hidden="true" /> {t('Finished')}</> : <><BookOpen size={13} aria-hidden="true" /> {t('Study')}</>}</span>
        <Link className="de link" href={i.href}><Tv v={i.title} /></Link>
        <Materials list={i.mats ?? []} onOpen={onOpen} />
      </>}
    </div>
  ))}</>;
}

'use client';
/** Learner view of a Hackathon Season (docs/specs/HACKATHON_MODULES_SPEC.md §5): Week 0 first win, the week rail and Demo Day. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { useT } from '@/components/i18n/I18nProvider';
import type { learnerSeason } from '@/lib/domain/hackathonSeason';

/** Marks fixed labels for the translation key list (identity at runtime). */
const msg = (s: string) => s;
type Season = NonNullable<Awaited<ReturnType<typeof learnerSeason>>>;
const STATUS: Record<string, { label: string; cls: string }> = {
  level_locked: { label: msg('Reach this level to start'), cls: 'badge badge-neutral' },
  to_do: { label: msg('To do'), cls: 'badge badge-info' },
  in_review: { label: msg('In review'), cls: 'badge badge-gold' },
  needs_changes: { label: msg('Needs changes'), cls: 'badge badge-gold' },
  approved: { label: msg('Approved'), cls: 'badge badge-success' },
  done: { label: msg('Done'), cls: 'badge badge-success' },
};
const STATE: Record<string, string> = { locked: msg('Opens'), open: msg('Open'), closed: msg('Closed') };

export function SeasonPanel({ id, s }: { id: string; s: Season }) {
  const t = useT();
  const key = `season-week0:${id}`;
  const [ticks, setTicks] = useState<string[]>([]);
  useEffect(() => { try { setTicks(JSON.parse(localStorage.getItem(key) || '[]')); } catch { setTicks([]); } }, [key]);
  const tick = (k: string) => setTicks(cur => { const next = cur.includes(k) ? cur.filter(x => x !== k) : [...cur, k]; try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ } return next; });

  return (
    <section className="card card-pad stack gap-12" style={{ marginTop: 18 }} aria-labelledby="seasonT">
      <div className="row between wrap gap-8">
        <h2 className="h3" id="seasonT"><Tr>Season weeks</Tr></h2>
        <span className="muted small"><Tr>Demo Day</Tr>: <Tv v={s.demoDay.label} /></span>
      </div>
      {s.draft && <p className="small" role="status"><span className="badge badge-neutral"><Tr>Draft</Tr></span> <Tr>Only staff can see this season until it is published.</Tr></p>}
      <ol className="stack gap-8" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {s.weeks.map(w => (
          <li key={w.week} className="set-row" aria-current={s.current === w.week ? 'step' : undefined} style={s.current === w.week ? { borderColor: 'var(--accent, #2563eb)' } : undefined}>
            <div className="stack gap-4" style={{ flex: 1 }}>
              <b>{w.week === 0 ? <Tr>Week 0 · First win</Tr> : <>{t('Week')} {w.week}{w.task ? <> · <Tv v={w.task.title} /></> : null}</>}</b>
              <span className="muted xs">{t(STATE[w.state])} <Tv v={w.opensLabel} /> · <Tr>Due</Tr> <Tv v={w.dueLabel} />{!w.ranked && <> · <Tr>not counted in ranks</Tr></>}</span>
              {w.week === 0 && (
                <ul className="checklist" style={{ margin: '4px 0' }}>
                  {s.checklist.map(c => (
                    <li key={c.key}><label className="row gap-8"><input type="checkbox" checked={ticks.includes(c.key)} onChange={() => tick(c.key)} /> {t(c.label)}</label></li>
                  ))}
                </ul>
              )}
              {w.task?.brief ? <p className="small" style={{ whiteSpace: 'pre-wrap', margin: 0 }}><Tv v={w.task.brief} /></p> : null}
              {w.live && <span className="small"><Tr>Live class</Tr>: <Tv v={w.live.label} />{w.live.link && <> · <a className="link" href={w.live.link} target="_blank" rel="noopener noreferrer"><Tr>Join link</Tr></a></>}{w.live.recordingUrl && <> · <a className="link" href={w.live.recordingUrl} target="_blank" rel="noopener noreferrer"><Tr>Recording</Tr></a></>}</span>}
              {w.help.map((h, i) => <span key={i} className="small"><Tr>Help session (optional)</Tr>: <Tv v={h.label} />{h.link && <> · <a className="link" href={h.link} target="_blank" rel="noopener noreferrer"><Tr>Join link</Tr></a></>}{h.recordingUrl && <> · <a className="link" href={h.recordingUrl} target="_blank" rel="noopener noreferrer"><Tr>Recording</Tr></a></>}</span>)}
            </div>
            {w.task && (
              <div className="stack gap-4" style={{ alignItems: 'flex-end' }}>
                <span className={STATUS[w.task.status].cls}>{t(STATUS[w.task.status].label)}</span>
                {w.state !== 'locked' && w.task.status !== 'level_locked' && <Link className="btn btn-outline btn-sm" href={w.task.href}>{w.task.status === 'needs_changes' ? <Tr>Fix and resubmit →</Tr> : w.task.status === 'to_do' ? <Tr>Open task →</Tr> : <Tr>View →</Tr>}</Link>}
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="muted xs"><Tr>Weekly tasks are submitted and reviewed on their level activity page. Points go to your course ranks.</Tr> <Link className="link" href="/ranks"><Tr>See ranks →</Tr></Link></p>
    </section>
  );
}

'use client';
/** Learner Level view of a season path (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md §5.1): batch switcher, Level tabs, words,
 * the Level card with progress ring, the activity timeline, Get ready (kept in this browser), Class info and Next Level. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { useT } from '@/components/i18n/I18nProvider';
import type { learnerPath } from '@/lib/domain/seasonPath';

type Path = NonNullable<Awaited<ReturnType<typeof learnerPath>>>;
const msg = (s: string) => s;
const TASK: Record<string, string> = {
  level_locked: msg('Reach this level to start'), to_do: msg('To do'), in_review: msg('In review'),
  needs_changes: msg('Needs changes'), approved: msg('Approved'), done: msg('Done'),
};

export function SeasonPath({ p, week }: { p: Path; week: number }) {
  const t = useT();
  const router = useRouter();
  const level = p.levels.find(l => l.week === week) ?? p.levels[0];
  const i = p.levels.indexOf(level);
  const next = p.levels[i + 1];
  const total = level.activities.length;
  const pct = total ? Math.round((level.done / total) * 100) : 0;
  const locked = level.state === 'locked' && !p.staff;

  const readyKey = `season-ready:${p.seasonId}:${level.week}`;
  const [ready, setReady] = useState<number[]>([]);
  const [later, setLater] = useState(false);
  useEffect(() => {
    try { setReady(JSON.parse(localStorage.getItem(readyKey) || '[]')); setLater(localStorage.getItem(`${readyKey}:later`) === '1'); } catch { setReady([]); }
  }, [readyKey]);
  const tick = (n: number) => setReady(cur => {
    const nxt = cur.includes(n) ? cur.filter(x => x !== n) : [...cur, n];
    try { localStorage.setItem(readyKey, JSON.stringify(nxt)); } catch { /* private mode */ }
    return nxt;
  });
  const doLater = () => { setLater(true); try { localStorage.setItem(`${readyKey}:later`, '1'); } catch { /* private mode */ } };

  return (
    <div className="sp">
      {p.batches.length > 1 && (
        <div className="sp-batch sp-noprint">
          <label className="bold small" htmlFor="sp-batch"><Tr>Batch</Tr></label>
          <select id="sp-batch" className="input" value={p.batches.find(b => b.current)?.slug ?? ''} onChange={e => router.push(`/hackathons/${e.target.value}`)}>
            {p.batches.map(b => <option key={b.id} value={b.slug}>{b.label}{b.draft ? ` (${t('draft')})` : ''}</option>)}
          </select>
        </div>
      )}

      <nav className="sp-tabs sp-noprint" aria-label={t('Levels')}>
        {p.levels.map(l => (
          <Link key={l.week} className="sp-tab" href={l.href} scroll={false} aria-current={l.week === level.week ? 'page' : undefined} data-state={l.state}>
            <b>{l.week === 0 ? t('Week 0') : `${t('Level')} ${l.week}`}{l.state === 'locked' ? ' 🔒' : l.done === l.activities.length ? ' ✓' : ''}</b>
            <span>{l.date}</span>
          </Link>
        ))}
      </nav>

      {level.words.length > 0 && (
        <section className="sp-words" aria-labelledby="sp-words">
          <h2 id="sp-words"><Tr>Words you will see</Tr></h2>
          <dl>{level.words.map(w => <div key={w.term}><dt><Tv v={w.term} /></dt> <dd>— <Tv v={w.meaning} /></dd></div>)}</dl>
        </section>
      )}

      <section className="sp-hero" aria-labelledby="sp-level">
        <div className="sp-num" aria-hidden>{level.week}</div>
        <div>
          <p className="xs" style={{ margin: 0, letterSpacing: '.08em', textTransform: 'uppercase' }}><Tv v={p.name} /> · {level.week === 0 ? t('Week 0') : `${t('Level')} ${level.week}`}</p>
          <h2 id="sp-level" className="h2"><Tv v={level.title} /></h2>
          {level.subtitle && <p><Tv v={level.subtitle} /></p>}
          <div className="sp-meta">
            <span>{total} {t('activities')}</span>
            <span>~{level.minutes} {t('min')}</span>
            {level.live && <span>{t('Live class')}: {level.live.label}</span>}
            <span>{level.state === 'locked' ? `${t('Opens')} ${level.opensLabel}` : `${t('Due')} ${level.dueLabel}`}</span>
          </div>
        </div>
        <div className="sp-ring" style={{ ['--p' as string]: pct }} role="img" aria-label={`${level.done} ${t('of')} ${total} ${t('done')}`}><span>{level.done}/{total}</span></div>
      </section>

      {p.draft && <p className="small" role="status"><span className="badge badge-neutral"><Tr>Draft · staff only</Tr></span> <Tr>Learners see this after the season is published.</Tr></p>}
      {level.state === 'locked' && <p className="small" role="status">🔒 {t('This Level opens')} {level.opensLabel}.{p.staff ? ` ${t('You can preview it as staff.')}` : ''}</p>}

      <div className="sp-grid">
        <section aria-labelledby="sp-acts">
          <h2 className="h3" id="sp-acts" style={{ marginBottom: 10 }}><Tr>Activities</Tr></h2>
          <ol className="sp-line">
            {level.activities.map(a => (
              <li key={a.key} className="sp-step" data-done={a.done}>
                <span className="sp-dot" aria-hidden>{a.done ? '✓' : a.n}</span>
                <div>
                  <h3><Tv v={a.title} /></h3>
                  <p>{a.minutes} {t('min')}{a.kind === 'cards' ? ` · ${a.read}/${a.cards} ${t('cards')}` : ''}{a.points > 0 ? ` · +${a.points} ${t('points')}` : ''}
                    {a.kind === 'task' && a.taskStatus && <> · <span className="badge badge-info">{t(TASK[a.taskStatus] ?? a.taskStatus)}</span></>}</p>
                  {a.youGet && <p className="sp-get"><b><Tr>You get:</Tr></b> <Tv v={a.youGet} /></p>}
                </div>
                {locked || !a.href
                  ? <span className="badge badge-neutral">{locked ? '🔒' : t('Soon')}</span>
                  : <Link className={a.done ? 'btn btn-outline btn-sm' : 'btn btn-gold btn-sm'} href={a.href}>{a.done ? t('Open again') : a.kind === 'task' ? t('Open task') : a.read > 0 ? t('Continue') : t('Start')}</Link>}
              </li>
            ))}
          </ol>
        </section>

        <aside className="sp-side">
          {level.getReady.length > 0 && (
            <section className="card card-pad" aria-labelledby="sp-ready">
              <div className="row between"><h2 className="h3" id="sp-ready"><Tr>Get ready</Tr></h2><span className="badge badge-gold">{ready.filter(n => n < level.getReady.length).length} {t('of')} {level.getReady.length} {t('ready')}</span></div>
              {later ? <p className="small muted"><Tr>Saved for later. Come back before the live class.</Tr> <button type="button" className="link" onClick={() => { setLater(false); try { localStorage.removeItem(`${readyKey}:later`); } catch { /* private mode */ } }}><Tr>Show the list</Tr></button></p> : <>
                <ul className="sp-check">
                  {level.getReady.map((g, n) => (
                    <li key={n}><label><input type="checkbox" checked={ready.includes(n)} onChange={() => tick(n)} /><span><Tv v={g.item} />{g.why && <small><Tv v={g.why} /></small>}</span></label></li>
                  ))}
                </ul>
                <button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 10 }} onClick={doLater}><Tr>I will do this later</Tr></button>
              </>}
            </section>
          )}
          {(level.agenda.length > 0 || level.live) && (
            <section className="card card-pad" aria-labelledby="sp-class">
              <h2 className="h3" id="sp-class"><Tr>Class info</Tr></h2>
              {level.live && <p className="small" style={{ margin: '6px 0 0' }}>{level.live.label}{level.classHours ? ` · ${level.classHours} ${t('hours')}` : ''}</p>}
              {level.live?.link && <a className="btn btn-primary btn-sm" style={{ marginTop: 8 }} href={level.live.link} target="_blank" rel="noreferrer"><Tr>Join the live class</Tr></a>}
              {level.live?.recordingUrl && <a className="link small" style={{ display: 'block', marginTop: 6 }} href={level.live.recordingUrl} target="_blank" rel="noreferrer"><Tr>Watch the recording</Tr></a>}
              {level.agenda.length > 0 && <ul className="sp-agenda">{level.agenda.map((a, n) => <li key={n}><span><Tv v={a.title} /></span><span className="muted">{a.minutes} {t('min')}</span></li>)}</ul>}
            </section>
          )}
          {!locked && <Link className="btn btn-outline btn-sm" href={level.notesHref}><Tr>Level notes (print or save as PDF)</Tr></Link>}
        </aside>
      </div>

      <div className="sp-nav sp-noprint">
        <span className="small muted">{t('Demo Day')}: {p.demoDay.label}</span>
        {next && <Link className="btn btn-primary" href={next.href} scroll={false}>{next.week === 0 ? t('Week 0') : `${t('Level')} ${next.week}`} →</Link>}
      </div>
    </div>
  );
}

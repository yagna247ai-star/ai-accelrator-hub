'use client';
/** One path activity (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md §5.2): header with Reset, what you do, you leave with,
 * stage tabs, the card stepper with the gold "Got it" button, the points banner, and previous/next. */
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { useT } from '@/components/i18n/I18nProvider';
import type { activityView } from '@/lib/domain/seasonPath';

type View = Awaited<ReturnType<typeof activityView>>;

export function ActivityCards({ v }: { v: View }) {
  const t = useT();
  const router = useRouter();
  const [seen, setSeen] = useState<number[]>(v.seen);
  const [at, setAt] = useState(v.completed ? 0 : v.start);
  const [done, setDone] = useState(v.completed);
  const [awarded, setAwarded] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const total = v.cards.length;
  const card = v.cards[at];
  const base = `/api/v1/hackathons/${v.hackathon.id}/season`;

  async function gotIt() {
    setBusy(true); setErr('');
    try {
      const r = await api<{ seen: number[]; complete: boolean; awarded: number }>(`${base}/cards`, { method: 'POST', body: { level: v.level.week, key: v.activity.key, card: at } });
      setSeen(r.seen);
      if (r.complete) { setDone(true); if (r.awarded) setAwarded(r.awarded); }
      const nextUnread = v.cards.findIndex(c => !r.seen.includes(c.index));
      if (at < total - 1) setAt(at + 1); else if (nextUnread >= 0) setAt(nextUnread);
    } catch (e) { setErr(e instanceof ApiError ? e.message : t('Could not save. Try again.')); }
    finally { setBusy(false); }
  }

  async function reset() {
    setBusy(true); setErr('');
    try {
      await api(`${base}/reset`, { method: 'POST', body: { level: v.level.week, key: v.activity.key } });
      setSeen([]); setDone(false); setAwarded(0); setAt(0); router.refresh();
    } catch (e) { setErr(e instanceof ApiError ? e.message : t('Could not reset. Try again.')); }
    finally { setBusy(false); }
  }

  const stageOf = card?.stage ?? 0;
  const read = seen.filter(x => x < total).length;

  return (
    <div className="sp">
      <Link className="link small sp-noprint" href={v.level.href}>← {t('Level')} {v.level.week} · <Tv v={v.level.title} /></Link>

      <section className="sp-head" aria-labelledby="sp-act">
        <div>
          <div className="sp-chips">
            <span className="badge badge-gold"><Tv v={v.seasonName} /></span>
            <span className="badge badge-neutral">{t('Activity')} {v.activity.n} {t('of')} {v.level.activities}</span>
            <span className="badge badge-neutral">{v.activity.minutes} {t('min')}</span>
            {v.activity.points > 0 && <span className="badge badge-info">+{v.activity.points} {t('points')}</span>}
          </div>
          <h1 id="sp-act" className="h2" style={{ margin: 0 }}><Tv v={v.activity.title} /></h1>
          {v.activity.purpose && <p className="desc" style={{ margin: '6px 0 0' }}><Tv v={v.activity.purpose} /></p>}
        </div>
        <button type="button" className="btn btn-outline btn-sm sp-noprint" disabled={busy || read === 0} onClick={reset}><Tr>Reset</Tr></button>
      </section>

      {v.state === 'locked' && <p className="small" role="status">🔒 <Tr>This Level is not open yet. You are previewing it as staff; no points are given.</Tr></p>}

      <div className="sp-grid">
        <div style={{ display: 'grid', gap: 14 }}>
          {v.activity.whatYouDo && <p className="small"><b><Tr>What you do here:</Tr></b> <Tv v={v.activity.whatYouDo} /></p>}

          <div className="sp-stages sp-noprint" role="group" aria-label={t('Stages')}>
            {v.stages.map((s, si) => {
              const inStage = v.cards.filter(c => c.stage === si);
              const r = inStage.filter(c => seen.includes(c.index)).length;
              return <button key={si} type="button" className="sp-stage" aria-pressed={si === stageOf} onClick={() => setAt(s.first)}><Tv v={s.name} /> {r}/{s.total}</button>;
            })}
          </div>

          {card && (
            <article className="sp-card" aria-live="polite">
              <div className="sp-pips" aria-hidden>{v.cards.map(c => <i key={c.index} data-on={seen.includes(c.index)} data-here={c.index === at} />)}</div>
              <p className="xs muted" style={{ margin: 0 }}><Tv v={card.stageName} /> · {t('Card')} {card.inStage + 1} {t('of')} {card.stageCards}</p>
              <h2><Tv v={card.title} /></h2>
              {card.whatItIs && <p className="sp-what"><b><Tr>What it is:</Tr></b> <Tv v={card.whatItIs} /></p>}
              <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}><Tv v={card.body} /></p>
              <div className="row gap-8 wrap sp-noprint" style={{ alignItems: 'center' }}>
                <button type="button" className="btn btn-outline btn-sm" disabled={at === 0} onClick={() => setAt(at - 1)}>← <Tr>Back</Tr></button>
                {seen.includes(at)
                  ? <button type="button" className="btn btn-outline btn-sm" disabled={at >= total - 1} onClick={() => setAt(at + 1)}><Tr>Next card</Tr> →</button>
                  : <button type="button" className="btn btn-gold" disabled={busy} onClick={gotIt}>{busy ? t('Saving…') : t('Got it')}</button>}
                <span className="small muted">{read}/{total} {t('cards read')}</span>
              </div>
              {err && <p className="small" role="alert" style={{ color: 'var(--danger)' }}>{err}</p>}
            </article>
          )}

          {done && (
            <div className="sp-win" role="status">
              <span aria-hidden>🏆</span>
              <span>{awarded > 0 ? `${t('Activity complete.')} +${awarded} ${t('points')}` : v.xp > 0 ? `${t('Activity complete. Your')} ${v.xp} ${t('points are saved.')}` : t('Activity complete.')}</span>
            </div>
          )}
        </div>

        <aside className="sp-side">
          {v.activity.youLeaveWith.length > 0 && (
            <section className="sp-leave" aria-labelledby="sp-leave"><h2 id="sp-leave"><Tr>You leave with</Tr></h2>
              <ul>{v.activity.youLeaveWith.map(x => <li key={x}><Tv v={x} /></li>)}</ul>
            </section>
          )}
        </aside>
      </div>

      <div className="sp-nav sp-noprint">
        {v.prev ? <Link className="btn btn-outline" href={v.prev.href}>← <Tv v={v.prev.title} /></Link> : <span />}
        {v.next ? <Link className="btn btn-primary" href={v.next.href}><Tv v={v.next.title} /> →</Link> : <Link className="btn btn-primary" href={v.level.href}><Tr>Back to the Level</Tr></Link>}
      </div>
    </div>
  );
}

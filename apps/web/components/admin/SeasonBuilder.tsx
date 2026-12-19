'use client';
/** Hackathon Season builder (docs/specs/HACKATHON_MODULES_SPEC.md §5): dates, weekly tasks, sessions, Demo Day, preview, save, publish. */
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, ApiError } from '@/lib/client/api';
import { parseSeason, publishProblems, seasonSchedule, SEASON_TEMPLATE, type SeasonConfig } from '@/lib/domain/hackathonSeasonCore';

type Level = { code: string; title: string; idx: number; isPublished: boolean; activities: { idx: number; title: string }[] };
type TaskRow = { week: number; title: string; brief: string; levelCode: string; activityIdx: number; dueDate: string; dueTime: string; recordingUrl: string };
type HelpRow = { week: number; date: string; start: string; end: string; link: string; recordingUrl: string };
type Props = { hackathonId: string; slug: string; cohort: { name: string; hasCourse: boolean }; levels: Level[]; initial: SeasonConfig | null; publishedAt: string | null; problems: string[] };

const nextSunday = () => { const d = new Date(Date.now() + 330 * 60_000); d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7 || 7)); return d.toISOString().slice(0, 10); };
const blankTask = (week: number, level = ''): TaskRow => ({ week, title: '', brief: '', levelCode: level || 'OPEN', activityIdx: 5, dueDate: '', dueTime: '', recordingUrl: '' });
const opt = (s: string) => (s.trim() ? s.trim() : undefined);

export function SeasonBuilder({ hackathonId, slug, cohort, levels, initial, publishedAt, problems }: Props) {
  const router = useRouter();
  const first = levels.find(l => l.isPublished)?.code ?? '';
  const [startDate, setStartDate] = useState(initial?.startDate ?? nextSunday());
  const [weeks, setWeeks] = useState(initial?.weeks ?? SEASON_TEMPLATE.weeks);
  const [unlockTime, setUnlockTime] = useState(initial?.unlockTime ?? SEASON_TEMPLATE.unlockTime);
  const [liveTime, setLiveTime] = useState(initial?.liveTime ?? SEASON_TEMPLATE.liveTime);
  const [liveLink, setLiveLink] = useState(initial?.liveLink ?? '');
  const [w0Level, setW0Level] = useState(initial?.week0?.levelCode ?? '');
  const [w0Act, setW0Act] = useState(initial?.week0?.activityIdx ?? 5);
  const [tasks, setTasks] = useState<TaskRow[]>(() => Array.from({ length: 6 }, (_, i) => {
    const t = initial?.tasks.find(x => x.week === i + 1);
    return t ? { week: t.week, title: t.title, brief: t.brief, levelCode: t.levelCode, activityIdx: t.activityIdx, dueDate: t.dueDate ?? '', dueTime: t.dueTime ?? '', recordingUrl: t.recordingUrl ?? '' } : blankTask(i + 1, first);
  }));
  const [help, setHelp] = useState<HelpRow[]>(() => (initial?.help ?? []).map(h => ({ week: h.week, date: h.date, start: h.start, end: h.end, link: h.link ?? '', recordingUrl: h.recordingUrl ?? '' })));
  const [demoDate, setDemoDate] = useState(initial?.demoDay.date ?? '');
  const [demoTime, setDemoTime] = useState(initial?.demoDay.time ?? '');
  const [audience, setAudience] = useState<'cohort' | 'everyone'>(initial?.audience ?? 'cohort');
  const open = audience === 'everyone';
  const [msg, setMsg] = useState<{ text: string; err: boolean; fields?: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const payload = {
    templateVersion: SEASON_TEMPLATE.version, weeks, startDate, unlockTime, liveTime, liveLink: opt(liveLink),
    week0: w0Level ? { levelCode: w0Level, activityIdx: w0Act } : undefined,
    tasks: tasks.slice(0, weeks).filter(t => t.title.trim()).map(t => ({ week: t.week, title: t.title.trim(), brief: t.brief.trim(), evidence: ['link'], levelCode: t.levelCode, activityIdx: t.activityIdx, dueDate: opt(t.dueDate), dueTime: opt(t.dueTime), recordingUrl: opt(t.recordingUrl) })),
    help: help.map(h => ({ week: h.week, date: h.date, start: h.start, end: h.end, link: opt(h.link), recordingUrl: opt(h.recordingUrl) })),
    demoDay: { date: opt(demoDate), time: opt(demoTime) },
    audience,
  };
  const preview = useMemo(() => {
    try { const c = parseSeason(payload); return { s: seasonSchedule(c), problems: publishProblems(c), error: null }; }
    catch (e) { return { s: null, problems: [], error: (e as { issues?: { message: string }[] }).issues?.[0]?.message ?? 'Check the dates and times.' }; }
  }, [JSON.stringify(payload)]); // eslint-disable-line react-hooks/exhaustive-deps

  const setTask = (i: number, patch: Partial<TaskRow>) => setTasks(ts => ts.map((t, k) => (k === i ? { ...t, ...patch } : t)));
  const setHelpRow = (i: number, patch: Partial<HelpRow>) => setHelp(hs => hs.map((h, k) => (k === i ? { ...h, ...patch } : h)));
  const acts = (code: string) => levels.find(l => l.code === code)?.activities ?? [];

  async function run(kind: 'save' | 'publish') {
    setBusy(true); setMsg(null);
    try {
      if (kind === 'save') await api(`/api/v1/hackathons/${hackathonId}/season`, { method: 'PUT', body: payload });
      else { await api(`/api/v1/hackathons/${hackathonId}/season`, { method: 'PUT', body: payload }); await api(`/api/v1/hackathons/${hackathonId}/season/publish`, { method: 'POST' }); }
      setMsg({ text: kind === 'save' ? 'Saved.' : open ? 'Published. Everyone in the institution can now see the season, and each got a hello invitation.' : 'Published. Learners in this cohort can now see the season.', err: false });
      router.refresh();
    } catch (e) {
      const a = e as ApiError;
      setMsg({ text: a.message, err: true, fields: a.details ? Object.entries(a.details).map(([k, v]) => (k.startsWith('problem') ? v : `${k}: ${v}`)) : undefined });
    } finally { setBusy(false); }
  }

  const levelSelect = (value: string, onChange: (v: string) => void, allowNone = false) => (
    <select className="input" value={value} onChange={e => onChange(e.target.value)} aria-label="Level">
      {allowNone && <option value="">None (checklist only)</option>}
      {levels.map(l => <option key={l.code} value={l.code} disabled={!l.isPublished}>{l.code} · {l.title}{l.isPublished ? '' : ' (draft)'}</option>)}
    </select>
  );
  const actSelect = (code: string, value: number, onChange: (v: number) => void) => (
    <select className="input" value={value} onChange={e => onChange(Number(e.target.value))} aria-label="Activity" style={{ width: 200 }}>
      {(acts(code).length ? acts(code) : [{ idx: 5, title: 'Proof' }]).map(a => <option key={a.idx} value={a.idx}>{a.idx} · {a.title}</option>)}
    </select>
  );

  return (
    <div className="stack gap-16">
      <section className="card card-pad stack gap-8">
        <p className="small">Cohort: <b>{cohort.name}</b> · {publishedAt ? <span className="badge badge-success">Published</span> : <span className="badge badge-neutral">Draft · staff only</span>} · <Link className="link" href={`/hackathons/${slug}`}>Learner view →</Link></p>
        <label className="row gap-8 small"><input type="checkbox" checked={open} onChange={e => setAudience(e.target.checked ? 'everyone' : 'cohort')} /><span><b>Open to everyone in this institution</b> (no course needed). Everyone can see and join it; on publishing, each member gets a hello invitation. Save to apply.</span></label>
        {!open && !cohort.hasCourse && <p className="small" role="alert">This cohort has no course yet. Give it one in Settings → Cohorts so weekly tasks can use its activities.</p>}
        {problems.length > 0 && <div className="small" role="status"><b>Before publishing:</b><ul className="checklist">{problems.map(p => <li key={p}>{p}</li>)}</ul></div>}
      </section>

      <section className="card card-pad stack gap-12" aria-labelledby="sched">
        <h2 className="h3" id="sched">Schedule (IST)</h2>
        <div className="row gap-12 wrap">
          <label className="stack gap-4"><span className="bold">Week 1 starts (a Sunday)</span><input className="input" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></label>
          <label className="stack gap-4"><span className="bold">Weeks</span>
            <select className="input" value={weeks} onChange={e => setWeeks(Number(e.target.value))}>{[6, 5, 4, 3, 2].map(n => <option key={n} value={n}>{n}{n === 6 ? ' (default)' : ''}</option>)}</select></label>
          <label className="stack gap-4"><span className="bold">Weekly unlock</span><input className="input" type="time" value={unlockTime} onChange={e => setUnlockTime(e.target.value)} /></label>
          <label className="stack gap-4"><span className="bold">Live class</span><input className="input" type="time" value={liveTime} onChange={e => setLiveTime(e.target.value)} /></label>
        </div>
        <label className="stack gap-4"><span className="bold">Live class link (optional)</span><input className="input" value={liveLink} onChange={e => setLiveLink(e.target.value)} placeholder="https://" maxLength={500} /></label>
      </section>

      <section className="card card-pad stack gap-12" aria-labelledby="tasks">
        <h2 className="h3" id="tasks">Weekly tasks</h2>
        <div className="row gap-12 wrap" style={{ alignItems: 'flex-end' }}>
          <label className="stack gap-4"><span className="bold">Week 0 first-win activity</span>{levelSelect(w0Level, setW0Level, true)}</label>
          {w0Level && actSelect(w0Level, w0Act, setW0Act)}
        </div>
        {tasks.slice(0, weeks).map((t, i) => (
          <fieldset key={t.week} className="stack gap-8" style={{ border: '1px solid var(--line, #e5e7eb)', borderRadius: 10, padding: 12 }}>
            <legend className="bold">Week {t.week}</legend>
            <div className="row gap-8 wrap">
              <input className="input" style={{ flex: 1, minWidth: 220 }} value={t.title} onChange={e => setTask(i, { title: e.target.value })} placeholder="Task title" maxLength={120} aria-label={`Week ${t.week} task title`} />
              {!open && levelSelect(t.levelCode, v => setTask(i, { levelCode: v, activityIdx: 5 }))}
              {!open && actSelect(t.levelCode, t.activityIdx, v => setTask(i, { activityIdx: v }))}
            </div>
            <textarea className="input" rows={2} value={t.brief} onChange={e => setTask(i, { brief: e.target.value })} placeholder="What to build and what to hand in" maxLength={4000} aria-label={`Week ${t.week} brief`} />
            <div className="row gap-8 wrap small">
              <label className="row gap-4">Due date <input className="input" type="date" value={t.dueDate} onChange={e => setTask(i, { dueDate: e.target.value })} /></label>
              <input className="input" type="time" value={t.dueTime} onChange={e => setTask(i, { dueTime: e.target.value })} aria-label="Due time" />
              <input className="input" style={{ flex: 1, minWidth: 200 }} value={t.recordingUrl} onChange={e => setTask(i, { recordingUrl: e.target.value })} placeholder="Live class recording https:// (optional)" aria-label={`Week ${t.week} recording`} />
            </div>
            <span className="muted xs">Leave the due date empty for the default: next Sunday 6:59 PM IST.</span>
          </fieldset>
        ))}
      </section>

      <section className="card card-pad stack gap-12" aria-labelledby="helpT">
        <div className="row between"><h2 className="h3" id="helpT">Help sessions (optional)</h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setHelp(h => [...h, { week: 1, date: '', start: '20:00', end: '21:00', link: '', recordingUrl: '' }])}>Add help session</button></div>
        {help.length === 0 && <p className="muted small">None. Thursday help sessions are optional and never block a task.</p>}
        {help.map((h, i) => (
          <div key={i} className="row gap-8 wrap small" style={{ alignItems: 'center' }}>
            <select className="input" value={h.week} onChange={e => setHelpRow(i, { week: Number(e.target.value) })} aria-label="Week">{Array.from({ length: weeks + 1 }, (_, w) => <option key={w} value={w}>Week {w}</option>)}</select>
            <input className="input" type="date" value={h.date} onChange={e => setHelpRow(i, { date: e.target.value })} aria-label="Date" />
            <input className="input" type="time" value={h.start} onChange={e => setHelpRow(i, { start: e.target.value })} aria-label="Start" />
            <input className="input" type="time" value={h.end} onChange={e => setHelpRow(i, { end: e.target.value })} aria-label="End" />
            <input className="input" value={h.link} onChange={e => setHelpRow(i, { link: e.target.value })} placeholder="Join link https://" aria-label="Join link" />
            <input className="input" value={h.recordingUrl} onChange={e => setHelpRow(i, { recordingUrl: e.target.value })} placeholder="Recording https://" aria-label="Recording link" />
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setHelp(hs => hs.filter((_, k) => k !== i))}>Remove</button>
          </div>
        ))}
      </section>

      <section className="card card-pad stack gap-8" aria-labelledby="demoT">
        <h2 className="h3" id="demoT">Demo Day</h2>
        <div className="row gap-12 wrap small">
          <label className="row gap-4">Date <input className="input" type="date" value={demoDate} onChange={e => setDemoDate(e.target.value)} /></label>
          <label className="row gap-4">Time <input className="input" type="time" value={demoTime} onChange={e => setDemoTime(e.target.value)} /></label>
        </div>
        <span className="muted xs">Leave empty for the default: the Sunday after the last week, 7:30 PM IST. Teams, entries and judging use this hackathon&apos;s existing flow.</span>
      </section>

      <section className="card card-pad stack gap-8" aria-labelledby="prevT">
        <h2 className="h3" id="prevT">Preview</h2>
        {preview.error && <p className="small" role="alert">{preview.error}</p>}
        {preview.s && <table className="table small"><thead><tr><th>Week</th><th>Task</th><th>Opens</th><th>Live class</th><th>Due</th></tr></thead><tbody>
          {preview.s.weeks.map(w => <tr key={w.week}><td>{w.week === 0 ? '0 (unranked)' : w.week}</td><td>{w.week === 0 ? (w.task ? `First win · ${w.task.levelCode} activity ${w.task.activityIdx}` : 'First-win checklist') : w.task ? (open ? `${w.task.title} · done when the Level's activities are done` : `${w.task.title} · ${w.task.levelCode} activity ${w.task.activityIdx}`) : '—'}</td><td>{w.opensLabel}</td><td>{w.live?.label ?? '—'}</td><td>{w.dueLabel}</td></tr>)}
          <tr><td>Demo</td><td>Demo Day</td><td colSpan={3}>{preview.s.demoDay.label}</td></tr>
        </tbody></table>}
        {preview.problems.length > 0 && <ul className="checklist small">{preview.problems.map(p => <li key={p}>{p}</li>)}</ul>}
      </section>

      <div className="row gap-12 wrap" style={{ alignItems: 'center' }}>
        <button className="btn btn-outline" type="button" disabled={busy || !!preview.error} onClick={() => run('save')}>{busy ? 'Saving…' : 'Save draft'}</button>
        <button className="btn btn-primary" type="button" disabled={busy || !!preview.error || preview.problems.length > 0 || !!publishedAt} onClick={() => run('publish')}>{publishedAt ? 'Published' : 'Publish'}</button>
        {msg && <span className="small" role={msg.err ? 'alert' : 'status'} style={msg.err ? { color: '#b42318' } : undefined}>{msg.text}{msg.fields && <ul className="checklist">{msg.fields.map(f => <li key={f}>{f}</li>)}</ul>}</span>}
      </div>
    </div>
  );
}

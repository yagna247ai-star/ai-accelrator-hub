'use client';
/** Staff path editor (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md §6): invite participants, apply a template, edit each Level
 * and its activities (cards as text), see every problem with its place, save, and preview as a learner. */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { api, ApiError } from '@/lib/client/api';
import { cardsToText, checkPath, parseCards, toTemplateFile, templateFileName, type SeasonPath, type PathLevel, type PathActivity, type TemplateTask } from '@/lib/domain/seasonPathCore';

type Editor = {
  path: SeasonPath | null; weeks: number; hasSeason: boolean; progress: number; learners: number;
  templates: { id: string | null; code: string; name: string; description: string; own: boolean }[];
  tasks: TemplateTask[];
  invite: { cohort: string; code: string | null; joinLink: string | null; seasonLink: string } | null;
};
type ActDraft = Omit<PathActivity, 'stages' | 'youLeaveWith' | 'flow'> & { cardsText: string; leaveText: string; flowText: string };
// Steps are edited as JSON (HACKATHON_SEASON_PROJECT_SPEC §7): the full path check lists any problem by Level, activity and step.
const parseFlow = (t: string): { flow: unknown[]; error: string | null } => { if (!t.trim()) return { flow: [], error: null }; try { const v = JSON.parse(t); return Array.isArray(v) ? { flow: v, error: null } : { flow: [], error: 'Steps must be a JSON list of stages.' }; } catch (e) { return { flow: [], error: `Steps JSON: ${e instanceof Error ? e.message : 'cannot be read'}` }; } };
type LevelDraft = Omit<PathLevel, 'activities' | 'words' | 'getReady' | 'agenda'> & { wordsText: string; readyText: string; agendaText: string; activities: ActDraft[] };

const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean);
const split = (s: string, sep: string) => { const i = s.indexOf(sep); return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + sep.length).trim()]; };

const toDraft = (l: PathLevel): LevelDraft => ({
  week: l.week, title: l.title, subtitle: l.subtitle, classHours: l.classHours,
  wordsText: l.words.map(w => `${w.term}: ${w.meaning}`).join('\n'),
  readyText: l.getReady.map(g => (g.why ? `${g.item} | ${g.why}` : g.item)).join('\n'),
  agendaText: l.agenda.map(a => `${a.title} | ${a.minutes}`).join('\n'),
  activities: l.activities.map(({ stages, youLeaveWith, flow, ...a }) => ({ ...a, cardsText: cardsToText(stages), leaveText: youLeaveWith.join('\n'), flowText: flow.length ? JSON.stringify(flow, null, 2) : '' })),
});
const fromDraft = (d: LevelDraft) => ({
  week: d.week, title: d.title, subtitle: d.subtitle, classHours: Number(d.classHours) || 0,
  words: lines(d.wordsText).map(x => { const [term, meaning] = split(x, ':'); return { term, meaning }; }),
  getReady: lines(d.readyText).map(x => { const [item, why] = split(x, '|'); return why ? { item, why } : { item }; }),
  agenda: lines(d.agendaText).map(x => { const [title, m] = split(x, '|'); return { title, minutes: Number(m) || 0 }; }),
  activities: d.activities.map(({ cardsText, leaveText, flowText, ...a }) => ({ ...a, youLeaveWith: lines(leaveText), stages: a.kind === 'cards' ? parseCards(cardsText).stages : [], flow: a.kind === 'steps' ? parseFlow(flowText).flow : [] })),
});

function Copy({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="btn btn-outline btn-sm" onClick={() => { navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1500); }); }}>{ok ? 'Copied' : 'Copy'}</button>;
}

export function SeasonPathEditor({ hackathonId, slug, e }: { hackathonId: string; slug: string; e: Editor }) {
  const [tpl, setTpl] = useState(e.templates[0]?.code ?? '');
  const [name, setName] = useState(e.path?.name ?? '');
  const [levels, setLevels] = useState<LevelDraft[]>(() => (e.path?.levels ?? []).map(toDraft));
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err: boolean; list?: string[] } | null>(null);
  const [tName, setTName] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [paste, setPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string; description: string } | null>(null);

  const built = useMemo(() => ({ template: e.path?.template ?? 'custom-path-v1', name, levels: levels.map(fromDraft) }), [levels, name, e.path?.template]);
  const problems = useMemo(() => {
    const out: string[] = [];
    levels.forEach(l => l.activities.forEach((a, i) => { if (a.kind === 'steps') { const f = parseFlow(a.flowText); if (f.error) out.push(`Level ${l.week} · Activity ${i + 1}: ${f.error}`); } if (a.kind === 'cards') for (const p of parseCards(a.cardsText).problems) out.push(`Level ${l.week} · Activity ${i + 1} · cards line ${p.line}: ${p.message}`); }));
    if (!levels.length) return out;
    return [...out, ...checkPath(built, e.weeks).problems.map(p => `${p.where}: ${p.message}`)];
  }, [built, levels, e.weeks]);

  const lv = levels[at];
  const setLv = (patch: Partial<LevelDraft>) => setLevels(ls => ls.map((l, k) => (k === at ? { ...l, ...patch } : l)));
  const setAct = (i: number, patch: Partial<ActDraft>) => setLv({ activities: lv.activities.map((a, k) => (k === i ? { ...a, ...patch } : a)) });
  const addAct = () => setLv({ activities: [...lv.activities, { key: `activity-${lv.activities.length + 1}`, title: 'New activity', kind: 'cards', minutes: 15, points: 20, purpose: '', whatYouDo: 'Read each card and tap the gold button.', youGet: '', leaveText: '', flowText: '', whereYouAre: '', nextUp: '', cardsText: '## Learn\n\n### First card\nReplace this text.' }] });
  const moveAct = (i: number, d: -1 | 1) => { const a = [...lv.activities]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setLv({ activities: a }); };

  async function send(body: unknown, done: string, reload = false) {
    setBusy(true); setMsg(null);
    try {
      await api(`/api/v1/hackathons/${hackathonId}/season/path`, { method: 'PUT', body });
      setMsg({ text: done, err: false });
      if (reload) window.location.reload();
    } catch (x) {
      const a = x as ApiError;
      setMsg({ text: a.message, err: true, list: a.details ? Object.values(a.details) : undefined });
    } finally { setBusy(false); }
  }

  async function call(url: string, method: string, body: unknown, done: string) {
    setBusy(true); setMsg(null);
    try { await api(url, { method, body }); setMsg({ text: done, err: false }); window.location.reload(); }
    catch (x) { const a = x as ApiError; setMsg({ text: a.message, err: true, list: a.details ? Object.values(a.details) : undefined }); }
    finally { setBusy(false); }
  }
  function exportFile() {
    if (!e.path) return;
    const name = e.path.name || e.templates.find(t => t.code === e.path!.template)?.name || 'Season';
    const blob = new Blob([JSON.stringify(toTemplateFile({ name, description: '', path: e.path, tasks: e.tasks }), null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = templateFileName(name); a.click(); URL.revokeObjectURL(a.href);
  }
  async function importText(text: string) {
    if (e.path && !window.confirm('Replace the current path with the imported template?')) return;
    await send({ import: text }, 'Template imported.', true);
  }
  const builtIn = e.templates.filter(t => !t.own);
  const own = e.templates.filter(t => t.own);

  return (
    <div className="stack gap-16">
      {e.invite && (
        <section className="card card-pad stack gap-8" aria-labelledby="inviteT">
          <h2 className="h3" id="inviteT">Invite participants</h2>
          <p className="small">Everyone in the cohort <b>{e.invite.cohort}</b> takes part ({e.learners} enrolled now). New people join the cohort with its code; people already on the platform can be invited by email or moved into the cohort.</p>
          {e.invite.code ? <>
            <div className="row gap-8 wrap" style={{ alignItems: 'center' }}><span className="small bold">Join code</span><code className="badge badge-gold" style={{ fontSize: 14 }}>{e.invite.code}</code><Copy text={e.invite.code} /></div>
            {e.invite.joinLink && <div className="row gap-8 wrap" style={{ alignItems: 'center' }}><span className="small bold">Sign-up link</span><input className="input" readOnly value={e.invite.joinLink} style={{ flex: 1, minWidth: 260 }} aria-label="Sign-up link" /><Copy text={e.invite.joinLink} /></div>}
          </> : <p className="small" role="alert">This cohort has no join code. Create one in Settings → Cohorts.</p>}
          <div className="row gap-8 wrap" style={{ alignItems: 'center' }}><span className="small bold">Season link</span><input className="input" readOnly value={e.invite.seasonLink} style={{ flex: 1, minWidth: 260 }} aria-label="Season link" /><Copy text={e.invite.seasonLink} /></div>
          <p className="small"><Link className="link" href="/settings/people">Invite by email or add a class list (Settings → People) →</Link> · <Link className="link" href="/settings/cohorts">Cohorts →</Link></p>
          <span className="muted xs">Learners see the season once it is published and they are in this cohort.</span>
        </section>
      )}

      <section className="card card-pad stack gap-8" aria-labelledby="tplT">
        <h2 className="h3" id="tplT">Season path template</h2>
        <p className="small">The path is what learners open each week: Levels, short activities with cards, a Get ready list, class info and the build task. {e.path ? <>Current: <b>{e.path.template}</b>, {e.path.levels.length} Levels.</> : 'No path yet: learners see the plain week list.'}</p>
        <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
          <select className="input" value={tpl} onChange={x => setTpl(x.target.value)} aria-label="Template">
            <optgroup label="Built-in">{builtIn.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}</optgroup>
            {own.length > 0 && <optgroup label="Your institution">{own.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}</optgroup>}
          </select>
          <button type="button" className="btn btn-gold btn-sm" disabled={busy || e.progress > 0} onClick={() => { if (!e.path || window.confirm('Replace the current path with this template?')) void send({ template: tpl }, 'Template applied.', true); }}>{e.path ? 'Replace with template' : 'Apply template'}</button>
        </div>
        <span className="muted xs">{e.templates.find(t => t.code === tpl)?.description} Weeks with no build task get the template&apos;s task. {e.progress > 0 ? `Learners have started (${e.progress} activity records), so a template can no longer replace the path; edit the Levels below.` : ''}</span>
        <div className="row gap-8 wrap" style={{ alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <button type="button" className="btn btn-outline btn-sm" disabled={!e.path} onClick={exportFile} title="Downloads the saved path and weekly tasks as a .json file">Export template (.json)</button>
          <label className="btn btn-outline btn-sm" style={{ cursor: e.progress > 0 ? 'not-allowed' : 'pointer', opacity: e.progress > 0 ? 0.55 : 1 }}>Import template (.json)
            <input type="file" accept=".json,application/json" hidden disabled={busy || e.progress > 0} onChange={async x => { const f = x.target.files?.[0]; x.target.value = ''; if (f) await importText(await f.text()); }} /></label>
          <button type="button" className="link small" onClick={() => setShowPaste(v => !v)} disabled={e.progress > 0}>{showPaste ? 'Hide paste box' : 'or paste the file text'}</button>
        </div>
        {showPaste && <div className="stack gap-4"><textarea className="input" rows={5} style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }} value={paste} onChange={x => setPaste(x.target.value)} placeholder='{"format": "aihub-season-template", ...}' aria-label="Template file text" />
          <button type="button" className="btn btn-outline btn-sm" style={{ justifySelf: 'start' }} disabled={busy || !paste.trim()} onClick={() => importText(paste)}>Import pasted template</button></div>}
        <div className="stack gap-4" style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <span className="small bold">Save as your own template</span>
          <span className="muted xs">Saves this season&apos;s saved path and weekly tasks for your institution. It then appears under &quot;Your institution&quot; above for every admin. Save the path first if you changed it.</span>
          <div className="row gap-8 wrap">
            <input className="input" style={{ flex: 1, minWidth: 180 }} value={tName} onChange={x => setTName(x.target.value)} maxLength={80} placeholder="Template name, e.g. SLN Data Season v2" aria-label="Template name" />
            <input className="input" style={{ flex: 2, minWidth: 220 }} value={tDesc} onChange={x => setTDesc(x.target.value)} maxLength={400} placeholder="Short description (optional)" aria-label="Template description" />
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || !e.path || !tName.trim()} onClick={() => call(`/api/v1/hackathons/${hackathonId}/season/templates`, 'POST', { name: tName, description: tDesc }, 'Saved as a template.')}>Save as template</button>
          </div>
        </div>
        {own.length > 0 && <div className="stack gap-4" style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
          <span className="small bold">Your institution&apos;s templates ({own.length})</span>
          <ul className="checklist small">{own.map(t => <li key={t.id}>
            {renaming?.id === t.id
              ? <span className="row gap-4 wrap"><input className="input" value={renaming.name} onChange={x => setRenaming({ ...renaming, name: x.target.value })} maxLength={80} aria-label="New name" />
                  <input className="input" value={renaming.description} onChange={x => setRenaming({ ...renaming, description: x.target.value })} maxLength={400} aria-label="New description" />
                  <button type="button" className="btn btn-outline btn-sm" disabled={busy || !renaming.name.trim()} onClick={() => call(`/api/v1/season-templates/${t.id}`, 'PATCH', { name: renaming.name, description: renaming.description }, 'Template renamed.')}>Save</button>
                  <button type="button" className="link small" onClick={() => setRenaming(null)}>Cancel</button></span>
              : <><b>{t.name}</b>{t.description ? <span className="muted"> · {t.description}</span> : null}{' '}
                  <button type="button" className="link small" onClick={() => setRenaming({ id: t.id!, name: t.name, description: t.description })}>Rename</button>{' · '}
                  <button type="button" className="link small" disabled={busy} onClick={() => { if (window.confirm(`Delete the template "${t.name}"? Seasons already made from it keep their path.`)) void call(`/api/v1/season-templates/${t.id}`, 'DELETE', undefined, 'Template deleted.'); }}>Delete</button></>}
          </li>)}</ul>
        </div>}
      </section>

      {lv && (
        <section className="card card-pad stack gap-12" aria-labelledby="lvT">
          <div className="row between wrap gap-8"><h2 className="h3" id="lvT">Levels</h2>
            <label className="row gap-4 small">Season name on chips <input className="input" value={name} onChange={x => setName(x.target.value)} maxLength={60} placeholder="e.g. SLN Data Season" /></label></div>
          <div className="sp-stages" role="tablist">{levels.map((l, k) => <button key={l.week} type="button" className="sp-stage" aria-pressed={k === at} onClick={() => setAt(k)}>Level {l.week}</button>)}</div>
          <div className="row gap-8 wrap">
            <input className="input" style={{ flex: 2, minWidth: 240 }} value={lv.title} onChange={x => setLv({ title: x.target.value })} maxLength={120} aria-label="Level title" placeholder="Level title" />
            <label className="row gap-4 small">Class hours <input className="input" type="number" min={0} max={8} step={0.5} style={{ width: 80 }} value={lv.classHours} onChange={x => setLv({ classHours: Number(x.target.value) })} /></label>
          </div>
          <input className="input" value={lv.subtitle} onChange={x => setLv({ subtitle: x.target.value })} maxLength={300} aria-label="Level subtitle" placeholder="One line under the title" />
          <div className="row gap-8 wrap">
            <label className="stack gap-4" style={{ flex: 1, minWidth: 220 }}><span className="bold small">Words you will see <span className="muted">(term: meaning, one per line)</span></span><textarea className="input" rows={5} value={lv.wordsText} onChange={x => setLv({ wordsText: x.target.value })} /></label>
            <label className="stack gap-4" style={{ flex: 1, minWidth: 220 }}><span className="bold small">Get ready <span className="muted">(item | why, one per line)</span></span><textarea className="input" rows={5} value={lv.readyText} onChange={x => setLv({ readyText: x.target.value })} /></label>
            <label className="stack gap-4" style={{ flex: 1, minWidth: 220 }}><span className="bold small">Class agenda <span className="muted">(title | minutes)</span></span><textarea className="input" rows={5} value={lv.agendaText} onChange={x => setLv({ agendaText: x.target.value })} /></label>
          </div>

          <h3 className="bold">Activities</h3>
          {lv.activities.map((a, i) => (
            <fieldset key={i} className="stack gap-8" style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12 }}>
              <legend className="bold small">Activity {i + 1}</legend>
              <div className="row gap-8 wrap">
                <input className="input" style={{ flex: 2, minWidth: 200 }} value={a.title} onChange={x => setAct(i, { title: x.target.value })} aria-label="Activity title" maxLength={120} />
                <input className="input" style={{ width: 150 }} value={a.key} onChange={x => setAct(i, { key: x.target.value.toLowerCase() })} aria-label="Activity key" title="Short id, lowercase letters, numbers and dashes" />
                <select className="input" value={a.kind} onChange={x => setAct(i, { kind: x.target.value as 'cards' | 'task' | 'steps' })} aria-label="Kind"><option value="cards">Cards</option><option value="steps">Steps (do it, with proof)</option><option value="task">Build task (the week&apos;s task)</option></select>
                <label className="row gap-4 small">Min <input className="input" type="number" min={1} max={240} style={{ width: 70 }} value={a.minutes} onChange={x => setAct(i, { minutes: Number(x.target.value) })} /></label>
                {a.kind !== 'task' && <label className="row gap-4 small">Points <input className="input" type="number" min={0} max={100} style={{ width: 70 }} value={a.points} onChange={x => setAct(i, { points: Number(x.target.value) })} /></label>}
              </div>
              <input className="input" value={a.purpose} onChange={x => setAct(i, { purpose: x.target.value })} maxLength={800} placeholder="What this activity is for" aria-label="Purpose" />
              <div className="row gap-8 wrap">
                <input className="input" style={{ flex: 1, minWidth: 200 }} value={a.youGet} onChange={x => setAct(i, { youGet: x.target.value })} maxLength={200} placeholder="You get: … (shown on the timeline)" aria-label="You get" />
                <input className="input" style={{ flex: 1, minWidth: 200 }} value={a.whatYouDo} onChange={x => setAct(i, { whatYouDo: x.target.value })} maxLength={400} placeholder="What you do here" aria-label="What you do here" />
              </div>
              <label className="stack gap-4"><span className="small bold">You leave with <span className="muted">(one per line)</span></span><textarea className="input" rows={2} value={a.leaveText} onChange={x => setAct(i, { leaveText: x.target.value })} /></label>
              {a.kind === 'steps' && <div className="row gap-8 wrap">
                <input className="input" style={{ flex: 1, minWidth: 200 }} value={a.whereYouAre ?? ''} onChange={x => setAct(i, { whereYouAre: x.target.value })} maxLength={600} placeholder="Where you are (top of the page)" aria-label="Where you are" />
                <input className="input" style={{ flex: 1, minWidth: 200 }} value={a.nextUp ?? ''} onChange={x => setAct(i, { nextUp: x.target.value })} maxLength={300} placeholder="Next up (bottom of the page)" aria-label="Next up" />
              </div>}
              {a.kind === 'steps'
                ? <label className="stack gap-4"><span className="small bold">Steps <span className="muted">(JSON: stages of steps; kinds read, do, prompt, check, ask, generate, proof; use {'{{niche}}'} and other values)</span></span><textarea className="input" rows={14} style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }} value={a.flowText} onChange={x => setAct(i, { flowText: x.target.value })} /></label>
                : a.kind === 'cards'
                ? <label className="stack gap-4"><span className="small bold">Cards <span className="muted">(## Stage, ### Card title, text, optional &quot;What it is: …&quot;)</span></span><textarea className="input" rows={10} style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }} value={a.cardsText} onChange={x => setAct(i, { cardsText: x.target.value })} /></label>
                : <span className="muted xs">Links to this week&apos;s build task (set below under Weekly tasks). Its points come from the review, as usual.</span>}
              <div className="row gap-8"><button type="button" className="btn btn-outline btn-sm" onClick={() => moveAct(i, -1)} disabled={i === 0}>↑</button><button type="button" className="btn btn-outline btn-sm" onClick={() => moveAct(i, 1)} disabled={i === lv.activities.length - 1}>↓</button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setLv({ activities: lv.activities.filter((_, k) => k !== i) })} disabled={lv.activities.length === 1}>Remove</button></div>
            </fieldset>
          ))}
          <button type="button" className="btn btn-outline btn-sm" onClick={addAct} style={{ justifySelf: 'start' }}>Add activity</button>

          {problems.length > 0 && <div className="small" role="status"><b>Fix before saving ({problems.length}):</b><ul className="checklist">{problems.slice(0, 30).map(p => <li key={p}>{p}</li>)}</ul></div>}
          <div className="row gap-12 wrap" style={{ alignItems: 'center' }}>
            <button type="button" className="btn btn-primary" disabled={busy || problems.length > 0} onClick={() => send({ path: built }, 'Path saved.')}>{busy ? 'Saving…' : 'Save path'}</button>
            <Link className="link small" href={`/hackathons/${slug}?level=${lv.week}`} target="_blank">Preview Level {lv.week} as a learner →</Link>
          </div>
        </section>
      )}
      {msg && <p className="small" role={msg.err ? 'alert' : 'status'} style={msg.err ? { color: 'var(--danger)' } : undefined}>{msg.text}{msg.list && <ul className="checklist">{msg.list.map(f => <li key={f}>{f}</li>)}</ul>}</p>}
    </div>
  );
}

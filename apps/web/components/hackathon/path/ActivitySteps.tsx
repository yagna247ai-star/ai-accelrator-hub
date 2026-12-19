'use client';
/**
 * A steps activity (docs/HACKATHON_SEASON_PROJECT_SPEC.md §2): the session-post layout. "Where you are", stage tabs with
 * counts, "Step X of Y · Stage", "From your earlier work", one step to do (read, do, prompt, check, ask, generate, proof),
 * a takeaway, Action items, Compare with the reference, Next up.
 */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { useT } from '@/components/i18n/I18nProvider';
import type { activityView } from '@/lib/domain/seasonPath';
import { NICHE_EXAMPLES, NICHE_FIRST, MORE_NICHES_PROMPT, nicheExample, workedOutputs } from '@/lib/domain/nicheExamples';
import { EXAMPLE_VALUES, fillShown, PROOF_AI_CHARS } from '@/lib/domain/seasonPathCore';

type View = Awaited<ReturnType<typeof activityView>>;
type Step = NonNullable<View['steps']>['items'][number];
type Proof = { passed: boolean; score: number | null; summary: string; fixes: string[]; checkedBy: string; triesLeft: number; seen?: number[]; complete?: boolean; awarded?: number };
type Done = { seen: number[]; complete: boolean; awarded: number; values?: Record<string, string> };

const AIS = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
  { name: 'Claude', url: 'https://claude.ai/new' },
];

export function ActivitySteps({ v }: { v: View }) {
  const t = useT();
  const router = useRouter();
  const steps = v.steps!.items;
  const total = steps.length;
  const [seen, setSeen] = useState<number[]>(v.seen);
  const [at, setAt] = useState(v.completed ? 0 : v.start);
  const [done, setDone] = useState(v.completed);
  const [awarded, setAwarded] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [values, setValues] = useState<Record<string, string>>(v.steps!.values);
  const base = `/api/v1/hackathons/${v.hackathon.id}/season`;
  const step = steps[at];
  const where = { level: v.level.week, key: v.activity.key };

  function after(r: Done, stay = false) {
    setSeen(r.seen);
    if (r.values) setValues(r.values);
    if (r.complete) { setDone(true); if (r.awarded) setAwarded(r.awarded); }
    const next = steps.findIndex(s => !r.seen.includes(s.index));
    if (next >= 0 && !stay) setAt(next);
    router.refresh();
  }

  async function call<T>(path: string, payload: Record<string, unknown>): Promise<T | null> {
    setBusy(true); setErr('');
    // AI checks answer within 20 s on the server (AC-15); give them room so a slow network still gets the result.
    try { return await api<T>(`${base}/${path}`, { method: 'POST', body: { ...where, ...payload }, ...(path === 'proof' || path === 'generate' ? { timeoutMs: 45_000 } : {}) }); }
    catch (e) { setErr(e instanceof ApiError ? e.message : t('Could not save. Try again.')); return null; }
    finally { setBusy(false); }
  }

  async function reset() {
    const r = await call<{ ok: true }>('reset', {});
    if (r) { setSeen([]); setDone(false); setAwarded(0); setAt(0); router.refresh(); }
  }

  const doneCount = seen.filter(x => x < total).length;
  const actionItems = steps.filter(s => s.kind === 'do' || s.kind === 'proof');

  return (
    <div className="sp">
      <Link className="link small sp-noprint" href={v.level.href}>← {v.level.week === 0 ? t('Week 0') : `${t('Level')} ${v.level.week}`} · <Tv v={v.level.title} /></Link>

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
        <button type="button" className="btn btn-outline btn-sm sp-noprint" disabled={busy || doneCount === 0} onClick={reset}><Tr>Reset</Tr></button>
      </section>

      {v.state === 'locked' && <p className="small" role="status">🔒 <Tr>This Level is not open yet. You are previewing it as staff; no points are given.</Tr></p>}

      {v.activity.whereYouAre && <p className="sp-where small"><b><Tr>Where you are:</Tr></b> <Tv v={v.activity.whereYouAre} /></p>}

      <div className="sp-grid">
        <div style={{ display: 'grid', gap: 14 }}>
          <div className="sp-stages sp-noprint" role="group" aria-label={t('Stages')}>
            {v.stages.map((s, si) => {
              const r = steps.filter(c => c.stage === si && seen.includes(c.index)).length;
              return <button key={si} type="button" className="sp-stage" aria-pressed={si === step?.stage} onClick={() => setAt(s.first)}><Tv v={s.name} /> {r}/{s.total}</button>;
            })}
          </div>

          {step && (
            <article className="sp-card" aria-live="polite">
              <div className="sp-pips" aria-hidden>{steps.map(c => <i key={c.index} data-on={seen.includes(c.index)} data-here={c.index === at} />)}</div>
              <p className="xs muted" style={{ margin: 0, letterSpacing: '.04em' }}>{t('STEP')} {at + 1} {t('OF')} {total} · <Tv v={step.stageName.toUpperCase()} /></p>
              <h2><Tv v={step.title} /></h2>

              {step.fromEarlier.length > 0 && (
                <div className="sp-earlier">
                  <b className="xs"><Tr>From your earlier work</Tr></b>
                  <ul>{step.fromEarlier.map(f => <li key={f.key}><span className="xs muted">{f.key.replace(/_/g, ' ')}</span> <Tv v={f.value} /></li>)}</ul>
                </div>
              )}

              {step.body && <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}><Tv v={step.body} /></p>}
              {step.code && <pre className="sp-code"><code>{step.code}</code></pre>}

              <StepBody s={step} busy={busy} values={values} call={call} after={after} seen={seen} />

              {step.takeaway && <p className="sp-takeaway"><b><Tr>Takeaway:</Tr></b> <Tv v={step.takeaway} /></p>}

              <div className="row gap-8 wrap sp-noprint" style={{ alignItems: 'center' }}>
                <button type="button" className="btn btn-outline btn-sm" disabled={at === 0} onClick={() => setAt(at - 1)}>← <Tr>Back</Tr></button>
                {seen.includes(at) && <button type="button" className="btn btn-outline btn-sm" disabled={at >= total - 1} onClick={() => setAt(at + 1)}><Tr>Next step</Tr> →</button>}
                <span className="small muted">{doneCount}/{total} {t('steps done')}</span>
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

          {v.activity.nextUp && <p className="sp-next small"><b><Tr>Next up:</Tr></b> <Tv v={v.activity.nextUp} /></p>}
        </div>

        <aside className="sp-side">
          {actionItems.length > 0 && (
            <section className="sp-leave" aria-labelledby="sp-actions"><h2 id="sp-actions"><Tr>Action items</Tr></h2>
              <ul className="sp-actions">{actionItems.map(s => (
                <li key={s.index}><button type="button" className="link" onClick={() => setAt(s.index)}>{seen.includes(s.index) ? '✅' : '⬜'} <Tv v={s.title} /></button></li>
              ))}</ul>
            </section>
          )}
          {v.activity.youLeaveWith.length > 0 && (
            <section className="sp-leave" aria-labelledby="sp-leave"><h2 id="sp-leave"><Tr>You leave with</Tr></h2>
              <ul>{v.activity.youLeaveWith.map(x => <li key={x}><Tv v={x} /></li>)}</ul>
            </section>
          )}
          {v.activity.referenceUrl && (
            <section className="sp-leave"><h2><Tr>Compare with the reference</Tr></h2>
              <p className="small"><a className="link" href={v.activity.referenceUrl} target="_blank" rel="noreferrer"><Tr>Open the reference solution</Tr> ↗</a></p>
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

type Call = <T>(path: string, payload: Record<string, unknown>) => Promise<T | null>;
type After = (r: Done, stay?: boolean) => void;

function StepBody({ s, busy, values, call, after, seen }: { s: Step; busy: boolean; values: Record<string, string>; call: Call; after: After; seen: number[] }) {
  const t = useT();
  const isDone = seen.includes(s.index);
  const doneBtn = (label: string, extra: Record<string, unknown> = {}, disabled = false) => isDone
    ? <p className="small" role="status">✅ <Tr>Done</Tr></p>
    : <button type="button" className="btn btn-gold" disabled={busy || disabled} onClick={async () => { const r = await call<Done>('cards', { card: s.index, ...extra }); if (r) after(r); }}>{busy ? t('Saving…') : label}</button>;

  if (s.kind === 'read') return doneBtn(t('Got it'));
  if (s.kind === 'do') return (
    <div style={{ display: 'grid', gap: 10 }}>
      {s.link && <a className="btn btn-primary" href={s.link.url} target="_blank" rel="noreferrer" style={{ justifySelf: 'start' }}><Tv v={s.link.label} /> ↗</a>}
      {s.instructions.length > 0 && <ol className="sp-howto">{s.instructions.map((x, i) => <li key={i}><Tv v={x} /></li>)}</ol>}
      <details className="small"><summary><Tr>Screen looks different?</Tr></summary><p><Tr>Tools change their screens often. Look for the same words, or ask the AI helper on this page with a screenshot of what you see.</Tr></p></details>
      {doneBtn(t('I did this'))}
    </div>
  );
  if (s.kind === 'prompt') return <PromptStep s={s} doneBtn={doneBtn} values={values} busy={busy} call={call} after={after} />;
  if (s.kind === 'check') return <CheckStep s={s} doneBtn={doneBtn} />;
  if (s.kind === 'ask') return <AskStep s={s} busy={busy} call={call} after={after} isDone={isDone} />;
  if (s.kind === 'generate') return <GenerateStep s={s} busy={busy} values={values} call={call} after={after} isDone={isDone} />;
  if (s.kind === 'proof') return <ProofStep s={s} busy={busy} call={call} after={after} isDone={isDone} />;
  return null;
}

function PromptStep({ s, doneBtn, values, busy, call, after }: { s: Step; doneBtn: (l: string) => React.ReactNode; values: Record<string, string>; busy: boolean; call: Call; after: After }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  // docs/HACKATHON_SEASON_PROJECT_SPEC.md AC-13: with no niche yet, pick a worked micro-niche to see this prompt for it, then make it yours.
  const hasNiche = Boolean(values.niche?.trim());
  const [picked, setPicked] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const ex = !hasNiche && picked ? nicheExample(picked) : null;
  const shown = ex ? fillShown(s.promptRaw, { ...values, ...ex.values, city: values.city?.trim() || ex.city })
    : s.promptRaw ? fillShown(s.promptRaw, values) : s.prompt;
  const missing = shown.includes('[e.g. ') || shown.includes('FILL IN');
  const offerExamples = !hasNiche && (missing || ex);
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {offerExamples && (
        <div style={{ display: 'grid', gap: 6 }}>
          <p className="small" style={{ margin: 0 }}><b><Tr>See this prompt for a real niche</Tr></b> · <span className="muted"><Tr>Click one to fill the prompt.</Tr></span></p>
          <div className="row gap-8 wrap">
            {(showAll ? NICHE_EXAMPLES : NICHE_EXAMPLES.slice(0, NICHE_FIRST)).map(x => (
              <button key={x.id} type="button" className={`btn btn-sm ${picked === x.id ? 'btn-primary' : 'btn-outline'}`} aria-pressed={picked === x.id} onClick={() => { setPicked(x.id); setCopied(false); }} title={x.values.niche}><Tv v={x.label} /></button>
            ))}
            {!showAll && NICHE_EXAMPLES.length > NICHE_FIRST && <button type="button" className="btn btn-text btn-sm" onClick={() => setShowAll(true)}>{t('Show {n} more', { n: NICHE_EXAMPLES.length - NICHE_FIRST })}</button>}
          </div>
        </div>
      )}
      <pre className="sp-code sp-prompt"><code>{shown}</code></pre>
      {missing && !ex && <p className="small" role="note">⚠️ <Tr>The parts in [e.g. …] are a worked example. Pick a niche above to see the prompt for it, or finish Week 0 → Find your niche so it uses your own client, problem and data.</Tr></p>}
      {ex && (
        <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
          <button type="button" className="btn btn-gold btn-sm" disabled={busy} onClick={async () => { const r = await call<Done>('values', { step: s.index, values: { example: ex.id } }); if (r) { setPicked(null); after(r, true); } }}>{busy ? t('Saving…') : `✓ ${t('Make this my niche')}`}</button>
          <span className="xs muted"><Tr>Every prompt this season then uses it. You can still change any line in Week 0 → Find your niche.</Tr></span>
        </div>
      )}
      <div className="row gap-8 wrap">
        <button type="button" className="btn btn-outline btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(shown); setCopied(true); } catch { /* the text stays selectable */ } }}>{copied ? `✓ ${t('Copied')}` : t('Copy prompt')}</button>
        {AIS.map(a => <a key={a.name} className="btn btn-outline btn-sm" href={a.url} target="_blank" rel="noreferrer">{t('Open')} {a.name} ↗</a>)}
      </div>
      {doneBtn(t('I ran it'))}
    </div>
  );
}

function CheckStep({ s, doneBtn }: { s: Step; doneBtn: (l: string, extra?: Record<string, unknown>, disabled?: boolean) => React.ReactNode }) {
  const t = useT();
  const [ticked, setTicked] = useState<boolean[]>(s.items.map(() => false));
  const n = ticked.filter(Boolean).length;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {s.items.map((x, i) => (
        <label key={i} className="row gap-8" style={{ alignItems: 'flex-start' }}>
          <input type="checkbox" checked={ticked[i]} onChange={e => setTicked(ticked.map((v, j) => (j === i ? e.target.checked : v)))} /> <span><Tv v={x} /></span>
        </label>
      ))}
      {doneBtn(`${t('All ready')} (${n}/${s.items.length})`, { checked: n }, n !== s.items.length)}
    </div>
  );
}

function AskStep({ s, busy, call, after, isDone }: { s: Step; busy: boolean; call: Call; after: (r: Done) => void; isDone: boolean }) {
  const t = useT();
  const [form, setForm] = useState<Record<string, string>>(Object.fromEntries(s.fields.map(f => [f.key, f.value])));
  return (
    <form className="sp-ask" onSubmit={async e => { e.preventDefault(); const r = await call<Done>('values', { step: s.index, values: form }); if (r) after(r); }}>
      {s.fields.map((f, i) => (
        <label key={f.key} className="field">
          <span className="small"><b>{i + 1}.</b> <Tv v={f.label} />{!f.required && <span className="muted"> ({t('optional')})</span>}</span>
          {f.kind === 'choice' && f.options.length
            ? <div className="row gap-8 wrap">{f.options.map(o => <button key={o} type="button" className="sp-stage" aria-pressed={form[f.key] === o} onClick={() => setForm({ ...form, [f.key]: o })}><Tv v={o} /></button>)}</div>
            : f.kind === 'long'
              ? <textarea className="input" rows={3} maxLength={600} value={form[f.key] ?? ''} placeholder={f.placeholder ?? ''} onChange={e => setForm({ ...form, [f.key]: e.target.value })} />
              : <input className="input" maxLength={600} value={form[f.key] ?? ''} placeholder={f.placeholder ?? ''} onChange={e => setForm({ ...form, [f.key]: e.target.value })} />}
        </label>
      ))}
      <button className="btn btn-gold" disabled={busy}>{busy ? t('Saving…') : isDone ? t('Update my answers') : t('Save my answers')}</button>
    </form>
  );
}

function GenerateStep({ s, busy, values, call, after, isDone }: { s: Step; busy: boolean; values: Record<string, string>; call: Call; after: After; isDone: boolean }) {
  const t = useT();
  const initial = useMemo(() => Object.fromEntries(s.outputs.map(o => [o.key, values[o.key] ?? o.value ?? ''])), [s.outputs, values]);
  const [form, setForm] = useState<Record<string, string>>(initial);
  const [editing, setEditing] = useState(!s.outputs.every(o => (values[o.key] ?? '').trim()));
  const [note, setNote] = useState('');
  const has = s.outputs.every(o => (form[o.key] ?? '').trim());
  // docs/HACKATHON_SEASON_PROJECT_SPEC.md AC-12: the niche step offers worked micro-niches to start from, and a prompt to find more.
  const nicheStep = s.outputs.some(o => o.key === 'niche');
  const [showAll, setShowAll] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // AC-13: later generate steps (Level 5 offer) get a worked example built from the participant's own niche.
  const worked = nicheStep ? null : workedOutputs(s.outputs.map(o => o.key), { ...EXAMPLE_VALUES, ...Object.fromEntries(Object.entries(values).filter(([, x]) => x?.trim())) });
  const morePrompt = MORE_NICHES_PROMPT.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => values[k]?.trim() || `[your ${k}]`);
  function pickExample(id: string) {
    const ex = NICHE_EXAMPLES.find(x => x.id === id); if (!ex) return;
    const v = ex.values as Record<string, string>;
    setForm(f => ({ ...f, ...Object.fromEntries(s.outputs.filter(o => v[o.key]).map(o => [o.key, v[o.key]])) }));
    setPicked(id); setEditing(true);
    setNote(t('Example loaded. Change any line to make it yours (especially "Why you"), then press Finalise this niche.'));
  }

  async function generate() {
    setNote('');
    const r = await call<Done & { manual: boolean; generated?: Record<string, string> }>('generate', { step: s.index });
    if (!r) return;
    if (r.manual) { setEditing(true); setNote(t('The AI is not available right now. Type your own answers below; you can generate again later.')); return; }
    setForm({ ...form, ...(r.generated ?? {}) }); setEditing(false); after(r);
  }

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="row gap-8 wrap">
        <button type="button" className="btn btn-gold" disabled={busy} onClick={generate}>{busy ? t('Working…') : has ? `↻ ${t('Generate again')}` : `✨ ${t('Generate mine')}`}</button>
        {has && !editing && <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditing(true)}><Tr>Change it / type my own</Tr></button>}
        {worked && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => { setForm(f => ({ ...f, ...worked })); setEditing(true); setNote(t('Worked example loaded from your niche. Change it until you would say it out loud, then save.')); }}>💡 <Tr>Use a worked example</Tr></button>}
      </div>
      {nicheStep && (
        <section className="sp-examples" aria-label={t('Start from a real example')} style={{ display: 'grid', gap: 8 }}>
          <p className="small" style={{ margin: 0 }}><b><Tr>Or start from a real example</Tr></b> · <span className="muted"><Tr>Click one: every line below fills in, and every later prompt uses it.</Tr></span></p>
          <div className="row gap-8 wrap">
            {(showAll ? NICHE_EXAMPLES : NICHE_EXAMPLES.slice(0, NICHE_FIRST)).map(ex => (
              <button key={ex.id} type="button" className={`btn btn-sm ${picked === ex.id ? 'btn-primary' : 'btn-outline'}`} aria-pressed={picked === ex.id} disabled={busy} onClick={() => pickExample(ex.id)} title={ex.values.niche}><Tv v={ex.label} /></button>
            ))}
            {!showAll && NICHE_EXAMPLES.length > NICHE_FIRST && <button type="button" className="btn btn-text btn-sm" onClick={() => setShowAll(true)}>{t('Show {n} more', { n: NICHE_EXAMPLES.length - NICHE_FIRST })}</button>}
          </div>
          <details>
            <summary className="small"><Tr>Find more data-driven niches with AI</Tr></summary>
            <pre className="sp-code sp-prompt" style={{ marginTop: 6 }}><code>{morePrompt}</code></pre>
            <div className="row gap-8 wrap">
              <button type="button" className="btn btn-outline btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(morePrompt); setCopied(true); } catch { /* the text stays selectable */ } }}>{copied ? `✓ ${t('Copied')}` : t('Copy prompt')}</button>
              {AIS.map(a => <a key={a.name} className="btn btn-outline btn-sm" href={a.url} target="_blank" rel="noreferrer">{t('Open')} {a.name} ↗</a>)}
            </div>
            <p className="xs muted" style={{ margin: '6px 0 0' }}><Tr>Pick the one you like, then press “Change it / type my own” and paste its lines in.</Tr></p>
          </details>
        </section>
      )}
      {note && <p className="small" role="status">{note}</p>}
      {!editing && has && (
        <dl className="sp-result">{s.outputs.map(o => <div key={o.key}><dt className="xs muted">{o.label.toUpperCase()}</dt><dd><Tv v={form[o.key]} /></dd></div>)}</dl>
      )}
      {editing && (
        <form className="sp-ask" onSubmit={async e => { e.preventDefault(); const r = await call<Done>('values', { step: s.index, values: form }); if (r) { setEditing(false); after(r); } }}>
          {s.outputs.map(o => (
            <label key={o.key} className="field"><span className="small"><b><Tv v={o.label} /></b></span>
              {o.long
                ? <textarea className="input" rows={3} maxLength={600} value={form[o.key] ?? ''} onChange={e => setForm({ ...form, [o.key]: e.target.value })} />
                : <input className="input" maxLength={600} value={form[o.key] ?? ''} onChange={e => setForm({ ...form, [o.key]: e.target.value })} />}
            </label>
          ))}
          <button className="btn btn-gold" disabled={busy || !has}>{busy ? t('Saving…') : nicheStep ? (isDone ? t('Save my niche') : `✓ ${t('Finalise this niche')}`) : isDone ? t('Save changes') : t('Use these')}</button>
        </form>
      )}
    </div>
  );
}

function ProofStep({ s, busy, call, after, isDone }: { s: Step; busy: boolean; call: Call; after: (r: Done) => void; isDone: boolean }) {
  const t = useT();
  const p = s.proof!;
  const [content, setContent] = useState(p.last?.content ?? '');
  const [res, setRes] = useState<Proof | null>(p.last ? { ...p.last, triesLeft: p.triesLeft } : null);
  const send = async () => {
    const r = await call<Proof>('proof', { step: s.index, content });
    if (!r) return;
    setRes(r);
    if (r.passed && r.seen) after({ seen: r.seen, complete: !!r.complete, awarded: r.awarded ?? 0 });
  };
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <div className="sp-checklist"><b className="xs"><Tr>Your proof must show</Tr></b><ul>{p.checklist.map((c, i) => <li key={i}><Tv v={c} /></li>)}</ul></div>
      {p.example && <p className="xs muted"><b><Tr>Example:</Tr></b> <Tv v={p.example} /></p>}
      {p.proofKind === 'link'
        ? <input className="input" type="url" inputMode="url" placeholder={p.hosts.length ? `https://${p.hosts[0]}/…` : 'https://…'} value={content} onChange={e => setContent(e.target.value)} />
        : <textarea className="input" rows={5} maxLength={8000} placeholder={t('Paste your result, query or answer here')} value={content} onChange={e => setContent(e.target.value)} />}
      {p.proofKind !== 'link' && content.length > PROOF_AI_CHARS && <p className="xs muted" role="note"><Tr>Long answer: only the start and the end are checked. Paste the key part in your own words for a better score.</Tr></p>}
      {res && (
        <div className={res.passed ? 'sp-proof sp-proof-ok' : 'sp-proof sp-proof-fix'} role="status">
          <b>{res.passed ? '✅ ' + t('Proof passed') : '✍️ ' + t('Not yet')}{res.score !== null ? ` · ${res.score}/10` : ` · ${t('checked by rules')}`}</b>
          {res.summary && <p className="small" style={{ margin: '4px 0 0' }}><Tv v={res.summary} /></p>}
          {!res.passed && res.fixes.length > 0 && <ul className="small">{res.fixes.map((f, i) => <li key={i}><b><Tr>Fix:</Tr></b> <Tv v={f} /></li>)}</ul>}
        </div>
      )}
      <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
        <button type="button" className="btn btn-gold" disabled={busy || !content.trim() || (res?.triesLeft ?? p.triesLeft) <= 0} onClick={send}>
          {busy ? t('Checking…') : res && !res.passed ? t('Retry') : isDone ? t('Send again') : t('Check my proof')}
        </button>
        <span className="xs muted">{t('Pass mark')} {p.passMark}/10 · {res?.triesLeft ?? p.triesLeft} {t('tries left today')}</span>
      </div>
    </div>
  );
}

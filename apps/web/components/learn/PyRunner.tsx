'use client';
/**
 * "Try it here" for a Python step (docs/PYTHON_RUNNER_SPEC.md): three modes. Type it (no copying: the learner types the code),
 * Fix the bug (a planted mistake to find and fix), and Experiment (the free editor with predict and change challenges).
 * Python runs in the browser; nothing here is sent to the server. Mistakes are counted on this device only.
 */
import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Check, X as XIcon, Lightbulb, ClipboardCheck, Keyboard, Bug as BugIcon, FlaskConical } from 'lucide-react';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';
import { runPython } from '@/lib/learn/pyClient';
import { packagesFor, usesInput, capOutput, plainError, challengesFor, compare } from '@/lib/learn/pyRunCore';
import { checkTyping, splitForTyping, plantBug, bugKinds, tallyMistakes, type Bug } from '@/lib/learn/pyPracticeCore';
import { validateStep, type GuidedStep } from '@/lib/domain/guidedSteps';

type Mode = 'type' | 'fix' | 'play';
type Res = { out: string; error: string; trace: string; notice: string };
type Props = { step: GuidedStep; code: string; onUseOutput?: (text: string) => void };
const HISTORY_KEY = 'pyMistakes';

export function PyRunner({ step, code, onUseOutput }: Props) {
  const t = useT();
  const split = splitForTyping(code);
  const [mode, setMode] = useState<Mode>('type');
  const [typed, setTyped] = useState('');
  const [checkNow, setCheckNow] = useState(false);
  const [pasteMsg, setPasteMsg] = useState(false);
  const [src, setSrc] = useState(code);          // play mode editor
  const [fixSrc, setFixSrc] = useState('');      // fix mode editor
  const [bug, setBug] = useState<Bug | null>(null); const [expected, setExpected] = useState(''); const [fixed, setFixed] = useState(false); const [showNote, setShowNote] = useState(false);
  const [preparing, setPreparing] = useState(false); const [bugTry, setBugTry] = useState(0);
  const [stdin, setStdin] = useState(''); const [predict, setPredict] = useState(''); const [explain, setExplain] = useState('');
  const [busy, setBusy] = useState(false); const [status, setStatus] = useState('');
  const [res, setRes] = useState<Res | null>(null); const [predictedText, setPredictedText] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const loaded = useRef(false);

  useEffect(() => { try { setHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]')); } catch { /* storage blocked */ } loaded.current = true; }, []);
  const remember = (line: string) => { setHistory(h => { const n = [...h, line].slice(-60); try { localStorage.setItem(HISTORY_KEY, JSON.stringify(n)); } catch { /* ignore */ } return n; }); };
  const tally = tallyMistakes(history);

  const active = mode === 'type' ? `${typed}${split.given ? `\n${split.given}` : ''}` : mode === 'fix' ? fixSrc : src;
  const needsInput = usesInput(active);

  const exec = async (program: string): Promise<{ r: Res; plain: string }> => {
    const r = await runPython(program, packagesFor(program), stdin.split('\n'), setStatus);
    const trace = r.error.trim(); const capped = capOutput(r.out + (r.err ? `${r.out ? '\n' : ''}${r.err}` : ''));
    const notice = r.unavailable ? t('Python could not load. Check your internet connection, or run this step on your computer.') : r.timedOut ? t('This took longer than 20 seconds, so it was stopped. Check for a loop that never ends. Files you made earlier on this page may need to be made again.') : capped.truncated ? t('Output was cut because it was very long.') : '';
    return { r: { out: capped.text, error: trace ? plainError(trace).line : '', trace, notice }, plain: capped.text };
  };

  const run = async () => {
    if (busy || !active.trim()) return;
    setBusy(true); setStatus(t('Starting…')); setRes(null);
    const { r } = await exec(active);
    setRes(r); setPredictedText(predict);
    if (r.error) remember(r.error);
    if (mode === 'fix' && bug && !r.error && !r.notice && compare(r.out, expected)) setFixed(true);
    setBusy(false); setStatus('');
  };

  /** Pick a bug that really changes what the program does: it must error or print something different. */
  const prepareBug = async (skip = 0) => {
    setPreparing(true); setFixed(false); setShowNote(false); setRes(null);
    const good = await exec(code); const want = good.plain;
    setExpected(want);
    const kinds = bugKinds(code, tally.practise ?? null);
    for (let i = 0; i < kinds.length; i++) {
      const k = kinds[(i + skip) % kinds.length]; const b = plantBug(code, k); if (!b) continue;
      const probe = await exec(b.code);
      if (probe.r.error || (!probe.r.notice && !compare(probe.plain, want))) { setBug(b); setFixSrc(b.code); setBugTry(skip); setPreparing(false); return; }
    }
    const b = kinds.length ? plantBug(code, kinds[0]) : null;
    setBug(b); setFixSrc(b?.code ?? code); setPreparing(false);
  };
  const enter = (m: Mode) => { setMode(m); setRes(null); if (m === 'fix' && !bug && !preparing) void prepareBug(0); };

  const live = checkTyping(checkNow ? typed : typed.replace(/[^\n]*$/, ''), split.typed);
  const all = checkTyping(typed, split.typed);
  const hint = res?.trace ? plainError(res.trace).hint : '';
  const matched = res && !res.error && !res.notice && step.check.kind === 'paste' ? validateStep(step, { paste: res.out }) : null;
  const predicted = mode === 'play' && predictedText.trim() ? compare(predictedText, res?.out ?? '') : null;
  const tab = (m: Mode, icon: React.ReactNode, label: string) => (
    <button type="button" role="tab" aria-selected={mode === m} className={`btn btn-sm ${mode === m ? 'btn-primary' : 'btn-soft'}`} onClick={() => enter(m)}>{icon} {label}</button>
  );

  return (
    <section className="card card-pad stack gap-8" style={{ borderColor: 'var(--primary)', borderWidth: 1 }} aria-label={t('Try it here')}>
      <div className="row between wrap gap-8" style={{ alignItems: 'center' }}>
        <b className="small">{t('Try it here')}</b>
        <span className="muted xs">{t('Runs in your browser. Nothing is sent to us. Ctrl or ⌘ + Enter to run.')}</span>
      </div>
      <div className="row gap-6 wrap" role="tablist" aria-label={t('How do you want to practise?')}>
        {tab('type', <Keyboard size={13} aria-hidden="true" />, t('Type it'))}
        {tab('fix', <BugIcon size={13} aria-hidden="true" />, t('Fix the bug'))}
        {tab('play', <FlaskConical size={13} aria-hidden="true" />, t('Experiment'))}
      </div>

      {mode === 'type' && <>
        <p className="small" style={{ margin: 0 }}>{t('Read the code, then type it yourself. Typing it is how it sticks. A typo is normal: the checker will point at the line.')}</p>
        <pre className="mono small" onCopy={e => e.preventDefault()} onCut={e => e.preventDefault()} onContextMenu={e => e.preventDefault()} aria-label={t('The code to type')}
          style={{ margin: 0, padding: 10, borderRadius: 8, background: 'var(--surface-2, #f3f4f6)', userSelect: 'none', WebkitUserSelect: 'none', whiteSpace: 'pre', overflow: 'auto', maxHeight: 300 }}>{split.typed}</pre>
        <textarea className="textarea mono" rows={Math.min(18, Math.max(6, split.typed.split('\n').length + 1))} value={typed} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label={t('Type the code here')} placeholder={t('Type the code here, line by line')}
          onChange={e => { setTyped(e.target.value); setCheckNow(false); setPasteMsg(false); }}
          onPaste={e => { e.preventDefault(); setPasteMsg(true); }} onDrop={e => { e.preventDefault(); setPasteMsg(true); }}
          onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void run(); } }}
          style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre', overflow: 'auto' }} />
        {pasteMsg && <p className="callout warn small" style={{ margin: 0 }} role="status">{t('Pasting is turned off here. Type it yourself: your fingers learn what your eyes skip.')}</p>}
        {split.given && <div className="stack gap-4"><span className="small muted">{t('We filled in the rest for you. It runs together with what you type:')}</span>
          <pre className="mono xs" style={{ margin: 0, padding: 8, borderRadius: 8, background: 'var(--surface-2, #f3f4f6)', whiteSpace: 'pre', overflow: 'auto', maxHeight: 160 }}>{split.given}</pre></div>}
        <div className="stack gap-4" aria-live="polite">
          <div className="row gap-8" style={{ alignItems: 'center' }}>
            <div aria-hidden style={{ flex: 1, height: 6, background: 'var(--border, #e5e7eb)', borderRadius: 3 }}><div style={{ width: `${all.total ? (all.matched / all.total) * 100 : 0}%`, height: 6, background: all.done ? '#16a34a' : 'var(--primary)', borderRadius: 3 }} /></div>
            <span className="small">{t('{n} of {total} lines match', { n: all.matched, total: all.total })}</span>
          </div>
          {live.firstWrong !== null && live.hint && <p className="small" style={{ margin: 0, color: '#92400e' }}><Tv v={live.hint} /></p>}
          {all.done && <p className="small wk-ok" style={{ margin: 0 }}><Check size={13} aria-hidden="true" /> {t('You typed all of it. Press Run to see it work.')}</p>}
        </div>
        <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCheckNow(true)} disabled={!typed.trim()}><Check size={14} aria-hidden="true" /> {t('Check my typing')}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setTyped(''); setCheckNow(false); setRes(null); }} disabled={busy || !typed}><RotateCcw size={14} aria-hidden="true" /> {t('Start again')}</button>
        </div>
      </>}

      {mode === 'fix' && <>
        {preparing && <p className="muted small" role="status" style={{ margin: 0 }}>{t('Getting a mistake ready for you…')}</p>}
        {!preparing && <>
          <p className="small" style={{ margin: 0 }}>{t('This code has one mistake in it. Run it, read what Python says, find the mistake and fix it. Real programmers do this all day.')}</p>
          {tally.practise && bug?.kind === tally.practise && <p className="xs muted" style={{ margin: 0 }}>{t('This one practises the mistake you make most often.')}</p>}
          <textarea className="textarea mono" rows={Math.min(22, Math.max(8, fixSrc.split('\n').length + 1))} value={fixSrc} spellCheck={false} aria-label={t('Code with a mistake')}
            onChange={e => setFixSrc(e.target.value)} onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void run(); } }}
            style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre', overflow: 'auto' }} />
          <details><summary className="small" style={{ cursor: 'pointer' }}>{t('What should it print when it is fixed?')}</summary><pre className="mono small" style={{ margin: '6px 0 0', padding: 8, borderRadius: 8, background: 'var(--surface-2, #f3f4f6)', whiteSpace: 'pre-wrap' }}>{expected || t('(nothing: it prints no text)')}</pre></details>
          {fixed && <p className="small wk-ok" style={{ margin: 0 }}><Check size={13} aria-hidden="true" /> {t('Fixed! It now prints what it should.')}{bug && <> <Tv v={bug.note} /></>}</p>}
          {!fixed && showNote && bug && <p className="small" style={{ margin: 0 }}><Tv v={bug.note} /></p>}
          <div className="row gap-8 wrap">
            {!fixed && bug && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowNote(true)}>{t('Show me what was changed')}</button>}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void prepareBug(bugTry + 1)} disabled={busy || preparing}>{t('Give me a different mistake')}</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (bug) setFixSrc(bug.code); setRes(null); setFixed(false); }} disabled={busy}><RotateCcw size={14} aria-hidden="true" /> {t('Put the mistake back')}</button>
          </div>
        </>}
      </>}

      {mode === 'play' && <>
        <details>
          <summary className="small" style={{ cursor: 'pointer' }}><Lightbulb size={13} aria-hidden="true" /> {t('Predict first (optional)')}</summary>
          <textarea className="textarea mono" rows={2} value={predict} onChange={e => setPredict(e.target.value)} placeholder={t('What do you think it will print?')} aria-label={t('What do you think it will print?')} spellCheck={false} style={{ marginTop: 6 }} />
        </details>
        <textarea className="textarea mono" rows={Math.min(22, Math.max(8, src.split('\n').length + 1))} value={src} spellCheck={false} aria-label={t('Python code')}
          onChange={e => setSrc(e.target.value)} onKeyDown={e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); void run(); } }}
          style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre', overflow: 'auto' }} />
        <div className="stack gap-4">
          <b className="small">{t('Now change it')}</b>
          <ul className="small" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>{challengesFor(code).map(c => <li key={c}>{c}</li>)}</ul>
        </div>
        <label className="stack gap-4"><span className="small">{t('In one line, what does this code do?')} <span className="muted xs">{t('(only you see this)')}</span></span>
          <input className="input" maxLength={200} value={explain} onChange={e => setExplain(e.target.value)} placeholder={t('It takes… and gives…')} /></label>
      </>}

      {needsInput && <label className="stack gap-4"><span className="small">{t('Inputs: one line for each time the program asks')}</span>
        <textarea className="textarea mono" rows={3} value={stdin} onChange={e => setStdin(e.target.value)} spellCheck={false} placeholder={'4200\n1800\n3000'} /></label>}

      <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void run()} disabled={busy || preparing || !active.trim()}><Play size={14} aria-hidden="true" /> {busy ? t('Running…') : t('Run')}</button>
        {mode === 'play' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setSrc(code); setRes(null); }} disabled={busy}><RotateCcw size={14} aria-hidden="true" /> {t('Reset to the step’s code')}</button>}
        {busy && status && <span className="muted xs" role="status"><Tv v={status} /></span>}
      </div>

      {res && <div className="stack gap-6" aria-live="polite">
        {res.notice && <p className="callout warn small" style={{ margin: 0 }}>{res.notice}</p>}
        {res.out && <pre className="mono small" style={{ margin: 0, padding: 10, borderRadius: 8, background: 'var(--surface-2, #f3f4f6)', whiteSpace: 'pre-wrap', maxHeight: 280, overflow: 'auto' }}>{res.out}</pre>}
        {!res.out && !res.error && !res.notice && <p className="muted small" style={{ margin: 0 }}>{t('It ran and printed nothing. Add a print() line to see a value.')}</p>}
        {res.error && <div className="callout warn small" style={{ margin: 0 }}><b>{res.error}</b>{hint && <div>{hint}</div>}
          <details style={{ marginTop: 4 }}><summary className="xs" style={{ cursor: 'pointer' }}>{t('Full error')}</summary><pre className="mono xs" style={{ whiteSpace: 'pre-wrap', margin: '4px 0 0' }}>{res.trace}</pre></details></div>}
        {mode === 'fix' && !fixed && !res.error && !res.notice && <p className="small" style={{ margin: 0, color: '#92400e' }}><XIcon size={13} aria-hidden="true" /> {t('It runs, but the output is not what it should be. Compare it with the expected output above.')}</p>}
        {predicted !== null && <p className={`small ${predicted ? 'wk-ok' : ''}`} style={{ margin: 0 }}>{predicted ? <><Check size={13} aria-hidden="true" /> {t('Your prediction matched. You read this code well.')}</> : <><XIcon size={13} aria-hidden="true" /> {t('Your prediction was different. Compare it line by line with the output: that gap is where you learn.')}</>}</p>}
        {matched && mode !== 'fix' && <p className={`small ${matched.ok ? 'wk-ok' : ''}`} style={{ margin: 0 }}>{matched.ok ? <><Check size={13} aria-hidden="true" /> {t('This output matches what the step asks for.')}</> : <><XIcon size={13} aria-hidden="true" /> <Tv v={matched.reason} /></>}</p>}
        {step.check.kind === 'paste' && onUseOutput && mode !== 'fix' && res.out && !res.error && <div><button type="button" className="btn btn-soft btn-sm" onClick={() => onUseOutput(res.out)}><ClipboardCheck size={14} aria-hidden="true" /> {t('Use this output as my answer')}</button></div>}
      </div>}

      {tally.top && tally.total >= 2 && <p className="xs muted" style={{ margin: 0 }}>{t('Your most common mistake so far is {name} ({n} times).', { name: tally.top, n: tally.counts[tally.top] })} {tally.tip && <Tv v={tally.tip} />}</p>}
    </section>
  );
}

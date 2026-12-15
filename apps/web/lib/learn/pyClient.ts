'use client';
/** One shared Python worker per page, so a file made in one step is there for the next (docs/PYTHON_RUNNER_SPEC.md). */
import { RUN_SECONDS } from './pyRunCore';

export type PyResult = { out: string; err: string; error: string; timedOut?: boolean; unavailable?: string };
type Msg = { id: number; type: 'status' | 'done' | 'failed'; text?: string; out?: string; err?: string; error?: string };

let worker: Worker | null = null, seq = 0, chain: Promise<unknown> = Promise.resolve();

const stop = () => { worker?.terminate(); worker = null; };

function once(code: string, packages: string[], stdin: string[], onStatus: (s: string) => void): Promise<PyResult> {
  return new Promise(resolve => {
    let w: Worker;
    try { w = worker ?? (worker = new Worker('/py-worker.js')); } catch { resolve({ out: '', err: '', error: '', unavailable: 'This browser could not start Python.' }); return; }
    const id = ++seq; let finished = false; let timer: ReturnType<typeof setTimeout>;
    const finish = (r: PyResult) => { if (finished) return; finished = true; clearTimeout(timer); w.removeEventListener('message', onMsg); w.removeEventListener('error', onErr); resolve(r); };
    const onMsg = (e: MessageEvent<Msg>) => {
      if (e.data.id !== id) return;
      if (e.data.type === 'status') {
        onStatus(e.data.text ?? '');
        // The 20 seconds count the learner's code only, not the one-time download of Python and its packages.
        if (e.data.text === 'Running…') { clearTimeout(timer); timer = setTimeout(() => { stop(); finish({ out: '', err: '', error: '', timedOut: true }); }, RUN_SECONDS * 1000); }
      }
      else if (e.data.type === 'failed') { stop(); finish({ out: '', err: '', error: '', unavailable: 'Python could not load. Check your internet connection, or run this step on your computer.' }); }
      else finish({ out: e.data.out ?? '', err: e.data.err ?? '', error: e.data.error ?? '' });
    };
    const onErr = () => { stop(); finish({ out: '', err: '', error: '', unavailable: 'Python could not load. Check your internet connection, or run this step on your computer.' }); };
    timer = setTimeout(() => { stop(); finish({ out: '', err: '', error: '', unavailable: 'Python took too long to load. Check your internet connection, or run this step on your computer.' }); }, 150_000); // loading only; replaced by the run limit once code starts
    w.addEventListener('message', onMsg); w.addEventListener('error', onErr);
    w.postMessage({ type: 'run', id, code, packages, stdin });
  });
}

/** Runs one script. Runs are queued, so two panels never run at once. */
export function runPython(code: string, packages: string[], stdin: string[], onStatus: (s: string) => void): Promise<PyResult> {
  const next = chain.then(() => once(code, packages, stdin, onStatus));
  chain = next.catch(() => undefined);
  return next;
}

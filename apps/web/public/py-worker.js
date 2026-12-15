/* In-browser Python for the practice steps (docs/PYTHON_RUNNER_SPEC.md). Runs Pyodide (CPython compiled to WebAssembly) in this
 * Web Worker, so learner code never reaches our server and cannot freeze the page. Files written by one run stay for the next
 * run in the same page (the worker's own file system); variables do not (each run starts clean). */
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
let py = null, starting = null;
function start(post) {
  if (!starting) {
    post({ type: 'status', text: 'Starting Python (first time takes a few seconds)…' });
    importScripts(PYODIDE + 'pyodide.js');
    starting = loadPyodide({ indexURL: PYODIDE }).then(p => { py = p; });
  }
  return starting;
}
self.onmessage = async (e) => {
  const m = e.data; if (!m || m.type !== 'run') return;
  const post = (x) => self.postMessage({ id: m.id, ...x });
  let out = '', err = '', error = '';
  try {
    await start(post);
    if (m.packages && m.packages.length) { post({ type: 'status', text: 'Loading ' + m.packages.join(', ') + '…' }); await py.loadPackage(m.packages); }
    post({ type: 'status', text: 'Running…' });
    const lines = (m.stdin || []).slice();
    py.setStdout({ batched: (s) => { out += s + '\n'; } });
    py.setStderr({ batched: (s) => { err += s + '\n'; } });
    py.setStdin({ stdin: () => (lines.length ? lines.shift() : undefined) });
    const globals = py.globals.get('dict')();
    try { await py.runPythonAsync(m.code, { globals }); } catch (ex) { error = String((ex && ex.message) || ex); }
    globals.destroy();
  } catch (ex) {
    post({ type: 'failed', text: String((ex && ex.message) || ex) }); starting = null; return;
  }
  post({ type: 'done', out, err, error });
};

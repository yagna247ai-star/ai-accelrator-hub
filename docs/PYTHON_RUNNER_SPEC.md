# Online Python runner for Python practice steps

| | |
|---|---|
| Status | Draft v0.1 for build (P1) |
| Date | 2026-11-29 |
| Trigger | "Integrate an online Python compiler next to the question in Python practice, for all Python activities, in sync with the context of the question. Make sure the steps increase so that they help the learner's maturity. Make it more interactive." |
| Builds on | `lib/domain/guidedSteps.ts` (steps, checks), `lib/domain/genericGuided/*` (practice scripts, real output samples), `components/learn/GuidedDay.tsx`, `docs/AI_GOVERNANCE_POLICY` (no learner LLM by default), `next.config.js` (CSP) |

## 1. Problem
Python practice steps tell the learner to run a script on their own computer and paste the output. That needs a Python install first, many learners (phone, shared or office laptops) cannot, and the step gives no feedback until they submit. The learner reads code in one place and runs it somewhere else.

## 2. Solution
1. **A runner inside the step.** Every guided step that carries Python (`code.lang = python`) gets a "Try it here" panel under the code: an editor pre-filled with that step's own script, **Run**, **Reset**, and an output panel. The script is the same one the step explains, so the runner is always in sync with the question.
2. **Runs in the learner's browser.** Pyodide (CPython compiled to WebAssembly) in a Web Worker. No server runs learner code; the code never leaves the browser; no cost per run. Numpy, pandas and scikit-learn load on first use, only when the script imports them.
3. **One session per page.** Files and variables made in one step stay for the next step (a "make the data" step followed by an "analyse the data" step works).
4. **Fed into the check.** For steps that ask the learner to paste output, **Use this output** fills the answer box, and the step's own check runs live ("matches what the step expects" or what is missing), before the learner submits.
5. **Interactive maturity ladder.** The panel guides four rungs, each optional and none changing points: **Predict** (type what you think it prints; after Run it shows prediction beside the result), **Run**, **Change** (up to three code-derived challenges, for example "change 85 to 70 and predict the new grade"), **Explain** (one line in the learner's own words, kept only in the browser). Challenges are picked by rules from the code (numbers, loops, lists, dictionaries, file reads, functions), not by AI.

## 3. Rules
- Runs only in the browser. The runner never posts code or output to our server; submitting a step still sends only the learner's answer or pasted output, as today.
- Limits: 20 seconds per run, output capped at 20,000 characters, then the worker is stopped and restarted (the page keeps working). Infinite loops cannot freeze the tab.
- `input()` reads from a small "Inputs" box (one line per `input()` call), shown only when the code uses `input()`.
- No network access for learner code beyond loading Pyodide and its packages from jsDelivr (pinned version). The runner does not install arbitrary packages.
- Points, XP, ranks and reviews are unchanged: running code earns nothing by itself. The graded check is still the step's own check.
- The page's security policy is relaxed only on the learner day and activity pages, and only for jsDelivr scripts and WebAssembly.
- If Pyodide cannot load (offline, blocked), the panel says so and the step still works the old way (run it on your computer and paste the output).
- Under-18 learners: same runner, no difference (nothing is stored or sent).

## 4. Where it appears
Guided steps on the learner day and activity pages (`/levels/...`) whose `code.lang` is `python` and that do not need Spark. SQL, Excel, Databricks and other steps are unchanged. Agent Lab steps are a later addition.

**Built and verified (2026-11-29):** the worker was run in a real browser: `input()` fed from the Inputs box, a file written in one run read by the next, pandas loaded on demand (about 7 s for the first run, about 11 s more for pandas, once per page), errors reported as a NameError line, and the worker still alive after an error.

## 5. Code and tests
- `lib/learn/pyRunCore.ts` (pure): `usesInput`, `packagesFor`, `capOutput`, `plainError`, `challengesFor`, `compare` (predicted vs actual).
- `public/py-worker.js`: loads Pyodide, runs code with stdin lines, captures output, keeps the file system for the session.
- `components/learn/PyRunner.tsx` (client): editor, run, reset, output, predict, challenges, explain, use-as-answer.
- `components/learn/GuidedDay.tsx`: renders `PyRunner` for Python steps and lets it fill the paste box.
- `next.config.js`: CSP for `/levels/*` pages.
- Tests: `test/py-runner.test.ts` (pure rules, plus a check that every Python step in the curriculum yields a runnable starter and at least one challenge).

## 6. Acceptance criteria
- [ ] AC-1: Given a guided step with Python code, then the step shows the runner pre-filled with exactly that code; a step without Python code does not.
- [ ] AC-2: Given code with `import pandas`, then pandas is loaded before the run; given only built-ins, nothing is loaded. numpy, pandas and scikit-learn are the supported packages.
- [ ] AC-3: Given code that uses `input()`, then the Inputs box shows; otherwise it does not.
- [ ] AC-4: Given output over 20,000 characters, then it is cut with a note; given an error, then the panel shows a one-line plain explanation (the error type and message) above the full trace.
- [ ] AC-5: Given a paste-check step, when the learner uses the output, then the answer box is filled and the check result shows live using the step's own pattern.
- [ ] AC-6: Given any Python step in the curriculum, then `challengesFor` returns one to three challenges naming something that is in that step's code.
- [ ] AC-7: Given a prediction and a run, then the panel shows both and says whether they match (ignoring blank space).
- [ ] AC-8: Given a run longer than 20 seconds, then it stops with a clear message, and the next run works.
- [ ] AC-9: Given the runner, then no request carries the code or output to our server.
- [ ] AC-10: Given Pyodide cannot load, then the panel says so and the step is still usable.

## 6b. P2: learn by typing and by mistakes (owner direction, 2026-11-29)
"Do not expect them to copy and paste. Make them type, make mistakes, and teach from the mistakes."

The panel has three modes, in this order. Mode and progress live in the browser only.
1. **Type it.** The editor starts empty. The model code is shown to read only: it cannot be selected or copied, and pasting into the editor is refused with a kind message. A line checker compares what the learner typed with the model, line by line: lines tick as they match; spacing around operators and the choice of ' or " do not matter; indentation does. It names the first line that differs and says what kind of difference it is (indent, missing colon, spelling or symbol) without printing the answer. A script longer than 14 code lines is split: the learner types the first 14 lines and the rest is filled in below, read only, and runs with it. Done when every typed line matches, or when the typed code gives the same output as the model.
2. **Fix the bug.** One realistic mistake is planted in the step's own working code by rules: missing colon, misspelled name, wrong indent, a changed number. The learner runs it, reads the real error (or the wrong output next to the expected output), and fixes it. Done when the output equals the working code's output. The kind of bug changes each time (stable for a given step and learner session).
3. **Experiment.** The free editor with the working code, predict and change challenges (P1).

**Mistakes teach.** Each error type the learner hits is counted in the browser. The panel shows "Your most common mistake so far" with its tip, and the Fix-the-bug rung prefers the kind of mistake the learner makes most. Nothing is sent to the server in this phase; feeding the counts into Resources ("I missed") is the next phase.

Rules: no points for typing or fixing (the step's own check still decides); never block the step (a learner can always use Experiment, and the old route of running it on their own computer still works); a typo is described as normal, never as a failure.

### P2 acceptance criteria
- [ ] AC-11: Given typed code equal to the model apart from spaces around operators, quote style, blank lines and comments, then the checker reports every line matched; a missing colon or a wrong indent is reported as that kind of difference on the right line; text is never matched by length.
- [ ] AC-12: Given a script of more than 14 code lines, then only the first 14 are to be typed and the rest is given; the combined code is what runs.
- [ ] AC-13: Given pasting into the Type-it editor, then the paste is refused with a message and the editor is unchanged.
- [ ] AC-14: Given a step's code, then each planted mistake changes the code, keeps it non-empty, and names what was changed in a note shown only after the learner gives up or fixes it; a step with no place to plant a given mistake offers another kind.
- [ ] AC-15: Given the learner's fix, when its output equals the working code's output (blank space ignored), then the rung is done.
- [ ] AC-16: Given errors hit over time, then the tally names the most common type, with its tip, and the next planted mistake prefers that type when it applies.

## 7. Out of scope (later)
Extra authored steps per Python day (predict-the-output, fix-the-bug and extend-it tasks with verified answers), saving a learner's edited code, matplotlib charts, a full multi-file editor, server-side code running, AI hints.

/**
 * Recall Cards for Resources (docs/RESOURCES_MODULE_SPEC.md §4.2): short, visual sheets that say what a learner learned,
 * what they missed, and what to improve next time. Pure rules, no database, no AI. Every line says why it is there.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

export type ActivityState = 'locked' | 'pending' | 'in_progress' | 'completed' | 'skipped';
export type ActivityFact = { idx: number; kind: string; title: string; state: ActivityState; data: Record<string, any>; cfg: Record<string, any>; minutesSpent: number | null };
export type ReviewFact = { verdict: string; score: number | null; rubric: Record<string, number>; passThreshold: number; feedback: string; ai: boolean };
export type PlanItem = { text: string; status: 'open' | 'done' | 'dropped' };
export type LevelFacts = {
  learner: string; journey: string; levelIdx: number; levelTitle: string; levelState: string;
  activities: ActivityFact[]; attempts: number; review: ReviewFact | null;
  boss: { best: number; total: number; attempts: number } | null;
  minutesSpent: number | null; estMinutes: number; goal: string | null; previous: LevelFacts | null; generatedOn: string;
  /** The learner's own "next time I will" actions for this level (docs/RESOURCES_MODULE_SPEC.md P1b). */
  plan?: PlanItem[];
};
export type Status = 'solid' | 'done' | 'revisit' | 'todo' | 'skipped';
export type Missed = { text: string; why: string };
export type Action = { action: string; how: string };
export type Pack = {
  title: string; subtitle: string; learner: string; generatedOn: string; goalLabel: string | null;
  ring: { done: number; total: number }; strip: { idx: number; label: string; status: Status }[];
  learned: string[]; missed: Missed[]; improve: Action[]; noGaps: boolean;
  lastTime: { text: string; status: 'improved' | 'still' | 'new' }[]; plan: PlanItem[]; scenario: string; check: { q: string; a: string }[];
  minutes: { spent: number | null; est: number };
};
export type ActivityPack = { title: string; levelTitle: string; learner: string; generatedOn: string; goalLabel: string | null; status: Status; did: string; learned: string[]; missed: Missed[]; improve: Action[]; time: string };

export const GOAL_LABEL: Record<string, string> = { learn_fundamentals: 'Learn the fundamentals', get_job: 'Get a job', upskill_at_work: 'Upskill at work', build_product: 'Build a product', automate_business: 'Automate my business', start_ai_business: 'Start an AI business' };
const LABELS = ['Brief', 'Learn', 'Explore', 'Build', 'Proof', 'Boss'];
const KIND_LABEL: Record<string, string> = { briefing: 'Brief', learn: 'Learn', explore: 'Explore', build: 'Build', proof: 'Proof', boss: 'Boss', dataset: 'Data', screenshot: 'Evidence' };
const labelOf = (a: ActivityFact) => KIND_LABEL[a.kind] ?? LABELS[a.idx - 1] ?? `A${a.idx}`;

const cap = (s: string, n = 90) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`; };
const cdim = (d: string) => d.replace(/[_-]+/g, ' ').replace(/^\w/, c => c.toUpperCase());
const firstIssue = (feedback: string): string => {
  const sentences = feedback.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
  return sentences.find(s => /\b(should|add|hard|missing|unclear|too|not|needs?|improve|slide|fix|lacks?|vague|confusing)\b/i.test(s)) ?? sentences[0] ?? '';
};

/** The questions a learner got wrong on their passing attempt (saved by the quiz since P1); empty for older records. */
const wrongList = (d: Record<string, any>): number[] => (Array.isArray(d.wrong) ? d.wrong.filter((i: unknown) => Number.isInteger(i)) : []);
const stemsOf = (qs: any[], wrong: number[]) => wrong.map(i => qs[i]?.q).filter((x): x is string => typeof x === 'string');
const missedWhy = (stems: string[]) => cap(`Missed: ${stems[0]}${stems.length > 1 ? ` (+${stems.length - 1} more)` : ''}`);
const redo = (n: number): Action => ({ action: `Redo the ${n} question${n === 1 ? '' : 's'} you missed`, how: 'Cover the options, answer from memory, then check' });

type Assess = { status: Status; did: string; learned?: string; missed?: Missed & { sev: number; key: string }; improve?: Action };

function assess(a: ActivityFact, f: LevelFacts): Assess {
  if (a.state === 'skipped') return { status: 'skipped', did: 'Skipped', missed: { text: cap(`Skipped: ${a.title}`), why: 'Come back to it when you have time', sev: 2.5, key: `skip:${a.idx}` }, improve: { action: cap(`Do the skipped activity: ${a.title}`), how: 'Even 10 minutes helps; do it before the next level' } };
  if (a.state !== 'completed') return { status: 'todo', did: a.state === 'in_progress' ? 'In progress' : 'Not started' };
  const c = a.cfg, d = a.data;
  switch (a.kind) {
    case 'briefing': {
      const ok = d.choice === c.check?.answer;
      return ok ? { status: 'solid', did: 'Understood the mission', learned: 'Understood the mission' }
        : { status: 'revisit', did: 'Mission check missed', missed: { text: 'Mission check: a different answer', why: 'Re-read the mission before you build', sev: 2, key: 'briefing' }, improve: { action: 'Re-read the mission brief', how: 'Say the goal in one sentence before you build' } };
    }
    case 'learn': {
      const score = Number(d.score), pass = Number(c.passPct) || 60;
      const titles: string[] = (c.lessons ?? []).map((l: any) => String(l.title));
      const wrong = wrongList(d), stems = stemsOf(c.quiz ?? [], wrong), known = stems.length > 0;
      const did = Number.isFinite(score) ? `Quiz ${score}% (pass mark ${pass}%)` : 'Lessons done';
      const low = Number.isFinite(score) && score < 85;
      if (low || known) return {
        status: low ? 'revisit' : 'done', did,
        missed: { text: cap(known ? `Quiz ${score}%: ${wrong.length} wrong` : `Quiz ${score}%`), why: known ? missedWhy(stems) : cap(`Re-read: ${titles.slice(0, 2).join(', ') || 'the lessons'}`), sev: Math.max((100 - score) / 10, wrong.length), key: 'quiz' },
        improve: known ? redo(wrong.length) : { action: 'Retake the quiz after one re-read', how: 'Cover the notes and explain each lesson in your own words' },
      };
      return { status: score >= 90 ? 'solid' : 'done', did, learned: titles.length ? cap(`Learned: ${titles.slice(0, 3).join(', ')}`) : 'Finished the lessons' };
    }
    case 'explore': {
      const right = Number(d.right), total = (c.questions ?? []).length || right; const repo = c.repo?.fullName;
      const wrong = wrongList(d), stems = stemsOf(c.questions ?? [], wrong), known = stems.length > 0;
      const did = Number.isFinite(right) ? `Code-reading ${right} of ${total}` : 'Explored a project';
      if (Number.isFinite(right) && right < total) return { status: 'revisit', did, learned: right >= 1 ? cap(`Read a real project${repo ? ` (${repo})` : ''}`) : undefined, missed: { text: known ? `Code-reading ${right} of ${total}: ${wrong.length} wrong` : `Code-reading ${right} of ${total}`, why: known ? missedWhy(stems) : cap(`Open ${repo ?? 'the repo'} again and trace one file`), sev: ((total - right) / total) * 4, key: 'explore' }, improve: known ? redo(wrong.length) : { action: 'Trace one file in the repo again', how: 'Write what it does in one sentence, then redo the questions' } };
      return { status: 'solid', did, learned: cap(`Read a real project${repo ? ` (${repo})` : ''}`) };
    }
    case 'build': {
      const its = (d.brief?.iterations ?? []).length;
      return its >= 2 ? { status: 'solid', did: `Prompt improved ${its - 1} times`, learned: `Built your draft and improved the prompt ${its - 1} time${its - 1 === 1 ? '' : 's'}` } : { status: 'done', did: 'Built a first draft', learned: d.brief?.tool ? cap(`Built your first draft with ${d.brief.tool}`) : 'Built your first draft' };
    }
    case 'proof': {
      const n = f.attempts;
      if (n > 1) return { status: 'done', did: `Proof sent (attempt ${n})`, missed: { text: `Proof needed ${n} attempts`, why: 'Check every rubric point before you submit', sev: n - 1, key: 'attempts' }, improve: { action: 'Pre-check your proof', how: 'Tick every rubric point and ask a mentor for a quick look' } };
      return { status: f.review?.verdict === 'approved' ? 'solid' : 'done', did: 'Proof sent' };
    }
    case 'boss': {
      const b = f.boss; if (!b) return { status: 'done', did: 'Boss challenge done' };
      const did = `Boss ${b.best} of ${b.total}`;
      if (b.best < b.total) return { status: 'revisit', did, learned: b.best > 0 ? `Chose the right move in ${b.best} of ${b.total} situations` : undefined, missed: { text: did, why: 'Re-read the lessons, then retry the scenarios', sev: ((b.total - b.best) / b.total) * 4 + 1.5, key: 'boss' }, improve: { action: 'Retry the Boss scenarios', how: 'Say aloud why the best move wins, then try again' } };
      return { status: 'solid', did, learned: `Chose the right move in ${b.best} of ${b.total} situations` };
    }
    default: return { status: 'done', did: 'Done', learned: a.kind === 'dataset' || a.kind === 'screenshot' ? 'Delivered evidence of your work' : undefined };
  }
}

const TIPS: Record<string, string> = { clarity: 'Read it aloud; give every slide one clear headline', correctness: 'Re-check each fact and number against the source', completeness: 'Tick every point on the rubric before you submit', accuracy: 'Re-check each fact and number against the source' };
const rubricMissed = (r: ReviewFact | null): (Missed & { sev: number; key: string; dim?: string })[] => {
  if (!r) return [];
  const out: (Missed & { sev: number; key: string; dim?: string })[] = [];
  const issue = firstIssue(r.feedback);
  const dims = Object.entries(r.rubric).filter(([k, v]) => k !== 'weighted_avg' && typeof v === 'number' && v < r.passThreshold).sort((a, b) => a[1] - b[1]).slice(0, 2);
  // The reviewer's note is general, not per dimension. It is attached only when one dimension was low (so it is clearly about that one);
  // with several low dimensions each says only that it was below the pass mark.
  for (const [dim, v] of dims) out.push({ text: `${cdim(dim)} ${v} of 5`, why: cap(dims.length === 1 && issue ? `Reviewer note: ${issue}` : `Below the pass mark of ${r.passThreshold}`), sev: 3 + (r.passThreshold - v), key: `dim:${dim}`, dim });
  if (r.verdict === 'needs_changes' || r.verdict === 'rejected') out.push({ text: 'Reviewer asked for changes', why: cap(issue || 'Fix the first point, then resubmit'), sev: 5, key: 'verdict' });
  return out;
};
const actionFor = (m: { key: string; dim?: string }, a?: Action): Action => {
  if (m.dim) return { action: cap(`Check ${m.dim.replace(/[_-]+/g, ' ')} before you submit`), how: cap(TIPS[m.dim.toLowerCase()] ?? 'Re-read the reviewer note and fix that one point first') };
  if (m.key === 'verdict') return { action: "Fix the reviewer's first point", how: 'Resubmit only after that one point is fixed' };
  return a ?? { action: 'Revisit this once', how: 'Re-read it, then explain it in your own words' };
};

const STRETCH: Record<string, Action> = {
  get_job: { action: "Add this level's work to your portfolio", how: 'Put it on your Proof Page and in your LinkedIn Featured section' },
  upskill_at_work: { action: "Use this level's idea on a real task at work", how: 'Pick one small task this week and apply it' },
  build_product: { action: 'Apply this to your product idea', how: 'Write one change it suggests, and try it this week' },
  automate_business: { action: 'Automate one small task with it', how: 'Choose a task you repeat weekly and try it' },
  start_ai_business: { action: "Turn this level's idea into an offer", how: 'Write a one-line service you could sell using it' },
  learn_fundamentals: { action: 'Explain this level to someone in two minutes', how: 'If you can teach it, you own it' },
};

export function buildLevelPack(f: LevelFacts): Pack {
  const acts = f.activities;
  const as = acts.map(a => ({ a, r: assess(a, f) }));
  const total = acts.length, done = acts.filter(a => a.state === 'completed').length;

  const missedAll: (Missed & { sev: number; key: string; dim?: string; imp?: Action })[] = [
    ...rubricMissed(f.review),
    ...as.flatMap(({ r }) => (r.missed ? [{ ...r.missed, imp: r.improve }] : [])),
  ].sort((x, y) => y.sev - x.sev);
  const missed = missedAll.slice(0, 4);
  const improve = missedAll.slice(0, 3).map(m => actionFor(m, m.imp));

  const learned = [
    ...as.filter(x => x.r.status === 'solid' && x.r.learned).map(x => x.r.learned!),
    ...as.filter(x => x.r.status !== 'solid' && x.r.learned).map(x => x.r.learned!),
    ...(f.review?.verdict === 'approved' ? [`Level approved${f.review.score != null ? `: score ${Math.round(f.review.score)}` : ''}`] : []),
  ].slice(0, 5);

  const noGaps = done > 0 && missedAll.length === 0;
  if (noGaps) {
    improve.push(STRETCH[f.goal ?? ''] ?? STRETCH.learn_fundamentals);
    improve.push({ action: 'Start the next level while it is fresh', how: 'Open the next level and do activity 1 today' });
  }

  const check = (() => {
    const src = acts.find(a => a.kind === 'learn' && Array.isArray(a.cfg.quiz)) ?? acts.find(a => a.kind === 'explore' && Array.isArray(a.cfg.questions));
    const q: any[] = src ? (src.kind === 'learn' ? src.cfg.quiz : src.cfg.questions) : [];
    const wrong = src ? wrongList(src.data) : [];
    const ordered = [...wrong.map(i => q[i]), ...q.filter((_, i) => !wrong.includes(i))].filter(x => x && Array.isArray(x.options)); // what you missed comes first
    return ordered.slice(0, 3).map(x => ({ q: cap(String(x.q)), a: cap(String(x.options[x.answer] ?? ''), 60) }));
  })();

  const next = acts.find(a => a.state !== 'completed' && a.state !== 'skipped');
  const scenario = f.levelState === 'approved' ? `Level approved${f.review?.score != null ? ` with a score of ${Math.round(f.review.score)}` : ''}. Use this card before the next level.`
    : f.levelState === 'submitted' ? 'Your proof is with the reviewer. Meanwhile, use this card to prepare.'
    : f.levelState === 'rejected' ? 'Changes were requested. Fix the first point, then resubmit.'
    : done === 0 && !acts.some(a => a.state === 'in_progress') ? 'You have not started this level yet. Begin with the Mission Briefing.'
    : next ? `You are on activity ${next.idx} of ${total}: ${labelOf(next)}. Finish it, then move on.` : 'All activities are done. Your proof or review is next.';

  return {
    title: `${f.journey} · Level ${f.levelIdx}`, subtitle: f.levelTitle, learner: f.learner, generatedOn: f.generatedOn,
    goalLabel: f.goal ? GOAL_LABEL[f.goal] ?? null : null, ring: { done, total },
    strip: as.map(({ a, r }) => ({ idx: a.idx, label: labelOf(a), status: r.status })),
    learned: learned.map(l => cap(l)), missed: missed.map(m => ({ text: cap(m.text), why: cap(m.why) })), improve: improve.map(i => ({ action: cap(i.action), how: cap(i.how) })), noGaps,
    lastTime: f.previous ? lastTime(f.previous, f) : [], plan: planOf(f.plan), scenario: cap(scenario), check, minutes: { spent: f.minutesSpent, est: f.estMinutes },
  };
}

/** The learner's own actions: open ones first, dropped ones hidden, at most five, short. */
const planOf = (plan: PlanItem[] | undefined): PlanItem[] => [...(plan ?? []).filter(a => a.status === 'open'), ...(plan ?? []).filter(a => a.status === 'done')].slice(0, 5).map(a => ({ text: cap(a.text), status: a.status }));

/** The previous level's open items, compared with this level by the same measure. What the learner planned comes first. */
function lastTime(prev: LevelFacts, now: LevelFacts): Pack['lastTime'] {
  const out: Pack['lastTime'] = [];
  const pr = prev.review, nr = now.review;
  if (pr) for (const [dim, v] of Object.entries(pr.rubric)) {
    if (dim === 'weighted_avg' || typeof v !== 'number' || v >= pr.passThreshold) continue;
    const cur = nr?.rubric[dim];
    if (typeof cur !== 'number') { out.push({ text: cap(`${cdim(dim)}: was ${v}, keep an eye on it`), status: 'new' }); continue; }
    out.push({ text: cap(`${cdim(dim)}: ${v} → ${cur}`), status: cur > v || cur >= (nr?.passThreshold ?? pr.passThreshold) ? 'improved' : 'still' });
  }
  const learn = (l: LevelFacts) => l.activities.find(a => a.kind === 'learn' && a.state === 'completed' && Number.isFinite(Number(a.data.score)));
  const pl = learn(prev), nl = learn(now);
  if (pl && Number(pl.data.score) < 85) out.push(nl ? { text: `Quiz: ${pl.data.score}% → ${nl.data.score}%`, status: Number(nl.data.score) > Number(pl.data.score) ? 'improved' : 'still' } : { text: `Quiz was ${pl.data.score}%`, status: 'new' });
  const rank = (x: { status: string }) => (x.status === 'still' ? 0 : x.status === 'new' ? 1 : 2);
  const planned = [...(prev.plan ?? []).filter(a => a.status === 'open'), ...(prev.plan ?? []).filter(a => a.status === 'done')]
    .map(a => ({ text: cap(`You planned: ${a.text}`), status: (a.status === 'done' ? 'improved' : 'still') as 'improved' | 'still' }));
  return [...planned, ...out.sort((a, b) => rank(a) - rank(b))].slice(0, 3);
}

export function buildActivityPack(f: LevelFacts, idx: number): ActivityPack | null {
  const a = f.activities.find(x => x.idx === idx);
  if (!a) return null;
  const r = assess(a, f);
  const extra = a.kind === 'proof' ? rubricMissed(f.review) : [];
  const missed = [...extra, ...(r.missed ? [r.missed] : [])].sort((x, y) => y.sev - x.sev).slice(0, 2);
  const improve = missed.length ? missed.map(m => actionFor(m, r.improve)) : [];
  if (!improve.length && a.state === 'completed') improve.push(STRETCH[f.goal ?? ''] ?? STRETCH.learn_fundamentals);
  return {
    title: a.title.replace(/^Build:\s*/, 'Build: '), levelTitle: `${f.journey} · Level ${f.levelIdx}`, learner: f.learner, generatedOn: f.generatedOn, goalLabel: f.goal ? GOAL_LABEL[f.goal] ?? null : null,
    status: r.status, did: r.did, learned: r.learned ? [cap(r.learned)] : [], missed: missed.map(m => ({ text: cap(m.text), why: cap(m.why) })), improve: improve.map(i => ({ action: cap(i.action), how: cap(i.how) })),
    time: `Planned about ${Number(a.cfg.estMinutes) || 20} minutes`,
  };
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
/** Words on the sheet (not counting the check-yourself page); the spec keeps this at or under 220. */
export function packWordCount(p: Pack): number {
  return [...p.learned, ...p.missed.flatMap(m => [m.text, m.why]), ...p.improve.flatMap(i => [i.action, i.how]), ...p.lastTime.map(l => l.text), p.scenario].reduce((n, s) => n + words(s), 0);
}

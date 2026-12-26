'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/client/api';
import { Tr } from '@/components/i18n/Tr';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

type Project = { title: string; repoUrl: string | null; deployedUrl: string | null; reflectionMd: string | null; state: string } | null;
type Task = { entryId: string; title: string; repoUrl: string | null; deployedUrl: string | null; reflection: string | null; done: boolean };
type Entry = { id: string; name: string; title: string; state: string };
type Props = { id: string; status: string; myProject: Project; feedback: { scores: { name: string; score: number }[]; comment: string }[]; peerTasks: Task[]; entries: Entry[]; result: { note: string | null } | null; canSubmit: boolean; canManage: boolean; canJudge: boolean };

const DIMS = ['problem', 'build', 'reflection'];
const EVEN = { problem: 3, build: 3, reflection: 3 };

/** One hackathon's working area: my own project, peer reviews, and the staff controls (docs/HACKATHON_INDIVIDUAL_SPEC.md). */
export function HackathonPanels({ id, status, myProject, feedback, peerTasks, entries, result, canSubmit, canManage, canJudge }: Props) {
  const t = useT();
  const router = useRouter();
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(myProject?.title ?? '');
  const [repo, setRepo] = useState(myProject?.repoUrl ?? '');
  const [demo, setDemo] = useState(myProject?.deployedUrl ?? '');
  const [reflection, setReflection] = useState(myProject?.reflectionMd ?? '');
  const [scores, setScores] = useState<Record<string, Record<string, number>>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [sure, setSure] = useState(false);
  const [places, setPlaces] = useState(['', '', '']);
  const [note, setNote] = useState('');
  const call = async (fn: () => Promise<unknown>, ok: string) => { setErr(''); setMsg(''); setBusy(true); try { await fn(); setMsg(ok); setSure(false); router.refresh(); } catch (e) { setErr((e as ApiError).message); } finally { setBusy(false); } };
  const setScore = (entryId: string, dim: string, v: number) => setScores(s => ({ ...s, [entryId]: { ...EVEN, ...(s[entryId] || {}), [dim]: v } }));

  const toJudge = entries.filter(e => e.state === 'submitted');
  const next = status === 'draft' ? { to: 'open', label: t('Open the hackathon'), about: t('It shows as open to learners. They can work on their projects but not submit yet.') }
    : status === 'open' || status === 'building' ? { to: 'submit', label: t('Open project submissions'), about: t('Each learner can now submit their own project.') }
    : status === 'submit' ? { to: 'review', label: t('Close submissions and start review'), about: t('No more projects can be submitted. Each project is given to two other learners for peer review.') }
    : status === 'review' && toJudge.length === 0 ? { to: 'closed', label: t('Close the hackathon'), about: t('No projects were submitted, so there is nothing to judge.') }
    : null;
  const picked = places.map((entryId, i) => ({ entryId, place: i + 1 })).filter(p => p.entryId);
  const placesOk = !!places[0] && !(places[2] && !places[1]) && new Set(picked.map(p => p.entryId)).size === picked.length;

  return (<div style={{ marginTop: 18, display: 'grid', gap: 18 }}>
    {err && <p className="callout warn small" role="alert"><Tv v={err} /></p>}
    {msg && <p className="callout ok small" role="status"><Tv v={msg} /></p>}
    {canManage && status !== 'closed' && <section className="card card-pad" aria-labelledby="run"><h2 className="h3" id="run"><Tr>Run this hackathon</Tr></h2>
      {next ? <>
        <p className="desc">{next.about} <Tr>This step cannot be undone.</Tr></p>
        <div className="row gap-8 wrap" style={{ marginTop: 10 }}>
          {!sure ? <button className="btn btn-gold btn-sm" type="button" onClick={() => setSure(true)}>{next.label}</button> : <>
            <button className="btn btn-gold btn-sm" type="button" disabled={busy} onClick={() => call(() => api(`/api/v1/hackathons/${id}/status`, { body: { status: next.to } }), 'Done. The hackathon has moved to the next step.')}><Tr>Yes, continue</Tr></button>
            <button className="btn btn-outline btn-sm" type="button" disabled={busy} onClick={() => setSure(false)}><Tr>Cancel</Tr></button>
          </>}
        </div>
      </> : <p className="desc"><Tr>Waiting for a judge. An instructor, mentor or reviewer picks the winners on this page, and that closes the hackathon.</Tr></p>}
    </section>}
    {canSubmit && <section className="card card-pad" aria-labelledby="mine"><h2 className="h3" id="mine"><Tr>My project</Tr></h2>
      {myProject && <p className="desc" style={{ marginTop: 10 }}><b>{myProject.title}</b> · <Tv v={myProject.state} /></p>}
      {['draft', 'open', 'building'].includes(status) && <p className="desc" style={{ marginTop: 10 }}><Tr>This is an individual hackathon: you build and submit your own project. The form appears here when submissions open.</Tr></p>}
      {['review', 'closed'].includes(status) && !myProject && <p className="desc" style={{ marginTop: 10 }}><Tr>Submissions are closed for this hackathon.</Tr></p>}
      {status === 'submit' && <form onSubmit={e => { e.preventDefault(); call(() => api(`/api/v1/hackathons/${id}/submit`, { body: { title, repoUrl: repo, deployedUrl: demo.trim() || undefined, reflectionMd: reflection } }), 'Project submitted. Good luck.'); }} style={{ display: 'grid', gap: 10, marginTop: 10 }}>
        <div><label className="field-label" htmlFor="entryTitle"><Tr>Project title</Tr></label><input id="entryTitle" className="input" value={title} onChange={e => setTitle(e.target.value)} maxLength={120} required /></div>
        <div><label className="field-label" htmlFor="entryRepo"><Tr>GitHub repository URL</Tr></label><input id="entryRepo" className="input" type="url" value={repo} onChange={e => setRepo(e.target.value)} placeholder={t('https://github.com/…')} required /></div>
        <div><label className="field-label" htmlFor="entryDemo"><Tr>Demo link (optional)</Tr></label><input id="entryDemo" className="input" type="url" value={demo} onChange={e => setDemo(e.target.value)} /></div>
        <div><label className="field-label" htmlFor="entryRef"><Tr>Reflection</Tr></label><textarea id="entryRef" className="textarea" rows={3} value={reflection} onChange={e => setReflection(e.target.value)} placeholder={t('What you built, what went wrong and what you learned')} required /></div>
        <div className="row gap-8 wrap" style={{ alignItems: 'center' }}><button className="btn btn-gold btn-sm" type="submit" disabled={busy}>{myProject ? <Tr>Update my project</Tr> : <Tr>Submit my project</Tr>}</button><span className="muted xs"><Tr>You can update it until submissions close.</Tr></span></div>
      </form>}
    </section>}
    {feedback.length > 0 && <section className="card card-pad" aria-labelledby="fb"><h2 className="h3" id="fb"><Tr>Feedback on your project</Tr></h2>
      <p className="desc"><Tr>From other learners, without their names. It does not change your points.</Tr></p>
      {feedback.map((f, i) => <article key={i} style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, marginTop: 10 }}>
        <p className="muted small">{f.scores.map((s, k) => <span key={s.name}>{k > 0 && ' · '}<Tv v={s.name} /> {s.score}/5</span>)}</p>
        <p className="desc" style={{ whiteSpace: 'pre-wrap' }}>{f.comment}</p>
      </article>)}
    </section>}
    {peerTasks.length > 0 && <section className="card card-pad" aria-labelledby="peer"><h2 className="h3" id="peer"><Tr>Peer reviews assigned to you</Tr></h2>
      <p className="desc"><Tr>Structured feedback only — peer scores never decide winners. Judges decide.</Tr></p>
      {peerTasks.map(t => <article key={t.entryId} style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, marginTop: 10 }}>
        <b>{t.title || <Tr>Untitled entry</Tr>}</b>
        {t.repoUrl && <div><a href={t.repoUrl} target="_blank" rel="noopener noreferrer nofollow"><Tr>Repo ↗</Tr></a></div>}
        {t.deployedUrl && <div><a href={t.deployedUrl} target="_blank" rel="noopener noreferrer nofollow"><Tr>Demo ↗</Tr></a></div>}
        {t.reflection && <p className="desc"><Tv v={t.reflection} /></p>}
        {t.done ? <p className="callout ok small"><Tr>Submitted. Thank you.</Tr></p> : status === 'review' && <form onSubmit={e => { e.preventDefault(); const s = { ...EVEN, ...(scores[t.entryId] || {}) }; call(() => api(`/api/v1/hackathons/${id}/peer-reviews`, { body: { entryId: t.entryId, scores: s, comment: comments[t.entryId] || '' } }), 'Peer review submitted.'); }} style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>{DIMS.map(d => <label key={d}><Tv v={d} /> <select value={(scores[t.entryId] || EVEN)[d as keyof typeof EVEN]} onChange={e => setScore(t.entryId, d, Number(e.target.value))} aria-label={`${d} score 1 to 5`}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}</select></label>)}</div>
          <label><Tr>Feedback (20+ characters)</Tr><textarea className="input" rows={2} value={comments[t.entryId] || ''} onChange={e => setComments(c => ({ ...c, [t.entryId]: e.target.value }))} required /></label>
          <div><button className="btn btn-outline btn-sm" type="submit" disabled={busy}><Tr>Send peer review</Tr></button></div>
        </form>}
      </article>)}
    </section>}
    {result && <section className="card card-pad" aria-labelledby="res"><h2 className="h3" id="res"><Tr>Results</Tr></h2><p className="desc">{result.note || <Tr>Judging is complete.</Tr>}</p></section>}
    {canJudge && status === 'review' && toJudge.length > 0 && <section className="card card-pad" aria-labelledby="judge"><h2 className="h3" id="judge"><Tr>Judge</Tr></h2>
      <p className="desc"><Tr>Open the projects on the board below, then pick the winners. Everyone who submitted gets 10 points and first place gets 25 more. This closes the hackathon and cannot be undone.</Tr></p>
      <form onSubmit={e => { e.preventDefault(); call(() => api(`/api/v1/hackathons/${id}/decide`, { body: { placements: picked, note: note.trim() || undefined } }), 'Results published.'); }} style={{ display: 'grid', gap: 10, marginTop: 10 }}>
        {[t('First place'), t('Second place (optional)'), t('Third place (optional)')].slice(0, Math.min(3, toJudge.length)).map((label, i) => <div key={i}><label className="field-label" htmlFor={`place${i}`}>{label}</label>
          <select id={`place${i}`} className="input" value={places[i]} onChange={e => setPlaces(p => p.map((x, k) => (k === i ? e.target.value : x)))} required={i === 0}>
            <option value="">—</option>{toJudge.map(e => <option key={e.id} value={e.id}>{e.title} · {e.name}</option>)}
          </select></div>)}
        <div><label className="field-label" htmlFor="judgeNote"><Tr>Message to everyone (optional)</Tr></label><textarea id="judgeNote" className="textarea" rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></div>
        <div><button className="btn btn-gold btn-sm" type="submit" disabled={busy || !placesOk}><Tr>Publish results</Tr></button></div>
      </form>
    </section>}
  </div>);
}

'use client';
/** The six-step setup checklist (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §5). Links to the screens that already exist. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CheckCircle2, Circle, Lock, MinusCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/client/api';
import type { Step } from '@/lib/domain/setupCore';

type Status = { steps: Step[]; ready: boolean; doneCount: number; total: number; next: string | null };
type Offer = { slug: string; title: string; description: string | null; levels: number };
const ICON = { done: CheckCircle2, next: Circle, blocked: Lock, optional: MinusCircle } as const;
const LABEL = { done: 'Done', next: 'Next', blocked: 'Blocked', optional: 'Optional' } as const;
const BUTTON: Record<string, string> = { institution: 'Open institution', courses: 'Open courses', cohorts: 'Open cohorts', content: 'Open day materials', people: 'Open people', launch: 'Open cohorts' };

export function SetupChecklist({ status, offerable, institution }: { status: Status; offerable: Offer[]; institution: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState('');
  const next = status.steps.find(s => s.id === status.next) ?? null; // the first step still to do
  const offer = async (slug: string, title: string) => {
    setBusy(slug); setMsg('');
    try { await api('/api/v1/settings/courses/offer', { body: { slug } }); setMsg(`${title} is now offered at ${institution}.`); router.refresh(); }
    catch (e) { setMsg(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'); }
    setBusy('');
  };
  return (
    <div className="stack gap-12" style={{ maxWidth: 820 }}>
      <div className="card card-pad row gap-12 wrap" role="status" style={{ alignItems: 'center' }}>
        <b>{status.doneCount} of {status.total} steps done</b>
        <progress value={status.doneCount} max={status.total} aria-label="Setup progress" style={{ flex: 1, minWidth: 120 }} />
        {status.ready && <span className="badge badge-gold">Ready for learners</span>}
        {next ? <Link className="btn btn-gold btn-sm" href={next.href}>Next: {next.title} →</Link>
          : <Link className="btn btn-gold btn-sm" href="/settings/cohorts">Setup complete · Share the batch link</Link>}
      </div>
      {msg && <p className="callout small" role="status">{msg}</p>}
      <ol className="stack gap-12" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {status.steps.map(s => { const I = ICON[s.state]; return (
          <li key={s.id} className="card card-pad stack gap-8" style={s.state === 'next' ? { borderColor: 'var(--gold, #E8B94F)' } : s.state === 'blocked' ? { opacity: .72 } : undefined}>
            <div className="row gap-12 wrap" style={{ alignItems: 'center' }}>
              <I size={20} aria-hidden="true" color={s.state === 'done' ? 'var(--success, #1a7f4b)' : undefined} />
              <h2 className="h4" style={{ margin: 0, flex: 1 }}>{s.n}. {s.title}</h2>
              <span className={`badge ${s.state === 'done' ? 'badge-success' : s.state === 'next' ? 'badge-gold' : ''}`}>{LABEL[s.state]}</span>
              {s.state !== 'blocked' && <Link className={`btn btn-sm ${s.state === 'next' ? 'btn-gold' : 'btn-outline'}`} href={s.href}>{s.state === 'next' ? `${BUTTON[s.id]} →` : BUTTON[s.id]}</Link>}
            </div>
            <p className="small text-2" style={{ margin: 0 }}>{s.reason}</p>
            {s.id === 'courses' && s.state !== 'blocked' && offerable.length > 0 && (
              <div className="stack gap-8">
                <div className="field-label">Offer from the catalogue</div>
                <div className="course-grid">{offerable.map(o => (
                  <div key={o.slug} className="course-card" style={{ cursor: 'default' }}>
                    <span className="course-body"><span className="course-title">{o.title}</span>
                      <span className="small text-2 course-desc">{o.description || `${o.levels} levels`}</span>
                      <span className="xs muted course-foot">{o.levels} levels</span></span>
                    <button className="btn btn-soft btn-sm" type="button" disabled={!!busy} onClick={() => offer(o.slug, o.title)}>{busy === o.slug ? 'Offering…' : 'Offer this course'}</button>
                  </div>
                ))}</div>
              </div>
            )}
          </li>); })}
      </ol>
    </div>
  );
}

import Link from 'next/link';
import { requireCtx } from '@/lib/server/context';
import { adminGetIssue, assignableStaff } from '@/lib/domain/issues';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { IssueDetailAdmin } from '@/components/feedback/IssueDetailAdmin';
import { fmtDay, issueLabel, issueTone, severityTone, SEVERITY_LABEL } from '@/components/feedback/labels';

export const metadata = { title: 'Report' };

async function AdminIssue({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireCtx(); const { id } = await params;
  const [{ issue: i }, staff] = await Promise.all([adminGetIssue(ctx, id), assignableStaff(ctx)]);
  return (<>
    <p style={{ margin: '0 0 8px' }}><Link className="link small" href="/admin/issues">← <Tr>Issues board</Tr></Link></p>
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
      <article className="card card-pad stack gap-12">
        <h1 id="pageTitle" className="h2" style={{ margin: 0 }}>{i.title}</h1>
        <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
          <span className={`badge ${issueTone(i.status)}`}><Tv v={issueLabel(i.status)} /></span>
          <span className={`badge ${severityTone(i.severity)} xs`}><Tv v={SEVERITY_LABEL[i.severity] ?? i.severity} /></span>
          <span className="muted small">{i.reporter} · {fmtDay(i.createdAt)}{i.reopenCount > 0 && <> · {i.reopenCount}× <Tr>reopened</Tr></>}</span>
        </div>
        <section><h2 className="h3"><Tr>What happened</Tr></h2><p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{i.actual}</p></section>
        {i.expected && <section><h2 className="h3"><Tr>What they expected</Tr></h2><p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{i.expected}</p></section>}
        <dl className="stack gap-8 small" style={{ margin: 0 }}>
          {i.pageUrl && <div><dt className="muted"><Tr>Page</Tr></dt><dd style={{ margin: 0 }}>{i.pageUrl}</dd></div>}
          {i.role && <div><dt className="muted"><Tr>Role</Tr></dt><dd style={{ margin: 0 }}>{i.role}</dd></div>}
          {i.device && <div><dt className="muted"><Tr>Device</Tr></dt><dd style={{ margin: 0 }}>{[i.device.browser, i.device.version, i.device.os, i.device.screen].filter(Boolean).join(' · ')}</dd></div>}
          {i.lastError && <div><dt className="muted"><Tr>Last error</Tr></dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}><code>{i.lastError}</code></dd></div>}
        </dl>
        {i.files.length > 0 && <div className="row gap-8 wrap">{i.files.map(fid => <a key={fid} href={`/api/v1/files/${fid}`} target="_blank" rel="noopener noreferrer"><img src={`/api/v1/files/${fid}`} alt="" width={120} height={80} style={{ objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} /></a>)}</div>}
        {i.history.length > 0 && <section><h2 className="h3"><Tr>History</Tr></h2><ol className="stack gap-8" style={{ paddingLeft: 18, margin: 0 }}>{i.history.map((h, n) => <li key={n}><b><Tv v={issueLabel(h.to)} /></b> <span className="muted small">· {fmtDay(h.at)}</span>{h.note && <span className="small"> · {h.note}</span>}</li>)}</ol></section>}
      </article>
      <IssueDetailAdmin id={i.id} status={i.status} severity={i.severity} assigneeId={i.assigneeId} releaseRef={i.releaseRef} staff={staff} notes={i.notes} />
    </div>
  </>);
}
export default guarded(AdminIssue);

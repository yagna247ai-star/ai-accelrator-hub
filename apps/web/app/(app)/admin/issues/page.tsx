import Link from 'next/link';
import { requireCtx } from '@/lib/server/context';
import { adminListIssues, adminListIssuesSchema } from '@/lib/domain/issues';
import { ISSUE_STATUSES } from '@/lib/domain/feedbackCore';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { getT } from '@/lib/i18n/server';
import { fmtDay, issueLabel, issueTone, severityTone, SEVERITY_LABEL } from '@/components/feedback/labels';

export const metadata = { title: 'Issues board' };
type SP = { status?: string; severity?: string; q?: string; page?: string };

/** Issues board: blockers first, then newest. Filter by status or severity. */
async function AdminIssues({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireCtx(); const t = await getT();
  const sp = await searchParams;
  const parsed = adminListIssuesSchema.safeParse({ status: sp.status, severity: sp.severity, q: sp.q, page: sp.page });
  const f = parsed.success ? parsed.data : adminListIssuesSchema.parse({});
  const { issues, counts, hasMore, page } = await adminListIssues(ctx, f);
  const href = (o: { status?: string | null; page?: number }) => {
    const p = new URLSearchParams(); const status = o.status === undefined ? f.status : o.status;
    if (status) p.set('status', status); if (f.severity) p.set('severity', f.severity); if (f.q) p.set('q', f.q); if (o.page && o.page > 1) p.set('page', String(o.page));
    const s = p.toString(); return s ? `/admin/issues?${s}` : '/admin/issues';
  };
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Issues board</Tr></h1><p className="desc"><Tr>Problems your learners reported. Blockers come first.</Tr></p></section>
    <nav className="tabs-line" aria-label={t('Status')} style={{ marginTop: 14, flexWrap: 'wrap' }}>
      <Link href={href({ status: null })} aria-current={!f.status ? 'page' : undefined}><Tr>All</Tr> ({total})</Link>
      {ISSUE_STATUSES.map(s => <Link key={s} href={href({ status: s })} aria-current={f.status === s ? 'page' : undefined}><Tv v={issueLabel(s)} /> ({counts[s] ?? 0})</Link>)}
    </nav>
    <form method="get" action="/admin/issues" className="row gap-8 wrap" style={{ marginTop: 14 }} role="search">
      {f.status && <input type="hidden" name="status" value={f.status} />}
      <input className="input" type="search" name="q" defaultValue={f.q ?? ''} maxLength={100} placeholder={t('Search reports')} aria-label={t('Search reports')} style={{ maxWidth: 320 }} />
      <select className="select" name="severity" defaultValue={f.severity ?? ''} aria-label={t('Severity')} style={{ maxWidth: 160 }}>
        <option value="">{t('Any severity')}</option>{Object.entries(SEVERITY_LABEL).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
      <button className="btn btn-outline btn-sm" type="submit"><Tr>Filter</Tr></button>
    </form>
    {issues.length ? <div className="table-wrap card" style={{ marginTop: 16 }}><table className="table">
      <thead><tr><th scope="col"><Tr>Report</Tr></th><th scope="col"><Tr>Severity</Tr></th><th scope="col"><Tr>Status</Tr></th><th scope="col"><Tr>From</Tr></th><th scope="col"><Tr>Assigned to</Tr></th><th scope="col"><Tr>Date</Tr></th></tr></thead>
      <tbody>{issues.map(i => <tr key={i.id}>
        <td><Link className="link" href={`/admin/issues/${i.id}`}>{i.title}</Link></td>
        <td><span className={`badge ${severityTone(i.severity)}`}><Tv v={SEVERITY_LABEL[i.severity] ?? i.severity} /></span></td>
        <td><span className={`badge ${issueTone(i.status)}`}><Tv v={issueLabel(i.status)} /></span></td>
        <td>{i.reporter}</td><td>{i.assignee ?? '—'}</td><td>{fmtDay(i.createdAt)}</td></tr>)}</tbody>
    </table></div> : <p className="callout" style={{ marginTop: 16 }}><Tr>No reports match.</Tr></p>}
    {(page > 1 || hasMore) && <nav className="row gap-8" aria-label={t('Pages')} style={{ marginTop: 16 }}>
      {page > 1 && <Link className="btn btn-outline btn-sm" href={href({ page: page - 1 })}><Tr>Newer</Tr></Link>}
      {hasMore && <Link className="btn btn-outline btn-sm" href={href({ page: page + 1 })}><Tr>More reports</Tr></Link>}
    </nav>}
  </>);
}
export default guarded(AdminIssues);

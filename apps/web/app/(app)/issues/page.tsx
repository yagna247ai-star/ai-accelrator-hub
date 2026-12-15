import Link from 'next/link';
import { requireCtx } from '@/lib/server/context';
import { myIssues } from '@/lib/domain/issues';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';
import { Tv } from '@/components/i18n/Tv';
import { fmtDay, issueLabel, issueTone, severityTone, SEVERITY_LABEL } from '@/components/feedback/labels';

export const metadata = { title: 'Report a Problem' };

/** My reports: what I sent and where each one stands. New reports start from the "Report a problem" button on every page. */
async function Issues() {
  const ctx = await requireCtx();
  const { issues } = await myIssues(ctx);
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Report a Problem</Tr></h1>
      <p className="desc"><Tr>Something broken or confusing? Use the Report a problem button at the bottom right of any page. Your reports and their progress are listed here. Only you and the institution team can see them.</Tr></p></section>
    {!issues.length && <p className="callout" style={{ marginTop: 18 }}><Tr>You have not sent any reports.</Tr></p>}
    <ul className="stack gap-12" style={{ listStyle: 'none', padding: 0, margin: '16px 0 0' }}>
      {issues.map(i => (
        <li key={i.id} className="card card-pad stack gap-8">
          <Link className="link" href={`/issues/${i.id}`} style={{ fontWeight: 600 }}>{i.title}</Link>
          <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
            <span className={`badge ${issueTone(i.status)}`}><Tv v={issueLabel(i.status)} /></span>
            <span className={`badge ${severityTone(i.severity)} xs`}><Tv v={SEVERITY_LABEL[i.severity] ?? i.severity} /></span>
            <span className="muted small">{fmtDay(i.createdAt)}</span>
            {i.canVerify && <span className="small"><b><Tr>Is it working now?</Tr></b></span>}
          </div>
        </li>
      ))}
    </ul>
  </>);
}
export default guarded(Issues);

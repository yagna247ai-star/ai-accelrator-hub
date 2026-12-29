import { requirePerm, hasPerm } from '@/lib/server/context';
import { proofChecks } from '@/lib/domain/proofConfirm';
import { ProofChecker } from '@/components/staff/ProofChecker';
import { guarded } from '@/lib/server/page';

export const metadata = { title: 'Screenshot proofs' };
async function ProofReview() {
  const ctx = await requirePerm('review:read');
  const items = await proofChecks(ctx);
  return (<>
    <section className="ph ph-plain"><span className="eyebrow">Review</span><h1 id="pageTitle">Screenshot proofs</h1><p className="desc">{items.length} to check. These were accepted and earned their points, but the AI check said no, was not sure, or did not run.</p></section>
    <div style={{ marginTop: 20 }}><ProofChecker items={items.map(({ fileId, learner, level, title, source, reason }) => ({ fileId, learner, level, title, source, reason }))} canDecide={hasPerm(ctx, 'review:decide')} /></div>
  </>);
}

export default guarded(ProofReview);

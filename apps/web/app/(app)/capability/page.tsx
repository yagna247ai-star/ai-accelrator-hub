import { requireCtx } from '@/lib/server/context';
import { assertAdultLearner } from '@/lib/domain/profileTools';
import { CapabilityClaims } from '@/components/capability/CapabilityClaims';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';

export const metadata = { title: 'Skills from your resume' };
async function Page() {
  await assertAdultLearner(await requireCtx());
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Skills from your resume</Tr></h1><p className="desc"><Tr>Paste your resume. We match it to the skills in this journey and keep only those matches. The text itself is not stored.</Tr></p></section>
    <div style={{ marginTop: 18, maxWidth: 900 }}><CapabilityClaims /></div>
  </>);
}
export default guarded(Page);

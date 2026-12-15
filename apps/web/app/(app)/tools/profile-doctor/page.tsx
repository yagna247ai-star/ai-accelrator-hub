import { requireCtx } from '@/lib/server/context';
import { assertAdultLearner } from '@/lib/domain/profileTools';
import { ProfileDoctor } from '@/components/tools/ProfileDoctor';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';

export const metadata = { title: 'Profile Doctor' };
async function Page() {
  await assertAdultLearner(await requireCtx());
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Profile Doctor</Tr></h1><p className="desc"><Tr>Paste your resume and, if you have one, your LinkedIn profile text. You get a score, a fix list and what you have done here but not yet written down. Nothing is stored.</Tr></p></section>
    <div style={{ marginTop: 18, maxWidth: 900 }}><ProfileDoctor /></div>
  </>);
}
export default guarded(Page);

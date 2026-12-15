import { requireCtx } from '@/lib/server/context';
import { assertAdultLearner } from '@/lib/domain/profileTools';
import { ProfileSite } from '@/components/tools/ProfileSite';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';

export const metadata = { title: 'Profile to Web Page' };
async function Page() {
  await assertAdultLearner(await requireCtx());
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Profile to Web Page</Tr></h1><p className="desc"><Tr>Turn your resume or LinkedIn text into a highlighted one-page website. Preview it, download the file, and host it free on GitHub Pages.</Tr></p></section>
    <div style={{ marginTop: 18, maxWidth: 1000 }}><ProfileSite /></div>
  </>);
}
export default guarded(Page);

import { requireCtx } from '@/lib/server/context';
import { getKit } from '@/lib/domain/proofPage';
import { ElevateKit } from '@/components/career/ElevateKit';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';

export const metadata = { title: 'Elevate my profile' };
async function Elevate() {
  const ctx = await requireCtx();
  const kit = await getKit(ctx);
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Elevate my profile</Tr></h1><p className="desc"><Tr>Turn the work you have done here into a LinkedIn profile, a GitHub profile and a shareable Proof Page for managers and recruiters. Everything is written from your reviewed work; you add the numbers.</Tr></p></section>
    <div style={{ marginTop: 18, maxWidth: 900 }}><ElevateKit kit={JSON.parse(JSON.stringify(kit))} /></div>
  </>);
}
export default guarded(Elevate);

import { guarded } from '@/lib/server/page';
import { requireCtx } from '@/lib/server/context';
import { Tr } from '@/components/i18n/Tr';
import { IdeaForm } from '@/components/feedback/IdeaForm';
import { PrivacyNote } from '@/components/feedback/PrivacyNote';

export const metadata = { title: 'Share an idea' };

async function NewIdea() {
  await requireCtx();
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Share an idea</Tr></h1><p className="desc"><Tr>One idea at a time. A clear title helps others find it and back it.</Tr></p></section>
    <div style={{ marginTop: 16, maxWidth: 720 }}><IdeaForm><PrivacyNote kind="idea" /></IdeaForm></div>
  </>);
}
export default guarded(NewIdea);

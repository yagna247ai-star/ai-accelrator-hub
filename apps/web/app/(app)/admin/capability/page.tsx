import { requirePerm } from '@/lib/server/context';
import { CapabilityStaff } from '@/components/capability/CapabilityStaff';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';

export const metadata = { title: 'Skills and tiers' };
export const dynamic = 'force-dynamic';

/** docs/CAPABILITY_PLACEMENT_SPEC.md §3.4, §3.8, §3.9: tier templates and the learners' matrix (cohort:read; edits need cohort:manage). */
async function Page() {
  await requirePerm('cohort:read');
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Skills and tiers</Tr></h1><p className="desc"><Tr>Each module of the Data Analytics journey has an advanced version: the same checks and points with fewer hints. Learners whose main-skill score meets the threshold get it when they first open the module. You can move anyone up or down.</Tr></p></section>
    <div style={{ marginTop: 18 }}><CapabilityStaff /></div>
  </>);
}
export default guarded(Page);

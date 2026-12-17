import { requirePerm } from '@/lib/server/context';
import { prisma } from '@/lib/prisma';
import { CapabilityClaims } from '@/components/capability/CapabilityClaims';
import { CapabilityMatrix } from '@/components/capability/CapabilityMatrix';
import { guarded } from '@/lib/server/page';
import { Tr } from '@/components/i18n/Tr';

export const metadata = { title: 'Your skills' };
/**
 * docs/CAPABILITY_PLACEMENT_SPEC.md §3.8, §3.9: every learner rates their skills and takes placement checks (AC-15);
 * the resume section (docs/CAPABILITY_CLAIMS_SPEC.md) stays for adults only.
 */
async function Page() {
  const ctx = await requirePerm('learn:self');
  const minor = !!(await prisma.userSetting.findFirst({ where: { userId: ctx.userId, ageBand: { not: 'adult' } }, select: { id: true } }));
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Your skills</Tr></h1><p className="desc"><Tr>Rate yourself, take a short check for each skill, and see your score. A high score gives you the advanced version of a module: fewer hints, the same points, and a gold badge.</Tr></p></section>
    <div style={{ marginTop: 18, maxWidth: 900 }} className="stack gap-24">
      <CapabilityMatrix />
      {!minor && <section className="stack gap-12">
        <h2 className="h3"><Tr>Skills from your resume</Tr></h2>
        <p className="muted small"><Tr>Paste your resume. We match it to the skills in this journey and keep only those matches. The text itself is not stored.</Tr></p>
        <CapabilityClaims />
      </section>}
    </div>
  </>);
}
export default guarded(Page);

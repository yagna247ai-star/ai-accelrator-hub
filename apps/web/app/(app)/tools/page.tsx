import Link from 'next/link';
import { requireCtx } from '@/lib/server/context';
import { prisma } from '@/lib/prisma';
import { TOOLS } from '@/lib/tools/registry';
import { guarded } from '@/lib/server/page';
import { hiddenModules } from '@/lib/domain/customize';
import { isOff } from '@/lib/domain/customizeCore';
import { Tr } from '@/components/i18n/Tr';

export const metadata = { title: 'Tools to Elevate Your Skills' };
async function Tools() {
  const ctx = await requireCtx();
  const minor = !!(await prisma.userSetting.findFirst({ where: { userId: ctx.userId, ageBand: { not: 'adult' } }, select: { id: true } }));
  const off = await hiddenModules(ctx.tenantId);
  const tools = TOOLS.filter(t => !isOff(off, `tools.${t.id}`)); // Settings, Customize
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle"><Tr>Tools to Elevate Your Skills</Tr></h1><p className="desc"><Tr>Practical tools that turn the work you do here into a stronger resume, LinkedIn profile and website. Nothing you paste is stored.</Tr></p></section>
    {minor ? <p className="callout warn" style={{ marginTop: 18 }}><Tr>These tools are for learners aged 18 and over.</Tr></p> : (
      <div style={{ marginTop: 18, display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))' }}>
        {tools.length === 0 && <p className="small muted"><Tr>No tools are turned on for your institution.</Tr></p>}
        {tools.map(t => t.status === 'ready'
          ? <Link key={t.id} href={t.href} className="card card-pad stack gap-8" style={{ textDecoration: 'none', color: 'inherit' }}><b><Tr>{t.title}</Tr></b><span className="small muted"><Tr>{t.promise}</Tr></span></Link>
          : <div key={t.id} className="card card-pad stack gap-8" style={{ opacity: 0.6 }} aria-disabled="true"><b><Tr>{t.title}</Tr></b><span className="small muted"><Tr>{t.promise}</Tr></span><span className="xs"><Tr>Coming soon</Tr></span></div>)}
      </div>)}
  </>);
}
export default guarded(Tools);

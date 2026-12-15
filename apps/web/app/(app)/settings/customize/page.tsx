import { requireCtx } from '@/lib/server/context';
import { forbidden } from '@/lib/server/errors';
import { guarded } from '@/lib/server/page';
import { getCustomize, canCustomize } from '@/lib/domain/customize';
import { CustomizeSettings } from '@/components/settings/CustomizeSettings';

export const metadata = { title: 'Customize' };
async function Customize() {
  const ctx = await requireCtx();
  if (!canCustomize(ctx)) throw forbidden();
  const c = await getCustomize(ctx);
  return (<>
    <section className="ph ph-plain"><h1 id="pageTitle">Customize</h1><p className="desc">Turn modules and sub-modules on or off for {ctx.tenantName}. Everything is on by default.</p></section>
    <div style={{ marginTop: 18 }}><CustomizeSettings initial={c.hidden} modules={c.modules} /></div>
  </>);
}
export default guarded(Customize);

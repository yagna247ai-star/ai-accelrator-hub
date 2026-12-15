'use client';
/** Settings → Customize: modules and sub-modules on or off (docs/CUSTOMIZE_MODULES_SPEC.md). Click a module to open its sub-modules. */
import { useState } from 'react';
import { ChevronDown, ChevronRight, Check } from 'lucide-react';
import { api, ApiError } from '@/lib/client/api';
import { isOff, toggleKey } from '@/lib/domain/customizeCore';

type Mod = { key: string; label: string; info: string; required: boolean; subs: { key: string; label: string }[] };
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function CustomizeSettings({ initial, modules }: { initial: string[]; modules: (Mod & { on: boolean })[] }) {
  const [saved, setSaved] = useState(initial);
  const [hidden, setHidden] = useState(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = !same(hidden, saved);
  const flip = (key: string, on: boolean) => { setMsg(null); setHidden(h => toggleKey(h, key, on)); };
  const save = async () => {
    setBusy(true); setMsg(null);
    try { const r = await api<{ hidden: string[] }>('/api/v1/settings/customize', { method: 'PUT', body: { hidden } }); setSaved(r.hidden); setHidden(r.hidden); setMsg({ ok: true, text: 'Saved. The menu now matches.' }); }
    catch (e) { setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Could not save. Please try again.' }); }
    finally { setBusy(false); }
  };
  return (
    <section className="card card-pad stack gap-12" aria-labelledby="custTitle">
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div><h2 className="h3" id="custTitle">Modules &amp; Sub-modules</h2>
          <p className="small text-2" style={{ margin: '4px 0 0' }}>Click a module to see its sub-modules. Hidden items disappear from the menu and their pages close. Nothing is deleted: turn it back on and it returns. Required modules cannot be hidden.</p></div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {msg && <span className={msg.ok ? 'small' : 'field-err'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</span>}
          <button type="button" className="btn btn-sm" onClick={() => { setHidden(saved); setMsg(null); }} disabled={busy || !dirty}>Reset</button>
          <button type="button" className="btn btn-gold btn-sm" onClick={save} disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save Changes'}</button>
        </div>
      </div>
      <ul className="stack" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {modules.map(m => {
          const on = !isOff(hidden, m.key); const isOpen = open === m.key && m.subs.length > 0;
          return (
            <li key={m.key} style={{ borderTop: '1px solid var(--line, #e5e7eb)', padding: '10px 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button type="button" onClick={() => m.subs.length > 0 && setOpen(isOpen ? null : m.key)} aria-expanded={m.subs.length ? isOpen : undefined} disabled={m.subs.length === 0}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, background: 'none', border: 0, padding: 0, cursor: m.subs.length ? 'pointer' : 'default', textAlign: 'left', color: 'inherit', font: 'inherit' }}>
                  {m.subs.length > 0 ? (isOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />) : <span style={{ width: 16 }} />}
                  <b>{m.label}</b>
                  {m.required && <span className="badge">Required</span>}
                  {m.subs.length > 0 && <span className="badge">{m.subs.filter(s => !isOff(hidden, s.key)).length}/{m.subs.length}</span>}
                  <span className="small muted">{m.info}</span>
                </button>
                <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', cursor: m.required ? 'not-allowed' : 'pointer' }}>
                  <span className="sr-only">{m.label}</span>
                  <input type="checkbox" role="switch" checked={on} disabled={m.required || busy} onChange={e => flip(m.key, e.target.checked)} style={{ width: 18, height: 18 }} />
                </label>
              </div>
              {isOpen && (
                <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', margin: '10px 0 0 24px' }}>
                  {m.subs.map(s => { const sOn = !isOff(hidden, s.key); return (
                    <button key={s.key} type="button" aria-pressed={sOn} disabled={busy} onClick={() => flip(s.key, !sOn)} className="btn btn-sm"
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', opacity: sOn ? 1 : 0.55 }}>
                      <span>{s.label}</span>{sOn && <Check size={14} aria-hidden />}
                    </button>); })}
                </div>
              )}
            </li>);
        })}
      </ul>
    </section>
  );
}

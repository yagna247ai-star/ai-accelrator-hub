'use client';
/**
 * The floating "Report a problem" button. It remembers the last script error the browser raised, in memory only
 * (nothing is stored or sent until the person sends a report and leaves the tick box on).
 */
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Bug, X } from 'lucide-react';
import { useT } from '@/components/i18n/I18nProvider';
import { ReportForm } from './ReportForm';

export function ReportButton() {
  const t = useT(); const path = usePathname() || '/';
  const [open, setOpen] = useState(false); const [lastError, setLastError] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onErr = (e: ErrorEvent) => setLastError(String(e.message || 'Script error').slice(0, 500));
    const onRej = (e: PromiseRejectionEvent) => setLastError(String((e.reason && (e.reason.message || e.reason)) || 'Unhandled promise rejection').slice(0, 500));
    window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onRej);
    return () => { window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onRej); };
  }, []);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (<>
    <button type="button" className="btn btn-soft btn-sm" aria-haspopup="dialog" aria-expanded={open} data-testid="report-button" onClick={() => setOpen(true)}
      style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 80, boxShadow: '0 2px 10px rgba(0,0,0,.18)' }}><Bug size={14} aria-hidden="true" />{t('Report a problem')}</button>
    {open && <>
      <div onClick={() => setOpen(false)} aria-hidden="true" style={{ position: 'fixed', inset: 0, background: 'rgba(10,15,30,.35)', zIndex: 90 }} />
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="reportT" className="card"
        style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(480px, 100vw)', zIndex: 91, borderRadius: 0, overflowY: 'auto', padding: '18px 20px 28px', outline: 'none' }}>
        <div className="row between" style={{ alignItems: 'center', marginBottom: 10 }}>
          <h2 id="reportT" className="h3" style={{ margin: 0 }}>{t('Report a problem')}</h2>
          <button className="icon-btn" type="button" aria-label={t('Close')} onClick={() => setOpen(false)}><X size={18} /></button>
        </div>
        <ReportForm pagePath={path} lastError={lastError} onCancel={() => setOpen(false)} />
      </div>
    </>}
  </>);
}

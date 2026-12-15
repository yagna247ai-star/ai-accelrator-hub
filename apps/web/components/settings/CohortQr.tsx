'use client';
/** A QR code for a cohort's batch link, drawn in the browser so nothing about the learners leaves the page. */
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function CohortQr({ link, name }: { link: string; name: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { let live = true; QRCode.toDataURL(link, { margin: 1, width: 240 }).then(u => { if (live) setSrc(u); }).catch(() => { if (live) setSrc(null); }); return () => { live = false; }; }, [link]);
  return (
    <div className="stack gap-8" style={{ alignItems: 'center' }}>
      {src ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={src} width={240} height={240} alt={`QR code that opens sign-up for ${name}`} /> : <p className="muted small">Making the QR code…</p>}
      <p className="xs muted" style={{ wordBreak: 'break-all', textAlign: 'center' }}>{link}</p>
      {src && <a className="btn btn-outline btn-sm" href={src} download={`${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-qr.png`}>Download QR</a>}
    </div>
  );
}

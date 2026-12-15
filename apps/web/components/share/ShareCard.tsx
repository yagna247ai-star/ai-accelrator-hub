'use client';
/** "Share your win" (docs/MILESTONE_FEED_SPEC.md): the congratulation, a ready picture, editable post text, and one-tap
 *  sharing. Posting is always the learner's own action: we open each network with the text filled in, and the learner
 *  adds the downloaded picture. Nothing is posted for them. */
import { useEffect, useState } from 'react';
import { Download, Copy, Share2, Check } from 'lucide-react';
import { api, ApiError } from '@/lib/client/api';
import { useT } from '@/components/i18n/I18nProvider';
import { Tv } from '@/components/i18n/Tv';

type Data = { encouragement: { headline: string; message: string; nudge: string }; text: { long: string; short: string }; card: { levelIdx: number; levelTitle: string } };

export function ShareCard({ levelId }: { levelId: string }) {
  const t = useT();
  const [d, setD] = useState<Data | null>(null); const [err, setErr] = useState('');
  const [text, setText] = useState(''); const [short, setShort] = useState(false); const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const img = `/api/v1/share/levels/${levelId}/image`;

  useEffect(() => { api<Data>(`/api/v1/share/levels/${levelId}`).then(r => { setD(r); setText(r.text.long); }).catch(e => setErr((e as ApiError).message)); }, [levelId]);
  useEffect(() => { setCanShare(typeof navigator !== 'undefined' && typeof navigator.share === 'function'); }, []);
  useEffect(() => { if (d) setText(short ? d.text.short : d.text.long); }, [short, d]);

  const enc = encodeURIComponent(text);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the learner can select the text */ } };
  const share = async () => {
    try {
      const blob = await (await fetch(img)).blob(); const file = new File([blob], 'my-level-win.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text }); else await navigator.share({ text });
    } catch { /* cancelled */ }
  };

  if (err) return <p className="callout warn small" style={{ margin: 0 }}><Tv v={err} /></p>;
  if (!d) return <p className="muted small" style={{ margin: 0 }}>{t('Getting your share card ready…')}</p>;
  const link = (href: string, label: string) => <a className="btn btn-soft btn-sm" href={href} target="_blank" rel="noopener noreferrer">{label}</a>;
  return (
    <section id="share" className="stack gap-12" aria-label={t('Share your win')}>
      <div className="callout ok" style={{ margin: 0 }}>
        <b><Tv v={d.encouragement.headline} /></b>
        <div className="small"><Tv v={d.encouragement.message} /></div>
        <div className="small muted"><Tv v={d.encouragement.nudge} /></div>
      </div>
      <div className="row gap-16 wrap" style={{ alignItems: 'flex-start' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt={t('Your level complete card')} width={260} height={260} style={{ borderRadius: 12, border: '1px solid var(--border)', maxWidth: '100%', height: 'auto' }} />
        <div className="stack gap-8" style={{ flex: 1, minWidth: 260 }}>
          <b className="small">{t('Share your win')}</b>
          <p className="muted xs" style={{ margin: 0 }}>{t('Download the picture, then post it with the text below on LinkedIn, Instagram, WhatsApp or Facebook. Edit the text first if you like. Only your first name, the level and its title are on the card.')}</p>
          <textarea className="textarea" rows={5} value={text} maxLength={700} onChange={e => setText(e.target.value)} aria-label={t('Text to post')} />
          <div className="row gap-8 wrap">
            <label className="row gap-6 xs" style={{ alignItems: 'center' }}><input type="checkbox" checked={short} onChange={e => setShort(e.target.checked)} /> {t('Shorter version (WhatsApp, X)')}</label>
          </div>
          <div className="row gap-8 wrap">
            <a className="btn btn-primary btn-sm" href={img} download="my-level-win.png"><Download size={14} aria-hidden="true" /> {t('Download picture')}</a>
            <button type="button" className="btn btn-soft btn-sm" onClick={() => void copy()}>{copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copied ? t('Copied') : t('Copy text')}</button>
            {canShare && <button type="button" className="btn btn-soft btn-sm" onClick={() => void share()}><Share2 size={14} aria-hidden="true" /> {t('Share…')}</button>}
          </div>
          <div className="row gap-8 wrap" aria-label={t('Open a network with this text')}>
            {link(`https://www.linkedin.com/feed/?shareActive=true&text=${enc}`, 'LinkedIn')}
            {link(`https://wa.me/?text=${enc}`, 'WhatsApp')}
            {link(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(origin)}&quote=${enc}`, 'Facebook')}
            {link(`https://twitter.com/intent/tweet?text=${enc}`, 'X')}
          </div>
          <p className="muted xs" style={{ margin: 0 }}>{t('Instagram does not accept text from a link: download the picture and post it in the Instagram app.')}</p>
        </div>
      </div>
    </section>
  );
}

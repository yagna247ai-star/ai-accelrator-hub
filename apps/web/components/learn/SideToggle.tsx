'use client';
/** One tab fixed to the right edge of the screen: hides or shows the day page's help panel. When hidden, the lesson
 *  uses all the width. Remembered on this device. */
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useT } from '@/components/i18n/I18nProvider';

/** `layout` is the class of the grid that holds the lesson and the panel (the day page and the activity page each have one). */
export function SideToggle({ layout = 'day-layout' }: { layout?: string }) {
  const t = useT();
  const [off, setOff] = useState(false);
  useEffect(() => { try { setOff(localStorage.getItem('daySide') === 'off'); } catch { /* storage blocked: stays open */ } }, []);
  useEffect(() => {
    document.querySelector(`.${layout}`)?.setAttribute('data-side', off ? 'off' : 'on');
    const main = document.querySelector('main'); if (off) main?.setAttribute('data-wide', '1'); else main?.removeAttribute('data-wide'); // lift the page's own width cap too
    return () => { main?.removeAttribute('data-wide'); };
  }, [off, layout]);
  const flip = () => { const n = !off; setOff(n); try { localStorage.setItem('daySide', n ? 'off' : 'on'); } catch { /* ignore */ } };
  const label = off ? t('Show help panel') : t('Hide help panel');
  return (
    <button type="button" className="day-side-tab" onClick={flip} aria-pressed={off} aria-label={label} title={label}>
      {off ? <ChevronLeft size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
      <span>{off ? t('Help') : t('Hide')}</span>
    </button>
  );
}

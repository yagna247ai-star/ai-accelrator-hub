'use client';
import { Tr } from '@/components/i18n/Tr';

/** Opens the browser's print dialog: print the notes, or choose "Save as PDF". */
export function PrintButton() {
  return <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}><Tr>Print or save as PDF</Tr></button>;
}

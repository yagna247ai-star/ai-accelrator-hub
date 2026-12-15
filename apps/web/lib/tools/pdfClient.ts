'use client';
/** Reads a PDF in the learner's browser (docs/PROFILE_TOOLS_SPEC.md §3a). Only the extracted text is used; the file is never uploaded. */
import { pdfItemsToText, readZipEntries, linkedinExportToText, type PdfItem } from './intake';

export const PDF_LIMITS = { bytes: 5 * 1024 * 1024, pages: 15 };

export async function extractPdfText(file: File): Promise<string> {
  if (file.size > PDF_LIMITS.bytes) throw new Error('That PDF is over 5 MB. Choose a smaller file, or paste the text instead.');
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
  try { doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise; }
  catch (e) {
    if ((e as { name?: string }).name === 'PasswordException') throw new Error('This PDF is password protected. Save an unlocked copy, or paste the text instead.');
    throw new Error('We could not read that PDF. Paste the text instead.');
  }
  const pages: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, PDF_LIMITS.pages); n++) {
    const page = await doc.getPage(n);
    const width = page.getViewport({ scale: 1 }).width;
    const tc = await page.getTextContent();
    const items: PdfItem[] = [];
    for (const it of tc.items) if ('str' in it) items.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width });
    pages.push(pdfItemsToText(items, width));
  }
  const text = pages.join('\n\n').trim();
  if (text.length < 40) throw new Error('This PDF has no selectable text (it may be a scan). Paste the text instead.');
  return text;
}

/** LinkedIn's data export: the .zip, or its CSV files chosen together. */
export async function readLinkedinExport(files: File[]): Promise<string> {
  const wanted = (n: string) => /(^|\/)(profile|positions|education|skills|certifications)\.csv$/i.test(n);
  const texts: { name: string; text: string }[] = [];
  for (const f of files) {
    if (f.size > 30 * 1024 * 1024) throw new Error('That file is too large to open here. Choose the CSV files from inside it instead.');
    if (/\.zip$/i.test(f.name)) for (const e of await readZipEntries(new Uint8Array(await f.arrayBuffer()), wanted)) texts.push({ name: e.name, text: new TextDecoder().decode(e.data) });
    else if (wanted(f.name)) texts.push({ name: f.name, text: await f.text() });
  }
  const out = linkedinExportToText(texts);
  if (!out) throw new Error('We could not find your Profile, Positions, Education or Skills files in that choice.');
  return out;
}

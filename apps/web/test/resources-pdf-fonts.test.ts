import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderLevelPdf } from '@/lib/resources/pdf';

/**
 * Production bug (2026-12-01): every Resources PDF returned 500 on Vercel with
 *   Cannot find module './standard-fonts/Helvetica.cjs'  (required from node_modules/pdfkit/js/pdfkit.node.mjs)
 * pdfkit 0.21 loads its built-in fonts with a run-time createRequire(), which the deploy's file tracing cannot see,
 * so the font files were missing from the function. The fix is to import the fonts the PDFs use statically
 * (the tracer follows a plain import) and register them before any document is made.
 */
const src = readFileSync(path.resolve(__dirname, '../lib/resources/pdf.ts'), 'utf8');
const USED = [...new Set([...src.matchAll(/\.font\('([A-Za-z-]+)'\)/g)].map(m => m[1]))];
const MODULE: Record<string, string> = { 'Helvetica': 'Helvetica', 'Helvetica-Bold': 'HelveticaBold', 'Helvetica-Oblique': 'HelveticaOblique', 'Helvetica-BoldOblique': 'HelveticaBoldOblique' };

describe('Resources PDF fonts are shipped with the deploy', () => {
  it('uses only fonts this guard knows about', () => { for (const f of USED) expect(MODULE[f], `unknown font ${f}`).toBeTruthy(); });
  it('imports every font it uses statically from pdfkit/standard-fonts, so file tracing includes it', () => {
    for (const f of USED) expect(src, `${f} must be imported from pdfkit/standard-fonts/${MODULE[f]}`).toContain(`from 'pdfkit/standard-fonts/${MODULE[f]}'`);
  });
  it('registers them before the first document is made', () => {
    const reg = src.indexOf('registerStdFonts('); expect(reg).toBeGreaterThan(-1);
    expect(reg).toBeLessThan(src.indexOf('new PDFDocument('));
    for (const f of USED) expect(src.slice(reg, src.indexOf(')', reg))).toContain(MODULE[f]);
  });
  it('still draws a real PDF with the registered fonts', async () => {
    const bytes = await renderLevelPdf({ title: 'T', subtitle: 'S', learner: 'A', generatedOn: '1 Dec', goalLabel: null, ring: { done: 1, total: 6 }, strip: [], learned: ['x'], missed: [], improve: [], noGaps: false, lastTime: [], scenario: 'now', minutes: { spent: null, est: 10 }, plan: [], check: [] } as never, []);
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe('%PDF-');
  });
});

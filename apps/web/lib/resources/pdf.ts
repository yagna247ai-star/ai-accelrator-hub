/**
 * Recall Card PDFs (docs/RESOURCES_MODULE_SPEC.md §4.2). One visual A4 page per level or activity, drawn with vector shapes
 * (rings, nodes, icons) and real text. Built-in Helvetica in P0, so text is Latin only; anything else is made safe.
 */
import PDFDocument from 'pdfkit';
import * as pdfkitModule from 'pdfkit';
// The built-in fonts are imported here, as plain imports, on purpose. pdfkit 0.21 otherwise loads them with a run-time
// createRequire() that the deploy's file tracing cannot see, so on Vercel they were missing and every PDF returned 500
// ("Cannot find module './standard-fonts/Helvetica.cjs'"). test/resources-pdf-fonts.test.ts guards this.
import Helvetica from 'pdfkit/standard-fonts/Helvetica';
import HelveticaBold from 'pdfkit/standard-fonts/HelveticaBold';
import HelveticaOblique from 'pdfkit/standard-fonts/HelveticaOblique';
(pdfkitModule as unknown as { registerStdFonts: (...fonts: unknown[]) => void }).registerStdFonts(Helvetica, HelveticaBold, HelveticaOblique);
import type { ActivityPack, Pack, PlanItem, Status } from './packCore';

const C = { ink: '#111827', grey: '#6b7280', line: '#e5e7eb', brand: '#1e3a8a', green: '#16a34a', greenL: '#dcfce7', amber: '#d97706', amberL: '#fef3c7', blue: '#2563eb', blueL: '#dbeafe', white: '#ffffff', soft: '#f3f4f6' };
const STATUS: Record<Status, { fill: string; label: string }> = { solid: { fill: C.green, label: 'solid' }, done: { fill: '#65a30d', label: 'done' }, revisit: { fill: C.amber, label: 'revisit' }, todo: { fill: '#9ca3af', label: 'to do' }, skipped: { fill: '#d1d5db', label: 'skipped' } };
const W = 595.28, M = 36;

/** Helvetica holds Latin text only. Arrows become words; anything else outside Latin-1 becomes "?" so a page never shows garbage. */
const safe = (s: string) => s.replace(/\s*→\s*/g, ' to ').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E -ÿ…]/g, '?');
const nameOk = (n: string) => (/^[\x20-\x7E -ÿ]+$/.test(n) ? n : 'Learner');

type Doc = InstanceType<typeof PDFDocument>;
/** Draws one line that always fits `width`: the font shrinks to `min`, then the text is shortened with "...". Uses the current font.
 *  (pdfkit wraps a line that has a width even with lineBreak off, and the wrapped part prints over the next line.) */
function line(d: Doc, text: string, x: number, y: number, width: number, size: number, min = size) {
  let sz = size, t = text; d.fontSize(sz);
  while (sz > min && d.widthOfString(t) > width) { sz -= 0.5; d.fontSize(sz); }
  if (d.widthOfString(t) > width) { while (t.length > 1 && d.widthOfString(`${t}…`) > width) t = t.slice(0, -1); t = `${t.trimEnd()}…`; }
  d.text(t, x, y, { lineBreak: false });
}
function make(title: string, build: (d: Doc) => void): Promise<Uint8Array> {
  const doc = new PDFDocument({ size: 'A4', margins: { top: M, left: M, right: M, bottom: 0 }, // content is placed by hand; a bottom margin would add stray pages
     info: { Title: safe(title), Author: 'AI Accelerator Hub', Creator: 'AI Accelerator Hub' } });
  const chunks: Buffer[] = [];
  return new Promise((resolve, reject) => {
    doc.on('data', c => chunks.push(c as Buffer));
    doc.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on('error', reject);
    try { build(doc); doc.end(); } catch (e) { reject(e); }
  });
}

const chip = (d: Doc, text: string, right: number, y: number, fill: string, color: string) => {
  d.font('Helvetica-Bold').fontSize(9); const w = d.widthOfString(safe(text)) + 18; const x = right - w;
  d.roundedRect(x, y, w, 20, 10).fill(fill); d.fillColor(color).text(safe(text), x + 9, y + 6, { lineBreak: false });
};
function header(d: Doc, title: string, sub: string, who: string, date: string, goal: string | null) {
  d.rect(0, 0, W, 92).fill(C.brand);
  const hw = W - 2 * M - (goal ? 150 : 0);
  d.fillColor(C.white).font('Helvetica-Bold'); line(d, safe(title), M, 20, hw, 20, 14);
  d.font('Helvetica'); line(d, safe(sub), M, 46, hw, 12, 10);
  d.fillColor('#bfdbfe'); line(d, safe(`${nameOk(who)}  ·  ${date}`), M, 68, W - 2 * M, 9, 8);
  if (goal) chip(d, `Your goal: ${goal}`, W - M, 16, C.blueL, C.brand);
}
function ring(d: Doc, cx: number, cy: number, r: number, done: number, total: number) {
  d.lineWidth(9).strokeColor(C.line).circle(cx, cy, r).stroke();
  const f = total ? Math.min(1, done / total) : 0;
  if (f >= 1) d.lineWidth(9).strokeColor(C.green).circle(cx, cy, r).stroke();
  else if (f > 0) { const a = f * 2 * Math.PI; d.lineWidth(9).strokeColor(C.green).path(`M ${cx} ${cy - r} A ${r} ${r} 0 ${f > 0.5 ? 1 : 0} 1 ${cx + r * Math.sin(a)} ${cy - r * Math.cos(a)}`).stroke(); }
  d.fillColor(C.ink).font('Helvetica-Bold').fontSize(18).text(`${done}/${total}`, cx - 30, cy - 9, { width: 60, align: 'center', lineBreak: false });
  d.fillColor(C.grey).font('Helvetica').fontSize(8).text('done', cx - 30, cy + 12, { width: 60, align: 'center', lineBreak: false });
}
function strip(d: Doc, nodes: Pack['strip'], x0: number, x1: number, y: number) {
  const step = nodes.length > 1 ? (x1 - x0) / (nodes.length - 1) : 0;
  d.lineWidth(2).strokeColor(C.line).moveTo(x0, y).lineTo(x1, y).stroke();
  nodes.forEach((n, i) => {
    const x = x0 + i * step; const s = STATUS[n.status];
    d.circle(x, y, 14).fill(s.fill); d.fillColor(C.white).font('Helvetica-Bold').fontSize(11).text(String(n.idx), x - 14, y - 6, { width: 28, align: 'center', lineBreak: false });
    d.fillColor(C.ink).font('Helvetica').fontSize(8.5).text(safe(n.label), x - 30, y + 19, { width: 60, align: 'center', lineBreak: false });
    d.fillColor(s.fill).fontSize(7).text(s.label, x - 30, y + 30, { width: 60, align: 'center', lineBreak: false });
  });
}
const icon = (d: Doc, kind: 'tick' | 'bang' | 'arrow', x: number, y: number) => {
  d.circle(x, y, 8).fill(C.white);
  if (kind === 'tick') d.lineWidth(2.2).strokeColor(C.green).moveTo(x - 4, y).lineTo(x - 1, y + 3.5).lineTo(x + 5, y - 3.5).stroke();
  else if (kind === 'bang') { d.fillColor(C.amber).font('Helvetica-Bold').fontSize(11).text('!', x - 5, y - 6, { width: 10, align: 'center', lineBreak: false }); }
  else d.lineWidth(2.2).strokeColor(C.blue).moveTo(x - 4, y).lineTo(x + 4, y).stroke().moveTo(x + 1, y - 3.5).lineTo(x + 4.5, y).lineTo(x + 1, y + 3.5).stroke();
};
type Item = { main: string; sub?: string };
function panel(d: Doc, x: number, y: number, w: number, h: number, title: string, kind: 'tick' | 'bang' | 'arrow', fill: string, light: string, items: Item[], empty: string) {
  d.roundedRect(x, y, w, h, 8).fill(light);
  d.roundedRect(x, y, w, 26, 8).fill(fill); d.rect(x, y + 14, w, 12).fill(fill);
  icon(d, kind, x + 15, y + 13);
  d.fillColor(C.white).font('Helvetica-Bold').fontSize(10).text(title, x + 29, y + 8, { width: w - 34, lineBreak: false });
  let cy = y + 36; const tw = w - 22;
  if (!items.length) { d.fillColor(C.grey).font('Helvetica-Oblique').fontSize(9.5).text(safe(empty), x + 11, cy, { width: tw }); return; }
  for (const it of items) {
    d.circle(x + 13, cy + 5, 2.2).fill(fill);
    d.fillColor(C.ink).font('Helvetica-Bold').fontSize(9.5).text(safe(it.main), x + 22, cy, { width: tw - 4 });
    cy = d.y;
    if (it.sub) { d.fillColor(C.grey).font('Helvetica').fontSize(8.5).text(safe(it.sub), x + 22, cy + 1, { width: tw - 4 }); cy = d.y; }
    cy += 7;
  }
}
const footer = (d: Doc, date: string) => d.fillColor(C.grey).font('Helvetica').fontSize(8).text(safe(`Private to you  ·  made on ${date}  ·  AI Accelerator Hub`), M, 806, { width: W - 2 * M, align: 'center', lineBreak: false });
const itemsHeight = (d: Doc, items: Item[], w: number) => items.reduce((h, it) => {
  const tw = w - 26;
  d.font('Helvetica-Bold').fontSize(9.5); let t = d.heightOfString(safe(it.main), { width: tw });
  if (it.sub) { d.font('Helvetica').fontSize(8.5); t += d.heightOfString(safe(it.sub), { width: tw }) + 1; }
  return h + t + 7;
}, 0);
/** Draws the three panels side by side, as tall as the fullest one needs, and returns that height. */
const panels = (d: Doc, y: number, learned: string[], missed: { text: string; why: string }[], improve: { action: string; how: string }[], noGaps: boolean, minH = 120, learnedEmpty = 'Nothing to add yet. Finish an activity to fill this in.'): number => {
  const gap = 10, w = (W - 2 * M - 2 * gap) / 3;
  const L = learned.map(l => ({ main: l })), Mi = missed.map(m => ({ main: m.text, sub: m.why })), I = improve.map(i => ({ main: i.action, sub: i.how }));
  const h = Math.max(minH, 46 + Math.max(itemsHeight(d, L, w), itemsHeight(d, Mi, w), itemsHeight(d, I, w)));
  panel(d, M, y, w, h, 'I LEARNED', 'tick', C.green, C.greenL, L, learnedEmpty);
  panel(d, M + w + gap, y, w, h, 'I MISSED', 'bang', C.amber, C.amberL, Mi, noGaps ? 'No gaps this level. Nice work.' : 'Nothing missed so far.');
  panel(d, M + 2 * (w + gap), y, w, h, 'IMPROVE NEXT TIME', 'arrow', C.blue, C.blueL, I, 'Keep going. Start the next activity.');
  return h;
};
const planHeight = (plan: PlanItem[]) => 16 + plan.length * 18 + Math.max(1, 3 - plan.length) * 22 + 8;
/** The learner's own plan: their actions with a box to tick, then ruled lines for more. The plan is theirs. */
const planBox = (d: Doc, y: number, plan: PlanItem[]): number => {
  d.fillColor(C.grey).font('Helvetica-Bold').fontSize(8.5).text('MY PLAN FOR NEXT TIME', M, y, { lineBreak: false });
  let cy = y + 16;
  for (const a of plan) {
    d.lineWidth(1).strokeColor(C.grey).roundedRect(M, cy, 11, 11, 2).stroke();
    if (a.status === 'done') d.lineWidth(2).strokeColor(C.green).moveTo(M + 2.5, cy + 6).lineTo(M + 5, cy + 9).lineTo(M + 9.5, cy + 2.5).stroke();
    d.fillColor(a.status === 'done' ? C.grey : C.ink).font('Helvetica'); line(d, safe(a.text), M + 20, cy + 1, W - 2 * M - 22, 10, 8.5);
    cy += 18;
  }
  d.lineWidth(0.6).strokeColor(C.line);
  const blanks = Math.max(1, 3 - plan.length);
  for (let i = 1; i <= blanks; i++) d.moveTo(M, cy + i * 22).lineTo(W - M, cy + i * 22).stroke();
  if (blanks) d.fillColor(C.grey).font('Helvetica-Oblique').fontSize(8).text('Write more here', M, cy + 8, { lineBreak: false });
  return planHeight(plan);
};

const bar = (d: Doc, title: string, sub: string) => {
  d.rect(0, 0, W, 70).fill(C.brand);
  d.fillColor(C.white).font('Helvetica-Bold').fontSize(18).text(safe(title), M, 18, { lineBreak: false });
  d.font('Helvetica').fontSize(10).fillColor('#bfdbfe').text(safe(sub), M, 44, { lineBreak: false });
};

/** One PDF per level: page 1 the Recall Card, page 2 every activity, page 3 the plan and the self-check. */
export function renderLevelPdf(p: Pack, acts: ActivityPack[] = []): Promise<Uint8Array> {
  return make(`${p.title} recall card`, d => {
    // Page 1: the card
    header(d, p.title, p.subtitle, p.learner, p.generatedOn, p.goalLabel);
    ring(d, 84, 160, 34, p.ring.done, p.ring.total);
    strip(d, p.strip, 170, W - M - 20, 152);
    let y = 218 + panels(d, 218, p.learned, p.missed, p.improve, p.noGaps) + 18;
    if (p.lastTime.length) {
      d.fillColor(C.grey).font('Helvetica-Bold').fontSize(8.5).text('LAST TIME TO THIS TIME', M, y, { lineBreak: false }); y += 14;
      const col = { improved: C.green, still: C.amber, new: C.blue } as const; const lbl = { improved: 'better', still: 'still open', new: 'watch' } as const;
      p.lastTime.forEach(l => { d.circle(M + 5, y + 5, 4).fill(col[l.status]); d.fillColor(C.ink).font('Helvetica'); line(d, safe(l.text), M + 16, y, 335, 9.5, 8); d.fillColor(col[l.status]).font('Helvetica-Bold').fontSize(8.5).text(lbl[l.status], M + 360, y + 1, { lineBreak: false }); y += 16; });
      y += 8;
    }
    d.roundedRect(M, y, W - 2 * M, 54, 8).fill(C.soft);
    d.fillColor(C.grey).font('Helvetica-Bold').fontSize(8.5).text('WHERE YOU ARE NOW', M + 12, y + 9, { lineBreak: false });
    d.fillColor(C.ink).font('Helvetica').fontSize(11).text(safe(p.scenario), M + 12, y + 23, { width: W - 2 * M - 24 });
    y += 62;
    if (p.minutes.spent != null) d.fillColor(C.grey).font('Helvetica').fontSize(8.5).text(safe(`Time: about ${p.minutes.spent} min of ${p.minutes.est} planned`), M, y, { lineBreak: false });
    footer(d, p.generatedOn);

    // Page 2: every activity, one band each
    if (acts.length) {
      d.addPage(); bar(d, 'ACTIVITIES', `${p.title}: what you did, and what to do next`);
      const rowH = Math.min(100, Math.floor(700 / acts.length));
      acts.forEach((a, i) => {
        const top = 84 + i * rowH; const s = STATUS[a.status];
        d.roundedRect(M, top, W - 2 * M, rowH - 8, 8).fill(i % 2 ? C.white : C.soft);
        d.circle(M + 22, top + 24, 13).fill(s.fill); d.fillColor(C.white).font('Helvetica-Bold').fontSize(11).text(String(i + 1), M + 9, top + 18, { width: 26, align: 'center', lineBreak: false });
        d.fillColor(C.ink).font('Helvetica-Bold'); line(d, safe(a.title), M + 44, top + 9, W - 2 * M - 56, 11, 9);
        d.fillColor(s.fill).font('Helvetica-Bold').fontSize(8.5).text(s.label.toUpperCase(), M + 44, top + 24, { lineBreak: false });
        d.fillColor(C.grey).font('Helvetica').fontSize(8.5).text(safe(a.time), M + 100, top + 24, { lineBreak: false });
        d.fillColor(C.ink).font('Helvetica'); line(d, safe(a.did), M + 44, top + 40, W - 2 * M - 56, 9, 8);
        const miss = a.missed[0]; const imp = a.improve[0]; let ly = top + 54;
        if (miss) { d.fillColor(C.amber).font('Helvetica-Bold').fontSize(8.5).text('MISSED', M + 44, ly, { lineBreak: false }); d.fillColor(C.ink).font('Helvetica'); line(d, safe(miss.text), M + 90, ly, W - 2 * M - 102, 8.5, 7.5); ly += 13; }
        if (imp && ly + 12 < top + rowH - 6) { d.fillColor(C.blue).font('Helvetica-Bold').fontSize(8.5).text('NEXT', M + 44, ly, { lineBreak: false }); d.fillColor(C.ink).font('Helvetica'); line(d, safe(imp.action), M + 90, ly, W - 2 * M - 102, 8.5, 7.5); }
      });
      footer(d, p.generatedOn);
    }

    // Page 3: the learner's plan, then the self-check
    d.addPage(); bar(d, 'PLAN AND CHECK', 'Decide what you will do next, then test yourself');
    const used = planBox(d, 92, p.plan);
    if (p.check.length) {
      let qy = 92 + used + 22;
      d.fillColor(C.grey).font('Helvetica-Bold').fontSize(8.5).text('CHECK YOURSELF', M, qy, { lineBreak: false });
      d.font('Helvetica').fontSize(8.5).text('Cover the answers. Say each one aloud, then check.', M + 100, qy, { lineBreak: false }); qy += 18;
      const shown: typeof p.check = [];
      for (const c of p.check) {
        d.font('Helvetica-Bold').fontSize(11); const h = d.heightOfString(safe(`${shown.length + 1}.  ${c.q}`), { width: W - 2 * M });
        if (qy + h + 50 > 722) break;
        d.fillColor(C.ink).text(safe(`${shown.length + 1}.  ${c.q}`), M, qy, { width: W - 2 * M });
        qy = d.y + 4; d.lineWidth(0.6).strokeColor(C.line).moveTo(M, qy + 16).lineTo(W - M, qy + 16).stroke().moveTo(M, qy + 34).lineTo(W - M, qy + 34).stroke(); qy += 46; shown.push(c);
      }
      d.fillColor(C.grey).font('Helvetica-Bold').fontSize(8.5).text('ANSWERS', M, 740, { lineBreak: false });
      d.font('Helvetica').fontSize(8.5).text(safe(shown.map((c, i) => `${i + 1}) ${c.a}`).join('     ')), M, 754, { width: W - 2 * M });
    }
    footer(d, p.generatedOn);
  });
}

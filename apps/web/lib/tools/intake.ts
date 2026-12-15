/**
 * Getting a learner's own profile text in (docs/PROFILE_TOOLS_SPEC.md §3a). Pure and browser-safe.
 * We never fetch LinkedIn: the learner pastes, picks a PDF, drops LinkedIn's own data export, or fills a short form.
 */

/* ───────── smarter paste ───────── */
const NOISE = new Set(['connect', 'message', 'more', 'follow', 'following', 'contact info', 'add profile section', 'open to work', 'open to', 'enhance profile', 'resources', 'analytics', 'private to you', 'activity', 'skip to main content', 'try premium', 'edit', 'endorse', 'premium', '…see more', '...see more', 'see more', 'show all', 'pending']);
const NOISE_RE = [/^\d[\d,]*\+? (connections?|followers?)$/i, /^show (all|more|less)\b/i, /^endorsed by\b/i, /^\d+ endorsements?$/i, /^page \d+ of \d+$/i, /^(1st|2nd|3rd\+?)$/i, /^\d+ mutual connections?/i, /^see (all|more) (details|activity)/i];

/** Removes LinkedIn page noise and the duplicate lines it prints, and keeps everything else. A resume passes through unchanged. */
export function cleanProfileText(text: string): string {
  const out: string[] = [];
  let last = '';
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && (NOISE.has(key) || NOISE_RE.some(r => r.test(trimmed)))) continue;
    const line = trimmed ? raw.replace(/\s+·\s+(1st|2nd|3rd\+?)\s*$/i, '').replace(/\s+·\s+Contact info\s*$/i, '') : raw;
    const k = line.trim().toLowerCase();
    if (k && k === last) continue; // LinkedIn prints each title twice (once visible, once for screen readers)
    out.push(line);
    last = k;
  }
  return out.join('\n');
}

/* ───────── 60-second form ───────── */
export type Glimpse = { name: string; headline: string; role: string; company: string; skills: string; achievement: string; about: string };
export function glimpseToText(g: Glimpse): string {
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
  const seen = new Map<string, string>();
  for (const s of g.skills.split(/[,\n;]/).map(clean).filter(Boolean).slice(0, 12)) if (!seen.has(s.toLowerCase())) seen.set(s.toLowerCase(), s);
  const skills = [...seen.values()].slice(0, 8);
  const job = [clean(g.company), clean(g.role), clean(g.achievement) ? `- ${clean(g.achievement)}` : ''].filter(Boolean);
  const parts = [
    [clean(g.name), clean(g.headline)].filter(Boolean).join('\n'),
    clean(g.about) ? `About\n${clean(g.about)}` : '',
    clean(g.company) || clean(g.role) ? `Experience\n${job.join('\n')}` : '',
    skills.length ? `Skills\n${skills.join('\n')}` : '',
  ];
  return parts.filter(Boolean).join('\n\n');
}

/* ───────── PDF ───────── */
export type PdfItem = { str: string; x: number; y: number; w: number };
function linesOf(items: PdfItem[]): string[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PdfItem[][] = [];
  for (const it of sorted) {
    const l = lines[lines.length - 1];
    if (l && Math.abs(l[0].y - it.y) <= 3) l.push(it);
    else lines.push([it]);
  }
  return lines.map(l => {
    const row = [...l].sort((a, b) => a.x - b.x);
    let s = row[0].str;
    for (let i = 1; i < row.length; i++) s += (row[i].x - (row[i - 1].x + row[i - 1].w) > 1 ? ' ' : '') + row[i].str;
    return s.trim();
  }).filter(Boolean);
}
/** One PDF page to text. LinkedIn's PDF has a narrow sidebar; the main column is read first so the name leads. */
export function pdfItemsToText(items: PdfItem[], pageWidth: number): string {
  const real = items.filter(i => i.str.trim());
  const left = real.filter(i => i.x < 0.33 * pageWidth);
  const right = real.filter(i => i.x >= 0.33 * pageWidth);
  const twoCol = left.length >= 5 && right.length >= 5 && left.every(i => i.x + i.w <= 0.4 * pageWidth) && Math.min(...right.map(i => i.x)) >= 0.3 * pageWidth;
  return twoCol ? `${linesOf(right).join('\n')}\n\n${linesOf(left).join('\n')}` : linesOf(real).join('\n');
}

/* ───────── LinkedIn data export (CSV) ───────── */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); if (row.some(x => x.trim())) rows.push(row); }
  return rows;
}
function table(text: string, header: string): Record<string, string>[] {
  const rows = parseCsv(text);
  const h = rows.findIndex(r => r.some(c => c.trim().toLowerCase() === header)); // some exports start with a notes row
  if (h < 0) return [];
  const keys = rows[h].map(c => c.trim().toLowerCase());
  return rows.slice(h + 1).map(r => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}
const base = (n: string) => (n.split('/').pop() ?? n).toLowerCase();

/** The CSV files from LinkedIn's "Get a copy of your data" become the same text the parser reads. */
export function linkedinExportToText(files: { name: string; text: string }[]): string {
  const f = (n: string) => files.find(x => base(x.name) === n)?.text ?? '';
  const prof = table(f('profile.csv'), 'first name')[0];
  const pos = table(f('positions.csv'), 'company name');
  const edu = table(f('education.csv'), 'school name');
  const skills = table(f('skills.csv'), 'name');
  const certs = table(f('certifications.csv'), 'name');
  const parts: string[] = [];
  if (prof) {
    parts.push([`${prof['first name'] ?? ''} ${prof['last name'] ?? ''}`.trim(), prof['headline'], prof['geo location']].filter(Boolean).join('\n'));
    if (prof['summary']) parts.push(`About\n${prof['summary']}`);
  }
  if (pos.length) {
    const jobs = pos.map(p => [p['company name'], p['title'], p['started on'] ? `${p['started on']} - ${p['finished on'] || 'Present'}` : '', ...(p['description'] ?? '').split('\n').map(d => d.trim()).filter(Boolean).map(d => `- ${d}`)].filter(Boolean).join('\n'));
    parts.push(`Experience\n${jobs.join('\n')}`);
  }
  if (edu.length) parts.push(`Education\n${edu.map(e => [e['school name'], e['degree name']].filter(Boolean).join('\n')).join('\n')}`);
  if (skills.length) parts.push(`Skills\n${skills.map(s => s['name']).filter(Boolean).join('\n')}`);
  if (certs.length) parts.push(`Certifications\n${certs.map(c => c['name']).filter(Boolean).join('\n')}`);
  return parts.join('\n\n');
}

/* ───────── zip ───────── */
export const ZIP_LIMITS = { entries: 60, totalBytes: 30 * 1024 * 1024 };
const u16 = (d: DataView, o: number) => d.getUint16(o, true);
const u32 = (d: DataView, o: number) => d.getUint32(o, true);

/** Reads a zip in the browser (stored or deflated entries only). Only entries that `wanted` accepts are unpacked. */
export async function readZipEntries(bytes: Uint8Array, wanted: (name: string) => boolean): Promise<{ name: string; data: Uint8Array }[]> {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65_535); i--) if (u32(d, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This is not a zip file. Choose the .zip you downloaded from LinkedIn, or its CSV files.');
  const count = u16(d, eocd + 10);
  if (count > ZIP_LIMITS.entries) throw new Error(`This zip has too many files (${count}). Choose the CSV files from inside it instead.`);
  let p = u32(d, eocd + 16);
  const out: { name: string; data: Uint8Array }[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > bytes.length || u32(d, p) !== 0x02014b50) throw new Error('This zip file looks damaged. Choose the CSV files from inside it instead.');
    const method = u16(d, p + 10), csize = u32(d, p + 20), usize = u32(d, p + 24), nlen = u16(d, p + 28), xlen = u16(d, p + 30), clen = u16(d, p + 32), off = u32(d, p + 42);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/') || !wanted(name)) continue;
    total += usize;
    if (total > ZIP_LIMITS.totalBytes) throw new Error('This zip has too much data to open here. Choose the CSV files from inside it instead.');
    const start = off + 30 + u16(d, off + 26) + u16(d, off + 28);
    const body = bytes.subarray(start, start + csize);
    if (method === 0) out.push({ name, data: body });
    else if (method === 8) out.push({ name, data: new Uint8Array(await new Response(new Blob([body.slice()]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) });
    else throw new Error('This zip uses a format we cannot open. Choose the CSV files from inside it instead.');
  }
  return out;
}

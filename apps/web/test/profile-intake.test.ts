// docs/PROFILE_TOOLS_SPEC.md §3a: intake routes (pure, no browser or database).
import { describe, it, expect } from 'vitest';
import zlib from 'node:zlib';
import { cleanProfileText, glimpseToText, pdfItemsToText, parseCsv, linkedinExportToText, readZipEntries } from '@/lib/tools/intake';
import { parseProfileText, analyzeProfile } from '@/lib/tools/profileCore';

const PAGE = `Roopa Manidi · 1st
Data Analyst at Globex Ltd
Hyderabad, Telangana, India · Contact info
500+ connections
Connect
Message
More

About
I turn messy data into decisions.
…see more

Experience
Data Analyst
Data Analyst
Globex Ltd · Full-time
Mar 2022 – Present · 3 yrs 8 mos
Hyderabad, Telangana, India
Built reports in Power BI.
Show all 3 experiences

Education
Osmania University
Osmania University
Bachelor of Commerce

Skills
SQL
SQL
Endorsed by 3 colleagues
Power BI
Show all 12 skills
Page 1 of 2`;

const RESUME = `Roopa Manidi\nroopa@example.com | +91 98765 43210\n\nSummary\nAnalyst who builds dashboards.\n\nExperience\nAnalyst, Acme\n2021 - Present\n- Built a dashboard that cut reporting time by 6 hours\n\nSkills\nSQL, Python, Power BI`;

describe('smarter paste', () => {
  it('AC-12: page noise is removed, duplicates collapse, real content stays, a resume is unchanged', () => {
    const c = cleanProfileText(PAGE);
    for (const noise of ['Connect', 'Message', 'More', 'Show all', '500+ connections', '· 1st', 'Contact info', 'Endorsed by', '…see more', 'Page 1 of 2']) expect(c).not.toContain(noise);
    expect(c.match(/^Data Analyst$/gm)).toHaveLength(1); expect(c.match(/^SQL$/gm)).toHaveLength(1);
    expect(c).toContain('Roopa Manidi\n'); expect(c).toContain('Built reports in Power BI.'); expect(c).toContain('Mar 2022 – Present');
    expect(cleanProfileText(RESUME)).toBe(RESUME);
  });

  it('AC-13: the cleaned page copy parses with the job title before the company', () => {
    const d = parseProfileText(PAGE);
    expect(d.name).toBe('Roopa Manidi'); expect(d.headline).toMatch(/Data Analyst at Globex/); expect(d.location).toMatch(/Hyderabad/);
    expect(d.summary).toMatch(/messy data/);
    expect(d.work).toHaveLength(1);
    expect(d.work[0]).toMatchObject({ title: 'Data Analyst', company: 'Globex Ltd' });
    expect(d.work[0].bullets.join(' ')).toMatch(/Power BI/);
    expect(d.education[0]).toMatchObject({ institution: 'Osmania University', detail: 'Bachelor of Commerce' });
    expect(d.skills).toEqual(expect.arrayContaining(['SQL', 'Power BI']));
  });
});

describe('quick form', () => {
  it('AC-14: the form fields become profile text the parser understands, and the doctor can use them', () => {
    const t = glimpseToText({ name: 'Ravi Kumar', headline: 'Aspiring data analyst', role: 'Operations Executive', company: 'Zeta Logistics', skills: 'Excel, SQL, Power BI, , Excel', achievement: 'Cut weekly reporting time by 5 hours with an Excel macro', about: '' });
    const d = parseProfileText(t);
    expect(d.name).toBe('Ravi Kumar'); expect(d.headline).toBe('Aspiring data analyst');
    expect(d.work[0]).toMatchObject({ title: 'Operations Executive', company: 'Zeta Logistics' });
    expect(d.work[0].bullets[0]).toMatch(/5 hours/);
    expect(d.skills).toEqual(['Excel', 'SQL', 'Power BI']);
    expect(analyzeProfile(d, {}).score).toBeGreaterThan(0);
  });
});

describe('pdf text', () => {
  const it_ = (str: string, x: number, y: number, w = str.length * 5) => ({ str, x, y, w });
  it('AC-15: two-column LinkedIn PDF is rebuilt main column first, then the sidebar; runs on one line are joined', () => {
    const items = [
      it_('Contact', 20, 780), it_('roopa@example.com', 20, 765), it_('Top Skills', 20, 700), it_('SQL', 20, 685), it_('Power BI', 20, 670), it_('Languages', 20, 600), it_('English', 20, 585),
      it_('Roopa', 230, 780), it_('Manidi', 265, 780), it_('Data Analyst at Globex', 230, 760), it_('Summary', 230, 720), it_('I turn messy', 230, 705), it_('data into decisions.', 295, 705), it_('Experience', 230, 660), it_('Globex Ltd', 230, 645), it_('Data Analyst', 230, 630),
    ];
    const t = pdfItemsToText(items, 595);
    expect(t.split('\n')[0]).toBe('Roopa Manidi');
    expect(t.indexOf('Experience')).toBeLessThan(t.indexOf('Contact'));
    expect(t).toContain('I turn messy data into decisions.');
    const d = parseProfileText(t);
    expect(d.name).toBe('Roopa Manidi'); expect(d.skills).toEqual(expect.arrayContaining(['SQL', 'Power BI'])); expect(d.work[0].company).toBe('Globex Ltd');
  });
  it('AC-15: a one-column page keeps its order and joins split words without a space', () => {
    const t = pdfItemsToText([it_('Hel', 72, 700, 15), it_('lo', 87, 700, 10), it_('World', 100, 700, 25), it_('Second line', 72, 680)], 595);
    expect(t).toBe('Hello World\nSecond line');
  });
});

describe('LinkedIn data export', () => {
  const profile = `First Name,Last Name,Maiden Name,Address,Birth Date,Headline,Summary,Industry,Zip Code,Geo Location,Twitter Handles,Websites,Instant Messengers\nRoopa,Manidi,,,,"Data Analyst, Globex","I turn messy data\ninto decisions, with SQL.",Technology,,"Hyderabad, Telangana, India",,,`;
  const positions = `Company Name,Title,Description,Location,Started On,Finished On\nGlobex Ltd,Data Analyst,"Built reports in Power BI, cut time by 6 hours.\nOwned the weekly sales deck.",Hyderabad,Mar 2022,\nAcme,Intern,,,Jan 2021,Dec 2021`;
  const education = `School Name,Start Date,End Date,Notes,Degree Name,Activities\nOsmania University,2016,2019,,Bachelor of Commerce,`;
  const skills = `Name\nSQL\nPower BI\n"Data, Analysis"`;
  it('AC-16: CSV files become profile text, including quoted commas and line breaks', () => {
    expect(parseCsv('a,b\n"x, y","line1\nline2"\r\n')).toEqual([['a', 'b'], ['x, y', 'line1\nline2']]);
    const text = linkedinExportToText([{ name: 'Profile.csv', text: profile }, { name: 'export/Positions.csv', text: positions }, { name: 'Education.csv', text: education }, { name: 'Skills.csv', text: skills }]);
    const d = parseProfileText(text);
    expect(d.name).toBe('Roopa Manidi'); expect(d.headline).toBe('Data Analyst, Globex'); expect(d.location).toMatch(/Hyderabad/);
    expect(d.summary).toMatch(/messy data/);
    expect(d.work.map(w => w.company)).toEqual(['Globex Ltd', 'Acme']);
    expect(d.work[0].title).toBe('Data Analyst'); expect(d.work[0].bullets.join(' ')).toMatch(/6 hours/); expect(d.work[0].dates).toMatch(/Mar 2022 - Present/);
    expect(d.education[0].institution).toBe('Osmania University');
    expect(d.skills).toEqual(['SQL', 'Power BI', 'Data, Analysis']);
    expect(linkedinExportToText([{ name: 'Unknown.csv', text: 'x\n1' }])).toBe('');
  });
});

describe('zip reading', () => {
  function makeZip(entries: { name: string; data: Buffer; deflate: boolean }[]): Uint8Array {
    const parts: Buffer[] = []; const central: Buffer[] = []; let offset = 0;
    for (const e of entries) {
      const body = e.deflate ? zlib.deflateRawSync(e.data) : e.data; const name = Buffer.from(e.name);
      const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(e.deflate ? 8 : 0, 8); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(e.data.length, 22); lh.writeUInt16LE(name.length, 26);
      const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(e.deflate ? 8 : 0, 10); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(e.data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
      parts.push(lh, name, body); central.push(ch, name); offset += 30 + name.length + body.length;
    }
    const cd = Buffer.concat(central); const eocd = Buffer.alloc(22); eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16);
    return new Uint8Array(Buffer.concat([...parts, cd, eocd]));
  }
  it('AC-17: reads stored and deflated entries, skips folders, and refuses bad input with a clear message', async () => {
    const zip = makeZip([{ name: 'export/', data: Buffer.alloc(0), deflate: false }, { name: 'export/Profile.csv', data: Buffer.from('First Name\nRoopa'), deflate: true }, { name: 'export/Skills.csv', data: Buffer.from('Name\nSQL'), deflate: false }, { name: 'export/Messages.csv', data: Buffer.from('secret'), deflate: true }]);
    const all = await readZipEntries(zip, () => true);
    expect(all.map(e => e.name).sort()).toEqual(['export/Messages.csv', 'export/Profile.csv', 'export/Skills.csv']);
    const wanted = await readZipEntries(zip, n => /(profile|skills)\.csv$/i.test(n));
    expect(wanted.map(e => e.name).sort()).toEqual(['export/Profile.csv', 'export/Skills.csv']);
    expect(new TextDecoder().decode(wanted.find(e => /Profile/.test(e.name))!.data)).toBe('First Name\nRoopa');
    await expect(readZipEntries(new Uint8Array([1, 2, 3, 4]), () => true)).rejects.toThrow(/not a zip/i);
    const many = makeZip(Array.from({ length: 61 }, (_, i) => ({ name: `f${i}.csv`, data: Buffer.from('a'), deflate: false })));
    await expect(readZipEntries(many, () => true)).rejects.toThrow(/too many files/i);
  });
});

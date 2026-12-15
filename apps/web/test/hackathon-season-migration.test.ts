// AC-15: migration 0034_hackathon_season is additive and written, not applied (docs/specs/HACKATHON_MODULES_SPEC.md).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const DIR = join(__dirname, '../../../packages/db/prisma');
const sql = readFileSync(join(DIR, 'migrations/0034_hackathon_season/migration.sql'), 'utf8');
const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
const schema = readFileSync(join(DIR, 'schema.prisma'), 'utf8');
const model = (name: string) => schema.match(new RegExp(`model ${name} \\{([\\s\\S]*?)\\n\\}`))![1];

describe('AC-15: migration 0034_hackathon_season', () => {
  it('has no DROP, DELETE, UPDATE, TRUNCATE, RENAME or change to an existing table', () => {
    const stmts = code.replace(/ON (DELETE|UPDATE) (CASCADE|RESTRICT)/gi, '');
    for (const bad of [/\bDROP\b/i, /\bDELETE\b/i, /\bUPDATE\b/i, /\bTRUNCATE\b/i, /\bRENAME\b/i, /ALTER\s+TABLE\s+"?hackathons"?/i, /ALTER\s+TABLE\s+"?\w+"?\s+(ALTER|DROP|RENAME|ADD\s+COLUMN)/i]) expect(stmts, String(bad)).not.toMatch(bad);
  });
  it('creates only hackathon_seasons, with IF NOT EXISTS on every table and index', () => {
    expect([...code.matchAll(/CREATE TABLE IF NOT EXISTS "(\w+)"/g)].map(m => m[1])).toEqual(['hackathon_seasons']);
    const creates = code.match(/CREATE\s+(UNIQUE\s+)?(TABLE|INDEX)\b[^\n]*/gi) ?? [];
    expect(creates.length).toBeGreaterThanOrEqual(3);
    for (const c of creates) expect(c, c).toMatch(/IF NOT EXISTS/i);
  });
  it('is tenant-scoped, one row per hackathon, and goes away with its hackathon', () => {
    const t = code.match(/CREATE TABLE IF NOT EXISTS "hackathon_seasons" \(([\s\S]*?)\n\);/)![1];
    for (const col of ['"tenantId" TEXT NOT NULL', '"hackathonId" TEXT NOT NULL', '"configJson" TEXT NOT NULL', '"templateVersion" TEXT NOT NULL', '"publishedAt" TIMESTAMP(3)']) expect(t, col).toContain(col);
    expect(code).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "hackathon_seasons_hackathonId_key" ON "hackathon_seasons"("hackathonId")');
    expect(code).toMatch(/"hackathon_seasons_hackathonId_fkey" FOREIGN KEY \("hackathonId"\) REFERENCES "hackathons"\("id"\) ON DELETE CASCADE/);
    expect(code).toMatch(/"hackathon_seasons_tenantId_fkey" FOREIGN KEY \("tenantId"\) REFERENCES "tenants"\("id"\)/);
  });
  it('every foreign key is guarded, so running it twice is harmless', () => {
    const fks = code.match(/ALTER TABLE[^;]*ADD CONSTRAINT[^;]*;/g) ?? [];
    expect(fks).toHaveLength(2);
    for (const fk of fks) {
      const at = code.indexOf(fk);
      expect(code.slice(Math.max(0, at - 20), at), fk).toMatch(/DO \$\$ BEGIN\s*$/);
      expect(code.slice(at + fk.length, at + fk.length + 80), fk).toMatch(/EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;/);
    }
  });
  it('schema: HackathonSeason maps to the table; Hackathon gains only an optional relation', () => {
    expect(model('HackathonSeason')).toContain('@@map("hackathon_seasons")');
    expect(model('HackathonSeason')).toMatch(/hackathonId\s+String\s+@unique/);
    expect(model('Hackathon')).toMatch(/season\s+HackathonSeason\?/);
    // the weekend hackathon columns are unchanged
    for (const f of ['status       String    @default("draft")', 'buildStartAt DateTime?', 'submitDueAt  DateTime?', 'maxTeamSize  Int       @default(5)']) expect(model('Hackathon'), f).toContain(f);
  });
});

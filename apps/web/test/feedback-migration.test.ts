import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const DIR = join(__dirname, '../../../packages/db/prisma');
const sql = readFileSync(join(DIR, 'migrations/0032_ideas_issues/migration.sql'), 'utf8');
const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n'); // comments may say "never DROP"
const schema = readFileSync(join(DIR, 'schema.prisma'), 'utf8');

const TABLES = ['ideas', 'idea_votes', 'idea_status_events', 'issue_reports', 'issue_notes', 'issue_status_events', 'feedback_files'];

describe('migration 0032_ideas_issues is additive (never applied by hand)', () => {
  it('has no DROP, DELETE, UPDATE, TRUNCATE, RENAME or column change', () => {
    const stmts = code.replace(/ON (DELETE|UPDATE) CASCADE/gi, ''); // the foreign-key clauses are not statements
    for (const bad of [/\bDROP\b/i, /\bDELETE\b/i, /\bUPDATE\b/i, /\bTRUNCATE\b/i, /\bRENAME\b/i, /ALTER\s+TABLE\s+"?\w+"?\s+(ALTER|DROP|RENAME|ADD\s+COLUMN)/i]) expect(stmts, String(bad)).not.toMatch(bad);
  });
  it('every CREATE TABLE and CREATE INDEX says IF NOT EXISTS', () => {
    const creates = code.match(/CREATE\s+(UNIQUE\s+)?(TABLE|INDEX)\b[^\n]*/gi) ?? [];
    expect(creates.length).toBeGreaterThan(TABLES.length);
    for (const c of creates) expect(c, c).toMatch(/IF NOT EXISTS/i);
  });
  it('creates the seven tables, and only those', () => {
    const made = [...code.matchAll(/CREATE TABLE IF NOT EXISTS "(\w+)"/g)].map(m => m[1]);
    expect(made.sort()).toEqual([...TABLES].sort());
  });
  it('AC-8: every top-level table has tenantId; child tables join to a parent that has it', () => {
    const block = (t: string) => code.match(new RegExp(`CREATE TABLE IF NOT EXISTS "${t}" \\(([\\s\\S]*?)\\n\\);`))![1];
    for (const t of ['ideas', 'issue_reports']) expect(block(t), t).toContain('"tenantId" TEXT NOT NULL');
    const parent: Record<string, string> = { idea_votes: 'ideaId', idea_status_events: 'ideaId', issue_notes: 'issueId', issue_status_events: 'issueId', feedback_files: 'fileId' };
    for (const [t, col] of Object.entries(parent)) { expect(block(t), t).toContain(`"${col}" TEXT NOT NULL`); expect(code, t).toMatch(new RegExp(`ALTER TABLE "${t}" ADD CONSTRAINT "${t}_${col}_fkey"`)); }
  });
  it('every foreign key sits in a duplicate_object guard, so running twice is harmless', () => {
    const fks = code.match(/ALTER TABLE[^;]*ADD CONSTRAINT[^;]*;/g) ?? [];
    expect(fks.length).toBeGreaterThanOrEqual(7);
    for (const fk of fks) {
      const at = code.indexOf(fk);
      expect(code.slice(Math.max(0, at - 20), at), fk).toMatch(/DO \$\$ BEGIN\s*$/);
      expect(code.slice(at + fk.length, at + fk.length + 80), fk).toMatch(/EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;/);
    }
  });
  it('the unique indexes the rules rely on exist (one vote per person, one file per item)', () => {
    expect(code).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "idea_votes_ideaId_userId_key" ON "idea_votes"("ideaId", "userId")');
    expect(code).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "feedback_files_kind_parentId_fileId_key" ON "feedback_files"("kind", "parentId", "fileId")');
  });
  it('AC-12: the three badges are inserted idempotently with the conditions the code reads', () => {
    const inserts = code.match(/INSERT INTO "badges"[\s\S]*?;/g) ?? [];
    expect(inserts).toHaveLength(3);
    for (const i of inserts) expect(i).toMatch(/ON CONFLICT \("code"\) DO NOTHING/);
    for (const c of ['idea-spark', 'bug-hunter', 'shaper']) expect(code).toContain(`'${c}'`);
    expect(code).toContain('{"type":"ideas_submitted","gte":1}');
    expect(code).toContain('{"type":"issues_confirmed","gte":1}');
    expect(code).toContain('{"type":"ideas_shipped","gte":3}');
  });
  it('every table of the migration is a model in schema.prisma with the same name', () => {
    for (const t of TABLES) expect(schema, t).toContain(`@@map("${t}")`);
  });
  it('Reviewer fixes M2, M7: the hiddenAt and confirmXpAt columns are in the migration (inside CREATE TABLE) and in the schema', () => {
    const block = (t: string) => code.match(new RegExp(`CREATE TABLE IF NOT EXISTS "${t}" \\(([\\s\\S]*?)\\n\\);`))![1];
    expect(block('ideas')).toContain('"hiddenAt" TIMESTAMP(3),');
    expect(block('issue_reports')).toContain('"confirmXpAt" TIMESTAMP(3),');
    expect(schema).toMatch(/hiddenAt\s+DateTime\?/);
    expect(schema).toMatch(/confirmXpAt\s+DateTime\?/);
  });
});

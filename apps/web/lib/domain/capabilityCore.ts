/**
 * Capability claims, pure rules (docs/CAPABILITY_CLAIMS_SPEC.md §3). No database, no network.
 * Parse a resume into skills, map levels to the skills they need, and expand claims to level rows.
 * The raw text is never returned or stored by these functions.
 */

export const SKILLS = [
  'SQL',
  'Python',
  'Data cleaning',
  'Data modelling and pipelines',
  'Visualisation',
  'Machine learning',
  'AI for analytics',
  'Data fundamentals',
  'Communication',
] as const;
export type Skill = (typeof SKILLS)[number];
export type ClaimStatus = 'claimed' | 'unconfirmed';

type Lexicon = { primary: readonly string[]; secondary: readonly string[] };

/** §3.3: specific terms are primary; general terms are secondary. */
export const LEXICON: Record<Skill, Lexicon> = {
  'SQL': { primary: ['sql', 'sqlite', 'postgres', 'postgresql', 'mysql', 'join', 'subquer', 'group by', 'window function', 'cte'], secondary: ['select'] },
  'Python': { primary: ['python', 'pandas', 'numpy', 'matplotlib', 'jupyter'], secondary: [] },
  'Data cleaning': { primary: ['data cleaning', 'data quality', 'deduplicate', 'missing values'], secondary: ['clean', 'cleaning', 'duplicate'] },
  'Data modelling and pipelines': { primary: ['star schema', 'data model', 'etl', 'elt', 'pipeline', 'data warehouse', 'fact table', 'dimension'], secondary: ['model', 'warehouse'] },
  'Visualisation': { primary: ['power bi', 'dax', 'tableau', 'dashboard'], secondary: ['chart', 'visualisation', 'visualization'] },
  'Machine learning': { primary: ['machine learning', 'scikit-learn', 'sklearn', 'regression', 'classification', 'clustering'], secondary: ['model', 'ml'] },
  'AI for analytics': { primary: ['prompt', 'prompting', 'llm', 'generative ai', 'chatgpt', 'copilot'], secondary: ['ai'] },
  'Data fundamentals': { primary: ['excel', 'csv', 'spreadsheet', 'analytics', 'data analysis'], secondary: [] },
  'Communication': { primary: ['presentation', 'stakeholder', 'storytelling'], secondary: ['report'] },
};

/** §3.3 matching: case-insensitive; a start boundary always; an end boundary only for aliases of three letters or fewer. */
function aliasPattern(alias: string): RegExp {
  const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
  const end = alias.length <= 3 ? '(?![A-Za-z0-9])' : '';
  return new RegExp(`(?<![A-Za-z0-9])${escaped}${end}`, 'i');
}

const PATTERNS: Record<Skill, { primary: RegExp[]; secondary: RegExp[] }> = Object.fromEntries(
  SKILLS.map(s => [s, {
    primary: LEXICON[s].primary.map(aliasPattern),
    secondary: LEXICON[s].secondary.map(aliasPattern),
  }]),
) as Record<Skill, { primary: RegExp[]; secondary: RegExp[] }>;

/** Skills a piece of text mentions at all, by primary or secondary term. */
function skillsIn(text: string): Skill[] {
  return SKILLS.filter(s => PATTERNS[s].primary.some(p => p.test(text)) || PATTERNS[s].secondary.some(p => p.test(text)));
}

export const MAX_RESUME_CHARS = 30_000;

/** AC-10: input is refused before parsing when empty or too long. */
export function resumeProblem(text: string): 'empty' | 'too_long' | null {
  if (text.trim() === '') return 'empty';
  if (text.length > MAX_RESUME_CHARS) return 'too_long';
  return null;
}

export type LevelInput = { code: string; title: string; topics: string[] };
export type LevelMap = Record<string, Skill[]>;

/**
 * AC-1: the skills each level requires, built from its title and topics. A topic that matches no skill is returned
 * as unmapped, with its level, so staff can see what the lexicon misses. Nothing is written by hand.
 */
export function levelSkillMap(levels: LevelInput[]): { map: LevelMap; unmapped: { levelCode: string; topic: string }[] } {
  const map: LevelMap = {};
  const unmapped: { levelCode: string; topic: string }[] = [];
  for (const level of levels) {
    const found = new Set<Skill>(skillsIn(level.title));
    for (const topic of level.topics) {
      const hits = skillsIn(topic);
      if (hits.length === 0) unmapped.push({ levelCode: level.code, topic });
      hits.forEach(s => found.add(s));
    }
    map[level.code] = SKILLS.filter(s => found.has(s));
  }
  return { map, unmapped };
}

export type ParsedSkill = { skill: Skill; status: ClaimStatus };

/**
 * AC-2, AC-3, AC-4: a primary term gives a claimed skill; a secondary term alone gives an unconfirmed one.
 * Returns skill names and statuses only. The text is not kept.
 */
export function parseResumeSkills(text: string): ParsedSkill[] {
  const out: ParsedSkill[] = [];
  for (const s of SKILLS) {
    if (PATTERNS[s].primary.some(p => p.test(text))) out.push({ skill: s, status: 'claimed' });
    else if (PATTERNS[s].secondary.some(p => p.test(text))) out.push({ skill: s, status: 'unconfirmed' });
  }
  return out;
}

export type ClaimRow = { skill: Skill; levelCode: string; status: ClaimStatus };

/** AC-2, AC-11: expand each parsed skill to every level that requires it. Same input, same rows, same order. */
export function claimRows(parsed: ParsedSkill[], map: LevelMap): ClaimRow[] {
  const rows: ClaimRow[] = [];
  for (const [levelCode, skills] of Object.entries(map)) {
    for (const p of parsed) {
      if (skills.includes(p.skill)) rows.push({ skill: p.skill, levelCode, status: p.status });
    }
  }
  return rows;
}

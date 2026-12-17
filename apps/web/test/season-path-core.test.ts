// Season path template, pure rules (docs/HACKATHON_SEASON_TEMPLATE_SPEC.md). No database.
import { describe, it, expect } from 'vitest';
import {
  parseCards, cardsToText, checkPath, toTemplateFile, parseTemplateFile, templateFileName, customTemplateCode, markRead, parseSeen, firstUnread, stageCounts, flatCards, activityKey, seasonXpKey, orderBatches, pickLevel, taskDone, shortDay,
} from '@/lib/domain/seasonPathCore';
import { PATH_TEMPLATES, pathTemplate } from '@/lib/domain/seasonPathTemplates';

const CARDS = `## Skills

### SQL basics
SELECT picks columns.
What it is: the language of tables.

### Joins
Put tables together.

## Proof
### Show it
One screenshot.`;

const level = (week: number, over: Record<string, unknown> = {}) => ({
  week, title: `Level ${week}`,
  activities: [{ key: 'learn', title: 'Learn', kind: 'cards', stages: [{ name: 'S', cards: [{ title: 'C', body: 'Text' }] }] }],
  ...over,
});

describe('card format', () => {
  it('AC-7: stages, cards and "What it is" are read', () => {
    const r = parseCards(CARDS);
    expect(r.problems).toEqual([]);
    expect(r.stages.map(s => s.name)).toEqual(['Skills', 'Proof']);
    expect(r.stages[0].cards).toEqual([
      { title: 'SQL basics', body: 'SELECT picks columns.', whatItIs: 'the language of tables.' },
      { title: 'Joins', body: 'Put tables together.' },
    ]);
    expect(r.stages[1].cards[0].title).toBe('Show it');
  });
  it('AC-7: a stage without cards and a card without text are reported with their line', () => {
    const r = parseCards('## Empty\n\n## Real\n### No text\n\n### Fine\nok');
    expect(r.stages).toEqual([]);
    expect(r.problems).toContainEqual({ line: 1, message: 'The stage "Empty" has no cards.' });
    expect(r.problems).toContainEqual({ line: 4, message: 'The card "No text" has no text.' });
  });
  it('AC-7: text before any card and a card before any stage are reported', () => {
    expect(parseCards('hello').problems[0]).toEqual({ line: 1, message: 'Text must come after a card title ("### Card title").' });
    expect(parseCards('### Lost').problems[0].line).toBe(1);
    expect(parseCards('').problems).toHaveLength(1);
  });
  it('AC-7: the text staff edit gives back the same cards', () => {
    const stages = parseCards(CARDS).stages;
    expect(parseCards(cardsToText(stages)).stages).toEqual(stages);
  });
});

describe('path checks', () => {
  it('AC-8: every problem is listed with its Level and activity, and nothing is returned', () => {
    const bad = {
      template: 't',
      levels: [
        level(1, { title: '' }),
        level(2, { activities: [{ key: 'a', title: 'A', kind: 'cards', points: 150, stages: [{ name: 'S', cards: [{ title: 'C', body: 'x' }] }] }] }),
      ],
    };
    const r = checkPath(bad, 6);
    expect(r.path).toBeNull();
    const text = r.problems.map(p => `${p.where}: ${p.message}`);
    expect(text).toContain('Level 1 · title: This cannot be empty.');
    expect(text.some(t => t.startsWith('Level 2 · Activity 1 · key'))).toBe(true);
    expect(text).toContain('Level 2 · Activity 1 · points: Points are 0 to 100.');
  });
  it('AC-8: duplicate keys, a Level outside the season and a cards activity without cards are refused', () => {
    const dupKey = { key: 'same', title: 'X', kind: 'cards', stages: [{ name: 'S', cards: [{ title: 'C', body: 'x' }] }] };
    const r = checkPath({ template: 't', levels: [level(1, { activities: [dupKey, dupKey] }), level(5), { week: 4, title: 'L4', activities: [{ key: 'empty', title: 'E', kind: 'cards' }] }] }, 4);
    const text = r.problems.map(p => `${p.where}: ${p.message}`);
    expect(text).toContain('Level 1 · Activity 2: The key "same" is used twice in this Level.');
    expect(text).toContain('Level 5: This season has 4 weeks, so it has no Level 5.');
    expect(text).toContain('Level 4 · Activity 1: A cards activity needs at least one stage with cards.');
  });
  it('AC-8: a valid path passes, with points defaulting to 20', () => {
    const r = checkPath({ template: 't', levels: [level(1)] }, 6);
    expect(r.problems).toEqual([]);
    expect(r.path?.levels[0].activities[0].points).toBe(20);
  });
});

describe('templates', () => {
  it('AC-9: the SLN template passes and has six Levels, each with words, get-ready items, an agenda and at least two activities', () => {
    const t = pathTemplate('sln-da-path-v1')!;
    const r = checkPath(t.path, 6);
    expect(r.problems).toEqual([]);
    expect(r.path!.levels).toHaveLength(6);
    for (const l of r.path!.levels) {
      expect(l.words.length).toBeGreaterThan(0);
      expect(l.getReady.length).toBeGreaterThan(0);
      expect(l.agenda.length).toBeGreaterThan(0);
      expect(l.activities.length).toBeGreaterThanOrEqual(2);
      expect(l.activities.filter(a => a.kind === 'task')).toHaveLength(1);
    }
    expect(t.tasks.map(x => x.week)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('AC-9: every template passes its own checks', () => {
    for (const t of PATH_TEMPLATES) expect(checkPath(t.path, 6).problems).toEqual([]);
    expect(pathTemplate('nope')).toBeNull();
  });
});

describe('progress', () => {
  const act = { stages: parseCards(CARDS).stages };
  it('AC-3: cards are numbered across stages, and the activity completes only when every card is read', () => {
    expect(flatCards(act).map(c => [c.index, c.stage, c.inStage])).toEqual([[0, 0, 0], [1, 0, 1], [2, 1, 0]]);
    let r = markRead([], 0, 3);
    expect(r).toEqual({ seen: [0], complete: false });
    r = markRead(r.seen, 2, 3);
    r = markRead(r.seen, 2, 3);
    expect(r).toEqual({ seen: [0, 2], complete: false });
    expect(markRead(r.seen, 1, 3)).toEqual({ seen: [0, 1, 2], complete: true });
    expect(() => markRead([], 3, 3)).toThrow(RangeError);
  });
  it('AC-3: stored progress is read safely and the stepper resumes at the first unread card', () => {
    expect(parseSeen('[2,0,2,"x",-1]')).toEqual([0, 2]);
    expect(parseSeen('not json')).toEqual([]);
    expect(firstUnread([0, 2], 3)).toBe(1);
    expect(firstUnread([0, 1, 2], 3)).toBe(0);
    expect(stageCounts(act, [0, 2])).toEqual([{ name: 'Skills', read: 1, total: 2, first: 0 }, { name: 'Proof', read: 1, total: 1, first: 2 }]);
  });
  it('AC-4: the points key is the same for the same learner, season and activity', () => {
    expect(activityKey(2, 'sql-moves')).toBe('2-sql-moves');
    expect(seasonXpKey('s1', '2-sql-moves', 'u1')).toBe('season:s1:2-sql-moves:u1');
  });
  it('AC-6: a task activity is done when approved or when it needs no review', () => {
    expect(taskDone('approved')).toBe(true);
    expect(taskDone('done')).toBe(true);
    expect(taskDone('in_review')).toBe(false);
    expect(taskDone(null)).toBe(false);
  });
});

describe('levels and batches', () => {
  it('AC-1: the Level shown is the one asked for, else the latest opened, else the first', () => {
    const ls = [{ week: 1, state: 'closed' as const }, { week: 2, state: 'open' as const }, { week: 3, state: 'locked' as const }];
    expect(pickLevel(ls, 3)).toBe(3);
    expect(pickLevel(ls, 9)).toBe(2);
    expect(pickLevel(ls, null)).toBe(2);
    expect(pickLevel([{ week: 1, state: 'locked' as const }], null)).toBe(1);
    expect(shortDay(new Date('2027-01-03T14:00:00Z'))).toBe('Sun 3 Jan');
  });
  it('AC-12: batches are newest first with the current one marked', () => {
    const b = orderBatches([{ id: 'a', startsAt: new Date('2027-01-03') }, { id: 'b', startsAt: new Date('2027-03-07') }], 'a');
    expect(b.map(x => [x.id, x.current])).toEqual([['b', false], ['a', true]]);
  });
});

describe('template files', () => {
  const path = checkPath({ template: 't', levels: [level(1)] }, 6).path!;
  it('AC-15: export writes the format, version, name, path and tasks', () => {
    const f = toTemplateFile({ name: 'My Season', description: 'd', path, tasks: [{ week: 1, title: 'T', brief: '', levelCode: 'L1', activityIdx: 5 }] });
    expect(f).toMatchObject({ format: 'aihub-season-template', version: 1, name: 'My Season' });
    expect(templateFileName('My Season v2!')).toBe('my-season-v2.season-template.json');
  });
  it('AC-16: an exported file imports back unchanged', () => {
    const f = toTemplateFile({ name: 'My Season', description: '', path, tasks: [] });
    const r = parseTemplateFile(JSON.stringify(f));
    expect(r.problems).toEqual([]);
    expect(r.file?.path).toEqual(path);
  });
  it('AC-16: not JSON, another format and a broken path are each reported, and nothing is returned', () => {
    expect(parseTemplateFile('nope').problems[0].message).toMatch(/not valid JSON/);
    expect(parseTemplateFile('{"format":"x"}').problems[0].message).toMatch(/expected format/);
    const bad = parseTemplateFile(JSON.stringify({ format: 'aihub-season-template', version: 1, name: '', path: { template: 't', levels: [level(1, { title: '' })] }, tasks: [{ week: 9, title: 'x', levelCode: 'L' }] }));
    expect(bad.file).toBeNull();
    const text = bad.problems.map(p => `${p.where}: ${p.message}`);
    expect(text.some(t => t.startsWith('Template · name'))).toBe(true);
    expect(text.some(t => t.startsWith('Weekly task 1'))).toBe(true);
    expect(text).toContain('Level 1 · title: This cannot be empty.');
  });
  it('AC-17: institution template codes never look like built-in ones', () => {
    expect(customTemplateCode('SLN Data Season', 'a1b2c3')).toBe('custom-sln-data-season-a1b2c3');
    expect(customTemplateCode('!!!', 'a1b2c3')).toBe('custom-template-a1b2c3');
  });
});

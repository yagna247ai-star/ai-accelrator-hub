// docs/MILESTONE_FEED_SPEC.md: tone, encouragement, win post and share text (pure rules, no database).
import { describe, it, expect } from 'vitest';
import { pickTone, encourage, winBody, shareText, TONES, type Signals } from '@/lib/domain/milestoneCore';

const base: Signals = { minor: false, streak: 2, changesRequested: false, minutesSpent: 100, estMinutes: 120, avgScore: 3.6, feedPosts: 0 };
const ctx = { firstName: 'Roopa', levelIdx: 3, levelTitle: 'Prompts that work', journey: 'AI for Work', nextTitle: 'Agents in practice', title: 'Prompt Crafter' };

describe('tone from behaviour (AC-3, AC-4)', () => {
  it('picks the tone by the stated rules, and is stable', () => {
    expect(pickTone(base)).toBe('builder');
    expect(pickTone({ ...base, changesRequested: true })).toBe('resilient');
    expect(pickTone({ ...base, streak: 7 })).toBe('steady');
    expect(pickTone({ ...base, minutesSpent: 60, avgScore: 4.4 })).toBe('sprinter');
    expect(pickTone({ ...base, feedPosts: 2 })).toBe('explorer');
    for (let i = 0; i < 5; i++) expect(pickTone({ ...base, streak: 9 })).toBe('steady');
  });
  it('resilient beats steady (a comeback is the stronger story), and a pass with no timing data is a builder', () => {
    expect(pickTone({ ...base, changesRequested: true, streak: 10 })).toBe('resilient');
    expect(pickTone({ ...base, minutesSpent: null, avgScore: null })).toBe('builder');
  });
  it('AC-2: a minor is never read: always the neutral builder wording', () => {
    expect(pickTone({ ...base, minor: true, changesRequested: true, streak: 30, feedPosts: 9 })).toBe('builder');
  });
});

describe('encouragement', () => {
  it('each of the five tones has its own wording, names the level, and points to what is next', () => {
    const seen = new Set<string>();
    for (const t of TONES) { const e = encourage(t, ctx); seen.add(e.message); expect(e.headline).toMatch(/Roopa/); expect(e.message.length).toBeGreaterThan(30); expect(e.nudge).toContain('Agents in practice'); }
    expect(seen.size).toBe(5);
  });
  it('with no next level the nudge still encourages, without naming one', () => {
    expect(encourage('builder', { ...ctx, nextTitle: null }).nudge).not.toMatch(/null|undefined/);
  });
  it('never shows a label, a score or a rank', () => {
    for (const t of TONES) { const e = encourage(t, ctx); const all = `${e.headline} ${e.message} ${e.nudge}`; expect(all).not.toMatch(/resilient|sprinter|explorer|steady|psycho|personality|score|rank|XP/i); }
  });
});

describe('win post and share text (AC-5, AC-8)', () => {
  it('the feed post names the learner, the level and the title, and nothing personal', () => {
    const b = winBody(ctx);
    expect(b).toContain('Roopa'); expect(b).toContain('Level 3'); expect(b).toContain('Prompts that work');
    expect(b).not.toMatch(/@|\d{10}|score|XP/i);
  });
  it('the share text has a long and a short version, within the limits, with no score or contact detail', () => {
    const s = shareText(ctx);
    expect(s.long.length).toBeLessThan(700); expect(s.short.length).toBeLessThan(250);
    for (const x of [s.long, s.short]) { expect(x).toContain('Prompts that work'); expect(x).not.toMatch(/@\w+\.\w+|\d{10}|score|XP/i); }
    expect(s.long).toContain('Prompt Crafter'); expect(s.long).toMatch(/#/);
  });
  it('works without an unlocked title', () => {
    const s = shareText({ ...ctx, title: null }); expect(s.long).not.toMatch(/null|undefined/);
  });
  it('a long level title or odd characters never break the text', () => {
    const s = shareText({ ...ctx, levelTitle: 'x'.repeat(300), firstName: 'A'.repeat(80) }); expect(s.long.length).toBeLessThan(700);
  });
});

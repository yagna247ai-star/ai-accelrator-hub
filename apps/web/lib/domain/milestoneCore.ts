/**
 * Milestone feed rules (docs/MILESTONE_FEED_SPEC.md). Pure: no database, no AI.
 * A "tone" is read from behaviour the platform already records and only picks the wording of a message.
 * It is never stored, shown as a label, or used for grading. A minor is never read.
 */
export const TONES = ['steady', 'resilient', 'sprinter', 'explorer', 'builder'] as const;
export type Tone = (typeof TONES)[number];

export type Signals = {
  minor: boolean;
  /** Current streak in days. */
  streak: number;
  /** The reviewer asked for changes at least once before this pass. */
  changesRequested: boolean;
  minutesSpent: number | null; estMinutes: number;
  /** Average review score out of 5, when there is one. */
  avgScore: number | null;
  /** Questions and replies the learner posted in the feed. */
  feedPosts: number;
};

/** Order matters: a comeback after feedback is the strongest story, then consistency, then pace, then being social. */
export function pickTone(s: Signals): Tone {
  if (s.minor) return 'builder';
  if (s.changesRequested) return 'resilient';
  if (s.streak >= 7) return 'steady';
  if (s.minutesSpent != null && s.estMinutes > 0 && s.minutesSpent <= s.estMinutes * 0.6 && (s.avgScore ?? 0) >= 4) return 'sprinter';
  if (s.feedPosts >= 2) return 'explorer';
  return 'builder';
}

export type MilestoneCtx = { firstName: string; levelIdx: number; levelTitle: string; journey: string; nextTitle: string | null; title: string | null };

const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= n ? t : `${t.slice(0, n - 1).trimEnd()}…`; };
const nameOf = (n: string) => clip(n, 30) || 'Learner';

const MESSAGE: Record<Tone, (c: MilestoneCtx) => string> = {
  steady: c => `You showed up day after day, and it shows. That consistency is how ${clip(c.levelTitle, 60)} became yours.`,
  resilient: c => `You took the feedback, fixed it and passed ${clip(c.levelTitle, 60)}. That is how real skill is built.`,
  sprinter: c => `You moved fast and still got ${clip(c.levelTitle, 60)} right. Keep that momentum going.`,
  explorer: c => `You asked, you shared and you learned with others on ${clip(c.levelTitle, 60)}. Your questions help the whole class.`,
  builder: c => `You built it, you submitted it and you passed ${clip(c.levelTitle, 60)}. One more level makes the habit stick.`,
};

export function encourage(tone: Tone, c: MilestoneCtx): { headline: string; message: string; nudge: string } {
  return {
    headline: `Congratulations ${nameOf(c.firstName)}! Level ${c.levelIdx} complete.`,
    message: MESSAGE[tone](c),
    nudge: c.nextTitle ? `Next up: ${clip(c.nextTitle, 60)}. Your next step takes about 20 minutes to start.` : 'You have finished every level here. Share your proof page and tell someone what you built.',
  };
}

/** The feed post written for the learner. Cheering is for classmates, so it says what was done and nothing personal. */
export function winBody(c: Pick<MilestoneCtx, 'firstName' | 'levelIdx' | 'levelTitle' | 'journey'>): string {
  return `${nameOf(c.firstName)} passed Level ${c.levelIdx}: ${clip(c.levelTitle, 80)} in ${clip(c.journey, 60)}. Send some encouragement!`;
}

/** Ready-made text for the learner to post elsewhere. No score, XP, email or phone number. */
export function shareText(c: MilestoneCtx): { long: string; short: string } {
  const lvl = clip(c.levelTitle, 80), j = clip(c.journey, 60);
  const unlocked = c.title ? ` I unlocked the title ${clip(c.title, 40)}.` : '';
  return {
    long: `I just completed Level ${c.levelIdx}, ${lvl}, of ${j} on AI Accelerator Hub.${unlocked} I built a real project, got it reviewed, and I am moving on to the next level. If you are learning AI alongside work, start with one small build and show your proof. #AI #Learning #CareerGrowth`,
    short: `Level ${c.levelIdx} done: ${lvl} (${j}).${unlocked} #AI #Learning`,
  };
}

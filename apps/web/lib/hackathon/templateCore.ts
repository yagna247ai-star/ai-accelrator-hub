/**
 * Hackathon Builder: pure rules (docs/HACKATHON_BUILDER_TEMPLATES_SPEC.md §2a, §5c, §10 AC-3, AC-4, AC-12, decisions 3 and 7).
 * No database, no UI. Used by the Builder form, the server routes and the tests, so one rule has one answer.
 */

/** Decision 3: the admin chooses the team size per hackathon, between 1 and 5. The form and the server use this range. */
export const TEAM_SIZE = { min: 1, max: 5 } as const;

export const CHALLENGE_KINDS = ['sql', 'json', 'text', 'table', 'memo'] as const;
export type ChallengeKind = (typeof CHALLENGE_KINDS)[number];

export type WorksheetAssumption = { text: string; kind: 'fact' | 'assumption'; riskiest?: boolean };
export type WorksheetExperiment = { tried: string; result: string };
/** Part 2 of the template shape: the team worksheet (Decompose, Assumptions). */
export type Worksheet = {
  subQuestions: string[];
  assumptions: WorksheetAssumption[];
  experiments: WorksheetExperiment[];
};

/** A challenge as the admin stores it. `answerKey` is server-only and never leaves the server (AC-4). */
export type ChallengeDraft = {
  id: string;
  day: number;
  position: number;
  kind: ChallengeKind;
  title: string;
  bodyMd: string;
  points: number;
  releaseAt: Date;
  answerKey: unknown;
};

/** The shape every hackathon template follows (§2a): problem, approach, build, showcase. */
export type TemplateParts = {
  problem: { statement: string; judgingCriteria: string[] };
  approach: { worksheet: Worksheet };
  build: { challenges: ChallengeDraft[] };
  showcase: { demoMinutes: number; deliverables: string[]; scoringTable: string[] };
};

export type TemplateReview = { reviewedBy: string | null; reviewedAt: Date | null };

export function teamSizeProblem(size: number): string | null {
  if (!Number.isInteger(size) || size < TEAM_SIZE.min || size > TEAM_SIZE.max) {
    return `Team size must be a whole number from ${TEAM_SIZE.min} to ${TEAM_SIZE.max}.`;
  }
  return null;
}

/**
 * The automatic checks on a worksheet (§2a): at least 3 sub-questions, at least 3 marked assumptions,
 * and at least 2 experiments that each record a result. Returns the messages; an empty list means it passes.
 */
export function worksheetProblems(ws: Worksheet): string[] {
  const out: string[] = [];
  if (ws.subQuestions.filter(s => s.trim()).length < 3) out.push('The worksheet needs at least 3 sub-questions.');
  if (ws.assumptions.filter(a => a.text.trim() && (a.kind === 'fact' || a.kind === 'assumption')).length < 3) {
    out.push('The worksheet needs at least 3 assumptions, each marked fact or assumption.');
  }
  if (ws.experiments.filter(e => e.tried.trim() && e.result.trim()).length < 2) {
    out.push('The worksheet needs at least 2 experiments, each with what was tried and the result.');
  }
  return out;
}

/**
 * Publish gate for a template (§2a, §12 decision 7): a named SLN mentor must review it before it can publish,
 * and the content must be complete. Returns every problem so the Builder can show them all at once.
 */
export function publishProblems(parts: TemplateParts, review: TemplateReview): string[] {
  const out: string[] = [];
  if (!review.reviewedBy || !review.reviewedAt) out.push('A named reviewer must sign off the challenges before publishing.');
  if (!parts.problem.statement.trim()) out.push('The problem statement is empty.');
  if (parts.problem.judgingCriteria.filter(c => c.trim()).length === 0) out.push('Judging criteria must be shown with the problem.');
  out.push(...worksheetProblems(parts.approach.worksheet));
  const challenges = parts.build.challenges;
  if (challenges.length === 0) out.push('Add at least one challenge.');
  for (const c of challenges) {
    if (!c.title.trim()) out.push(`Challenge ${c.day}.${c.position} needs a title.`);
    if (!(c.points > 0)) out.push(`Challenge ${c.day}.${c.position} needs points above zero.`);
    if (c.answerKey === undefined || c.answerKey === null) out.push(`Challenge ${c.day}.${c.position} needs an answer key.`);
  }
  if (parts.showcase.demoMinutes <= 0) out.push('The showcase needs a demo length.');
  return out;
}

/** What a learner may see of a challenge: never the answer key (AC-4). */
export type LearnerChallenge = Omit<ChallengeDraft, 'answerKey'>;

export function isReleased(c: Pick<ChallengeDraft, 'releaseAt'>, now: Date): boolean {
  return c.releaseAt.getTime() <= now.getTime();
}

/** Learner view: only challenges whose release time has passed, with the answer key removed (AC-3, AC-4). */
export function learnerChallenges(challenges: ChallengeDraft[], now: Date): LearnerChallenge[] {
  return challenges
    .filter(c => isReleased(c, now))
    .sort((a, b) => a.day - b.day || a.position - b.position)
    .map(({ answerKey: _answerKey, ...rest }) => rest);
}

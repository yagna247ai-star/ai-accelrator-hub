/**
 * Is a course's content ready for learners (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §4 step 4), and which level can a session be tied to. Pure.
 * Ready means every level is published and has activities. Day materials (slides, links) are counted as advice, not a blocker.
 */
export type LevelFacts = { idx: number; title: string; published: boolean; activities: number; days: number; daysWithMaterial: number };
export type Readiness = { levels: number; published: number; withActivities: number; days: number; daysWithMaterial: number; percent: number; ready: boolean; gaps: string[] };

export function courseReadiness(levels: LevelFacts[]): Readiness {
  const published = levels.filter(l => l.published).length;
  const withActivities = levels.filter(l => l.activities > 0).length;
  const all: string[] = [];
  for (const l of [...levels].sort((a, b) => a.idx - b.idx)) {
    if (!l.published) all.push(`${l.title} is not published`);
    else if (l.activities === 0) all.push(`${l.title} has no activities`);
  }
  const gaps = all.length > 5 ? [...all.slice(0, 5), `and ${all.length - 5} more`] : all;
  const good = levels.filter(l => l.published && l.activities > 0).length;
  return {
    levels: levels.length, published, withActivities,
    days: levels.reduce((n, l) => n + l.days, 0), daysWithMaterial: levels.reduce((n, l) => n + l.daysWithMaterial, 0),
    percent: levels.length ? Math.round((good / levels.length) * 100) : 0,
    ready: levels.length > 0 && good === levels.length, gaps,
  };
}

/** A session belongs to one level of the cohort's course (1 to its number of levels). A cohort with no course only has Level 1. */
export function sessionLevelProblem(levelIdx: number, courseLevels: number): string | null {
  if (!Number.isInteger(levelIdx) || levelIdx < 1) return 'Choose a level from 1 upwards.';
  if (courseLevels === 0) return levelIdx === 1 ? null : 'This cohort has no course yet, so a session can only be Level 1. Choose a course for the cohort first.';
  return levelIdx <= courseLevels ? null : `This course has ${courseLevels} levels. Choose a level from 1 to ${courseLevels}.`;
}

/** Batch links and the course a sign-up uses (docs/INSTITUTION_SETUP_WORKFLOW_SPEC.md §6). Pure. */

/** A code from a link or the code field: letters, digits and dashes only, at most 40. Anything else is dropped. */
export const cleanJoinCode = (raw: string | null | undefined): string => (raw ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);

/** The course slug a sign-up uses: the batch's course when it has one, otherwise what the learner chose (or nothing). */
export const signupSlug = (cohortSlug: string | null | undefined, chosen: string): string => cohortSlug || chosen || '';

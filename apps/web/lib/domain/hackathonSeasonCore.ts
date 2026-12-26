/**
 * Hackathon Season: template, Week 0 and schedule (docs/specs/HACKATHON_MODULES_SPEC.md, Phase 1 tasks 1-2).
 * Pure: no database, "now" is passed in. Times are IST wall clock ("HH:MM"), dates "YYYY-MM-DD".
 * Week 0 is an unranked first-win week before the build weeks; week N opens on startDate + 7(N-1) days.
 */
import { z } from 'zod';

const IST = 330 * 60_000;
const DAY = 86_400_000;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The six-week template (verified Batch 11 cadence). It carries no task text: weekly prompts are authored per season. */
export const SEASON_TEMPLATE = { version: 'season-6w-v1', weeks: 6, unlockTime: '19:00', liveTime: '19:30', dueTime: '18:59', demoTime: '19:30' } as const;

/** Marks fixed labels for the translation key list (identity at runtime). */
const msg = (s: string) => s;

/** Week 0 first-win checklist (Hub design choice, not a portal fact). */
export const WEEK0_CHECKLIST = [
  { key: 'niche', label: msg('Pick your niche and three project ideas') },
  { key: 'promise', label: msg('Write your one-line promise') },
  { key: 'ask-ai', label: msg('Practise one useful AI request') },
  { key: 'agent', label: msg('Set up your laptop agent') },
  { key: 'proof', label: msg('Submit a small proof') },
] as const;

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time like 19:00.');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-01-03.').refine(s => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Not a real date.');
const https = z.string().trim().max(500).regex(/^https:\/\/\S+$/, 'Links must start with https://');
const weekday = (iso: string) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1; // 1 = Monday … 7 = Sunday

const taskSchema = z.object({
  week: z.number().int().min(1),
  title: z.string().trim().min(1).max(120),
  brief: z.string().trim().max(4000).default(''),
  evidence: z.array(z.enum(['link', 'repo', 'file', 'video', 'document'])).min(1).default(['link']),
  levelCode: z.string().trim().min(1).max(40),
  activityIdx: z.number().int().min(1).max(6).default(5), // the level's proof activity unless the admin picks another
  dueDate: isoDate.optional(),
  dueTime: hhmm.optional(),
  recordingUrl: https.optional(),
});
const helpSchema = z.object({
  week: z.number().int().min(0),
  date: isoDate, start: hhmm, end: hhmm,
  link: https.optional(), recordingUrl: https.optional(),
}).refine(h => h.start < h.end, { message: 'The end time must be after the start time.', path: ['end'] });

export const seasonConfigSchema = z.object({
  templateVersion: z.string().default(SEASON_TEMPLATE.version),
  weeks: z.number().int().min(2).max(6).default(SEASON_TEMPLATE.weeks),
  startDate: isoDate.refine(d => weekday(d) === 7, 'Week 1 must start on a Sunday.'),
  unlockTime: hhmm.default(SEASON_TEMPLATE.unlockTime),
  liveTime: hhmm.default(SEASON_TEMPLATE.liveTime),
  liveLink: https.optional(),
  tasks: z.array(taskSchema).max(12).default([]),
  help: z.array(helpSchema).max(24).default([]),
  demoDay: z.object({ date: isoDate.optional(), time: hhmm.optional() }).default({}),
  /** Optional first-win activity for Week 0; without it Week 0 is the checklist only. */
  week0: z.object({ levelCode: z.string().trim().min(1).max(40), activityIdx: z.number().int().min(1).max(6).default(5) }).optional(),
  /** docs/HACKATHON_OPEN_SEASON_SPEC.md: `everyone` = open to every member of the institution, no course needed. */
  audience: z.enum(['cohort', 'everyone']).default('cohort'),
});
export type SeasonConfig = z.infer<typeof seasonConfigSchema>;
export type SeasonInput = z.input<typeof seasonConfigSchema>;
export type SeasonTask = SeasonConfig['tasks'][number];

/** The audience of a stored season, read safely: anything but `everyone` is `cohort`. */
export function audienceOf(configJson: string | null | undefined): 'cohort' | 'everyone' {
  try { return (JSON.parse(configJson ?? '{}') as { audience?: unknown }).audience === 'everyone' ? 'everyone' : 'cohort'; } catch { return 'cohort'; }
}

/** Validates a draft (tasks may be missing; publishProblems decides if it can go live). Throws a ZodError on bad input. */
export const parseSeason = (input: unknown): SeasonConfig => seasonConfigSchema.parse(input);

const at = (iso: string, time: string) => new Date(Date.parse(`${iso}T${time}:00Z`) - IST);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export function istLabel(d: Date): string {
  const w = new Date(d.getTime() + IST);
  const h = w.getUTCHours(), m = String(w.getUTCMinutes()).padStart(2, '0');
  return `${DAYS[(w.getUTCDay() + 6) % 7]} ${w.getUTCDate()} ${MONTHS[w.getUTCMonth()]}, ${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'} IST`;
}

/** AC-5: a weekly task is an existing level activity; the learner submits there (Submission, Review, appeal, XP unchanged). */
export const activityHref = (levelCode: string, activityIdx: number) => `/levels/${encodeURIComponent(levelCode)}/activities/${activityIdx}`;

/** AC-4: Week 0 never counts towards ranks. */
export const isRankedWeek = (week: number) => week >= 1;

/** AC-14: the defaults below apply unless the admin set a due date/time or a Demo Day. */
export function seasonSchedule(c: SeasonConfig) {
  const help = (week: number) => c.help.filter(h => h.week === week).map(h => {
    const a = at(h.date, h.start);
    return { at: a, endAt: at(h.date, h.end), label: istLabel(a), optional: true as const, link: h.link ?? null, recordingUrl: h.recordingUrl ?? null };
  });
  const weeks = Array.from({ length: c.weeks + 1 }, (_, week) => {
    const day = addDays(c.startDate, 7 * (week - 1));
    const opensAt = at(day, c.unlockTime);
    const raw = week === 0 ? (c.week0 ? { week: 0, title: 'First win', brief: '', evidence: ['link' as const], ...c.week0 } as SeasonTask : null) : c.tasks.find(t => t.week === week) ?? null;
    const task = raw ? { ...raw, href: activityHref(raw.levelCode, raw.activityIdx) } : null;
    const dueAt = at(task?.dueDate ?? addDays(day, 7), task?.dueTime ?? SEASON_TEMPLATE.dueTime);
    const live = week === 0 ? null : { at: at(day, c.liveTime), label: istLabel(at(day, c.liveTime)), link: c.liveLink ?? null, recordingUrl: task?.recordingUrl ?? null };
    return {
      week, ranked: isRankedWeek(week), opensAt, dueAt, opensLabel: istLabel(opensAt), dueLabel: istLabel(dueAt),
      task, live, help: help(week), checklist: week === 0 ? WEEK0_CHECKLIST : null,
    };
  });
  const demoAt = at(c.demoDay.date ?? addDays(c.startDate, 7 * c.weeks), c.demoDay.time ?? SEASON_TEMPLATE.demoTime);
  return { templateVersion: c.templateVersion, weeks, demoDay: { at: demoAt, label: istLabel(demoAt) } };
}
export type SeasonSchedule = ReturnType<typeof seasonSchedule>;

/** AC-13, AC-3: what stops a draft from being published. Empty means it can go live. */
export function publishProblems(c: SeasonConfig): string[] {
  const out: string[] = [];
  for (let w = 1; w <= c.weeks; w++) {
    const n = c.tasks.filter(t => t.week === w).length;
    if (n === 0) out.push(`Week ${w} has no build task.`);
    if (n > 1) out.push(`Week ${w} has more than one build task.`);
  }
  for (const w of new Set(c.tasks.filter(t => t.week > c.weeks).map(t => t.week))) out.push(`Week ${w} is outside this ${c.weeks}-week season.`);
  const s = seasonSchedule(c);
  for (const h of c.help) {
    const wk = s.weeks[h.week];
    const a = at(h.date, h.start).getTime();
    if (!wk) out.push(`A help session is set for week ${h.week}, which this season does not have.`);
    else if (a < wk.opensAt.getTime() || a > wk.dueAt.getTime()) out.push(`The week ${h.week} help session is not inside week ${h.week}.`);
  }
  for (const w of s.weeks) if (w.task && w.dueAt <= w.opensAt) out.push(`Week ${w.week} is due before it opens.`);
  return out;
}

/** AC-4: locked before it opens, open until its due time, then closed. */
export const weekStates = (s: SeasonSchedule, now: Date) => s.weeks.map(w => ({
  week: w.week,
  state: now < w.opensAt ? 'locked' as const : now <= w.dueAt ? 'open' as const : 'closed' as const,
}));

/**
 * AC-10: drafts are staff-only; a published season is only for its own cohort (a season without a cohort is staff-only); nothing crosses institutions.
 * Open season (HACKATHON_OPEN_SEASON_SPEC AC-2): a published `everyone` season is for every member of the institution.
 */
export function seasonVisible(
  season: { tenantId: string; cohortId: string | null; publishedAt: Date | null; audience?: 'cohort' | 'everyone'; hackathonId?: string },
  viewer: { tenantId: string; cohortIds: string[]; staff: boolean; guestOf?: string[] },
): boolean {
  if (season.tenantId !== viewer.tenantId) return false;
  if (viewer.staff) return true;
  if (!season.publishedAt) return false;
  // docs/HACKATHON_GUEST_SPEC.md rule 6: a hackathon guest sees the published seasons of their own hackathons, whatever the audience.
  if (viewer.guestOf) return !!season.hackathonId && viewer.guestOf.includes(season.hackathonId);
  if (season.audience === 'everyone') return true;
  return !!season.cohortId && viewer.cohortIds.includes(season.cohortId);
}

export type TaskStatus = 'level_locked' | 'to_do' | 'in_review' | 'needs_changes' | 'approved' | 'done';
/** AC-5, AC-6: read from the existing records: the level's progress, the activity's progress and the level's latest submission. */
export function taskStatus(p: { levelOpen: boolean; activityState: string | null; submissionState: string | null }): TaskStatus {
  if (!p.levelOpen) return 'level_locked';
  if (p.activityState !== 'completed') return 'to_do';
  switch (p.submissionState) {
    case 'pending': case 'in_review': return 'in_review';
    case 'needs_changes': case 'rejected': return 'needs_changes';
    case 'approved': return 'approved';
    default: return 'done';
  }
}

/** AC-3: the season's events in the shapes the existing This week plan (weekPlanCore) already draws. */
export function seasonWeekEvents(s: SeasonSchedule, title: string) {
  const sessions: { title: string; kind: string; startsAt: string; durationMin?: number; liveLink?: string | null; recordingUrl?: string | null }[] = [];
  const deadlines: { title: string; submitDueAt: Date }[] = [];
  for (const w of s.weeks) {
    if (w.live) sessions.push({ title: `${title} · Week ${w.week} live class`, kind: 'live_class', startsAt: w.live.at.toISOString(), durationMin: 60, liveLink: w.live.link, recordingUrl: w.live.recordingUrl });
    for (const h of w.help) sessions.push({ title: `${title} · Week ${w.week} help session (optional)`, kind: 'help_session', startsAt: h.at.toISOString(), durationMin: Math.round((h.endAt.getTime() - h.at.getTime()) / 60_000), liveLink: h.link, recordingUrl: h.recordingUrl });
    if (w.week > 0 && w.task) deadlines.push({ title: `${title} · Week ${w.week}: ${w.task.title}`, submitDueAt: w.dueAt });
  }
  sessions.push({ title: `${title} · Demo Day`, kind: 'demo_day', startsAt: s.demoDay.at.toISOString(), durationMin: 120 });
  return { sessions, deadlines };
}

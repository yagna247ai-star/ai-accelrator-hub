/** Shared by the idea and issue screens: status names and badge colours. The words come from feedbackCore, so screens and rules cannot drift apart. */
import { AREA_LABEL, IDEA_LABEL, ISSUE_LABEL, type IdeaStatus, type IssueStatus } from '@/lib/domain/feedbackCore';

export const ideaLabel = (s: string) => IDEA_LABEL[s as IdeaStatus] ?? s;
export const issueLabel = (s: string) => ISSUE_LABEL[s as IssueStatus] ?? s;
export const areaLabel = (s: string) => AREA_LABEL[s as keyof typeof AREA_LABEL] ?? s;
export const SEVERITY_LABEL: Record<string, string> = { blocker: 'Blocker', major: 'Major', minor: 'Minor' };

export const ideaTone = (s: string) => ({ new: 'badge-neutral', under_review: 'badge-info', planned: 'badge-gold', shipped: 'badge-success', declined: 'badge-warn' }[s] ?? 'badge-neutral');
export const issueTone = (s: string) => ({ open: 'badge-neutral', acknowledged: 'badge-info', in_progress: 'badge-gold', fixed: 'badge-success', closed: 'badge-neutral', cant_reproduce: 'badge-warn' }[s] ?? 'badge-neutral');
export const severityTone = (s: string) => ({ blocker: 'badge-warn', major: 'badge-gold', minor: 'badge-neutral' }[s] ?? 'badge-neutral');

export const fmtDay = (d: string | Date) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

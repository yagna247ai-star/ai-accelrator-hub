import { describe, it, expect } from 'vitest';
import { IDEA_STATUSES, ISSUE_STATUSES, IDEA_AREAS, ISSUE_SEVERITIES } from '@/lib/domain/feedbackCore';
import { ideaLabel, issueLabel, areaLabel, ideaTone, issueTone, severityTone, SEVERITY_LABEL } from '@/components/feedback/labels';

describe('Ideas and issues screens: every value has a name and a colour', () => {
  it('every idea status, issue status, area and severity has a label and a badge tone', () => {
    for (const s of IDEA_STATUSES) { expect(ideaLabel(s)).not.toBe(s); expect(ideaTone(s)).toMatch(/^badge-/); }
    for (const s of ISSUE_STATUSES) { expect(issueLabel(s)).not.toBe(s); expect(issueTone(s)).toMatch(/^badge-/); }
    for (const a of IDEA_AREAS) expect(areaLabel(a)).not.toBe(a);
    for (const s of ISSUE_SEVERITIES) { expect(SEVERITY_LABEL[s]).toBeTruthy(); expect(severityTone(s)).toMatch(/^badge-/); }
  });
  it('an unknown value falls back to itself and a neutral tone, never a blank', () => {
    expect(ideaLabel('mystery')).toBe('mystery');
    expect(issueTone('mystery')).toBe('badge-neutral');
  });
});

import { describe, it, expect } from 'vitest';
import { cleanSubmission } from '@/lib/domain/feedbackText';

describe('Privacy guard on every text box (item 13)', () => {
  it('AC-11: an email, a phone number, a 12-digit ID and an API key are replaced, and counted', () => {
    const r = cleanSubmission('Mail me at asha.rao@example.com or call 9876543210. Aadhaar 1234 5678 9012. Key sk-abcdefghijklmnopqrstuvwxyz123456', 2000);
    expect(r.removed).toBe(4);
    expect(r.text).not.toMatch(/asha\.rao|9876543210|1234 5678 9012|sk-abcdef/);
    expect(r.text).toContain('[email removed]'); expect(r.text).toContain('[phone removed]'); expect(r.text).toContain('[id number removed]'); expect(r.text).toContain('[api key removed]');
  });
  it('AC-11: clean text is unchanged and nothing is counted', () => {
    expect(cleanSubmission('The Next button does nothing on the SQL day 3 page.', 500)).toEqual({ text: 'The Next button does nothing on the SQL day 3 page.', removed: 0 });
  });
  it('AC-11: control characters are stripped, the text is trimmed and the maximum length holds', () => {
    expect(cleanSubmission('  a\u0000b\u0007c  ', 50)).toEqual({ text: 'abc', removed: 0 });
    expect(cleanSubmission('x'.repeat(600), 500).text).toHaveLength(500);
    expect(cleanSubmission('a@b.co '.repeat(100), 120).text.length).toBeLessThanOrEqual(120); // a longer replacement cannot push it over
  });
  it('a missing or non-text value becomes an empty string', () => {
    expect(cleanSubmission(undefined, 10)).toEqual({ text: '', removed: 0 });
    expect(cleanSubmission(12 as unknown as string, 10)).toEqual({ text: '', removed: 0 });
  });
});

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { parseDsn, buildEnvelope, reportError } from '@/lib/server/errorReport';

const DSN = 'https://abc123@o99.ingest.sentry.io/4507';
const env = { ...process.env };
beforeEach(() => { delete process.env.SENTRY_DSN; });
afterEach(() => { process.env = { ...env }; });

describe('error reporting to Sentry without an SDK', () => {
  it('reads a DSN into the ingest address and key, and refuses a bad one', () => {
    expect(parseDsn(DSN)).toEqual({ url: 'https://o99.ingest.sentry.io/api/4507/envelope/', key: 'abc123' });
    expect(parseDsn('not a dsn')).toBeNull(); expect(parseDsn(undefined)).toBeNull(); expect(parseDsn('http://k@h/')).toBeNull();
  });
  it('builds an envelope with the message, the stack and the route, and no email, name or request body', () => {
    const e = new Error('boom'); const text = buildEnvelope(e, { route: '/api/v1/x', method: 'POST', requestId: 'r-1' }, new Date('2026-06-01T00:00:00Z'));
    const lines = text.split('\n'); expect(lines).toHaveLength(3);
    expect(JSON.parse(lines[1])).toEqual({ type: 'event' });
    const ev = JSON.parse(lines[2]);
    expect(ev.level).toBe('error'); expect(ev.exception.values[0].value).toBe('boom'); expect(ev.tags).toMatchObject({ route: '/api/v1/x', method: 'POST', request_id: 'r-1' });
    expect(Object.keys(ev).sort()).toEqual(['environment', 'event_id', 'exception', 'level', 'platform', 'tags', 'timestamp']); // no user, request or extra-data section
    expect(JSON.stringify(ev.tags)).not.toMatch(/@|password/i);
  });
  it('does nothing and costs nothing when no DSN is set', async () => {
    let calls = 0; await reportError(new Error('x'), {}, async () => { calls++; return new Response('{}'); });
    expect(calls).toBe(0);
  });
  it('posts one envelope when a DSN is set, and never throws if Sentry is down', async () => {
    process.env.SENTRY_DSN = DSN;
    let hit: { url: string; auth: string } | null = null;
    await reportError(new Error('x'), { route: '/r' }, async (url, init) => { hit = { url: String(url), auth: String(new Headers(init?.headers).get('x-sentry-auth')) }; return new Response('{}'); });
    expect(hit!.url).toBe('https://o99.ingest.sentry.io/api/4507/envelope/'); expect(hit!.auth).toMatch(/sentry_key=abc123/);
    await expect(reportError(new Error('y'), {}, async () => { throw new Error('down'); })).resolves.toBeUndefined();
  });
});

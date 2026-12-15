import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { rateLimitShared, _resetRateLimits, sharedLimitConfig } from '@/lib/server/http';

const env = { ...process.env };
beforeEach(() => { _resetRateLimits(); delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN; delete process.env.KV_REST_API_URL; delete process.env.KV_REST_API_TOKEN; });
afterEach(() => { process.env = { ...env }; });

const ok = (n: number) => async () => new Response(JSON.stringify([{ result: n }, { result: 1 }]), { status: 200 });

describe('rate limit shared across instances (Redis over REST)', () => {
  it('without Redis settings it uses the in-memory limiter, as before', async () => {
    expect(sharedLimitConfig()).toBeNull();
    for (let i = 0; i < 2; i++) await rateLimitShared('k1', 2, 60_000);
    await expect(rateLimitShared('k1', 2, 60_000)).rejects.toMatchObject({ status: 429 });
  });
  it('with Redis settings it counts there: under the limit passes, over it is refused', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://r.example'; process.env.UPSTASH_REDIS_REST_TOKEN = 't';
    await expect(rateLimitShared('k2', 5, 60_000, ok(5))).resolves.toBeUndefined();
    await expect(rateLimitShared('k2', 5, 60_000, ok(6))).rejects.toMatchObject({ status: 429 });
  });
  it('sends one INCR with the window expiry, and never the bare key (it is namespaced)', async () => {
    process.env.KV_REST_API_URL = 'https://r.example'; process.env.KV_REST_API_TOKEN = 'tok';
    let seen: { url: string; auth: string | null; body: unknown[][] } | null = null;
    await rateLimitShared('login:ip:1', 5, 60_000, async (url, init) => { seen = { url: String(url), auth: new Headers(init?.headers).get('authorization'), body: JSON.parse(String(init?.body)) }; return ok(1)(); });
    expect(seen!.url).toBe('https://r.example/pipeline'); expect(seen!.auth).toBe('Bearer tok');
    expect(seen!.body[0][0]).toBe('INCR'); expect(String(seen!.body[0][1])).toMatch(/^rl:login:ip:1:/); expect(seen!.body[1][0]).toBe('PEXPIRE');
  });
  it('if Redis is down it falls back to the in-memory limiter instead of failing the request', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://r.example'; process.env.UPSTASH_REDIS_REST_TOKEN = 't';
    const down = async () => { throw new Error('network'); };
    for (let i = 0; i < 2; i++) await expect(rateLimitShared('k3', 2, 60_000, down)).resolves.toBeUndefined();
    await expect(rateLimitShared('k3', 2, 60_000, down)).rejects.toMatchObject({ status: 429 });
  });
});

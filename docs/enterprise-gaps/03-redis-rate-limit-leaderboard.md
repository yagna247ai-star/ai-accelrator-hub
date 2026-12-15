# 03 — Redis, rate limits, and leaderboard

**Status (updated 2026-12-01):** the shared limiter is **built, tested and deployed, but switched off** until Redis keys are set. Without them it uses the in-memory limiter (one instance only).

## Current state

- `app/api/health/route.ts:28` reports `redis: fallback — in-memory (dev only)` because `REDIS_URL` is unset.
- `apps/web/lib/server/http.ts:12`: the rate limiter is a fixed-window in-memory counter, "per instance only." The comment says production should use Redis.
- `apps/web/lib/gamification.ts`: the leaderboard tries Redis ZSET (`ZINCRBY t:{tenantId}:lb:weekly`) when configured, then Neo4j, then a Prisma aggregate over `xp_ledger`. With no Redis, it uses the Prisma aggregate.
- `RATE_LIMIT_WINDOW_MS=60000` and `RATE_LIMIT_MAX_REQUESTS=60` are set on production.

## Gap

- Vercel runs many function instances. Each has its own counter, so the effective rate limit is multiplied by the number of instances. Abuse protection on login and AI endpoints is weak.
- The leaderboard works through the Prisma fallback, which is slower but correct. Real-time ranking is not available.
- `PENDING_CREDENTIALS.md` names ElastiCache (ap-south-1) as the intended Redis, but nothing is provisioned.

## Risk

- Medium. Login brute-force and AI spend limits are not reliable across instances.

## Decision needed

- Redis provider. Options: Upstash (serverless, easy on Vercel) or ElastiCache in ap-south-1 (matches the data-residency plan, needs VPC access from Vercel, which is hard).

## Steps to close

1. Provision Redis and set `REDIS_URL` on Vercel Production.
2. Confirm `/api/health` reports `redis: configured`.
3. Confirm the rate limiter uses Redis when `REDIS_URL` is set. If it does not, move the limiter to Redis before launch.
4. Load-test login and an AI endpoint across two deployments to confirm the limit holds.

## Update 2026-12-01: what the code does now
- `lib/server/http.ts` has `rateLimitShared(key, max, windowMs)`: one `INCR` plus `PEXPIRE` per window over **Redis REST** (Upstash, or the Vercel-added `KV_REST_API_*` variables), key `rl:<key>:<window>`, a 1.5 second timeout. If Redis is not configured or cannot be reached it falls back to the in-memory limiter, so a Redis outage never blocks learners. `route()`, the register route and the AI coach all use it. Tests: `test/shared-rate-limit.test.ts` (4).
- **The variable is not `REDIS_URL`.** The limiter reads `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL` and `KV_REST_API_TOKEN`). A classic TCP `REDIS_URL` (ElastiCache) is **not** used by the limiter. `/api/health` now reports `redis: configured` when any of the three URL variables is set.
- **Leaderboard:** unchanged. The Redis `ZINCRBY` in `lib/gamification.ts` is a comment, not code. Rankings come from Neo4j (when enabled) or the Prisma aggregate over `xp_ledger`. Real-time ranking is not built.
- **Revised steps to close:** (1) create an Upstash Redis database (Vercel Marketplace adds the `KV_REST_API_*` variables for you); (2) redeploy; (3) confirm `/api/health` says `redis: configured`; (4) send more than the limit at a rate-limited route (for example sign-in) across two quick bursts and confirm a 429; (5) decide separately whether a real-time leaderboard is wanted.

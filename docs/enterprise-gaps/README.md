# Enterprise Production Gaps — AI Accelerator Hub

**Scope:** production at `https://aiachub.nachikethaenterprises.business` (Vercel team `nachiketha`, project `ai-accelerator-hub`).
**Snapshot:** 2026-12-01 (statuses re-checked against the code on that date; each file keeps its 2026-11-17 text and adds an "Update 2026-12-01" section). Earlier: 2026-11-17. Verified: production build passes, `/api/health` reports `db: ok`, `/login` returns 200, HSTS / CSP / X-Frame-Options headers present.

Each file covers one component: its current state (with code evidence), the gap, the risk, the decision needed from you, and the steps that close it.

| # | Component | Status | Blocking decision? |
|---|-----------|--------|--------------------|
| 01 | [Payments (Razorpay or Cashfree)](01-payments.md) | Code done for both gateways; fails closed, not live | Yes: choose a gateway, account and keys |
| 02 | [AI coach assistants](02-ai-coach.md) | 7 providers supported; Gemini key already set, **may be live: check** | Check once as a learner |
| 03 | [Redis, rate limits, leaderboard](03-redis-rate-limit-leaderboard.md) | Shared limiter built and deployed, off until keys | Yes: Upstash/KV keys |
| 04 | [Tenant isolation and RLS](04-tenancy-rls.md) | App-layer only; RLS not applied | Partly: approve rewrite and staging test |
| 05 | [Database and migrations](05-database-migrations.md) | **Mostly closed**: history in git, deploys apply migrations | Backups and a restore test |
| 06 | [Seed data and admin accounts](06-seed-and-admin-accounts.md) | Closed (reference data by the build, staff by script) | No |
| 07 | [File uploads, AV scanning, storage](07-file-uploads-and-storage.md) | Images live on Vercel Blob; PDF/video refused | Yes: scanner for PDF/video |
| 08 | [Graph database (Neo4j)](08-graph-neo4j.md) | Disabled; optional | Yes: needed or not |
| 09 | [GitHub OAuth](09-github-oauth.md) | Disabled | Yes: create OAuth app |
| 10 | [Observability](10-observability.md) | Server error reports built and deployed, off until `SENTRY_DSN` | Yes: Sentry project and DSN |
| 11 | [Vercel deployment and configuration](11-vercel-deployment.md) | **Mostly closed**: guarded script deploys on the custom domain | Preview uses production DB; no GitHub CI |

## Corrections to earlier reports

- **`FEATURE_PAYMENTS_MOCK_FALLBACK=true` has no effect.** No active code reads it. It appears only in `apps/web/_retired/`. Payments are off because the Razorpay keys are absent, and the route throws `notConfigured` ("Online payments are not enabled yet"). It is still worth deleting from Vercel to avoid confusion, but it is not a live risk.
- **AI assistants do not show mocks.** With no provider configured, `lib/ai/coach.ts` throws `notConfigured` ("AI coaches are not set up for this institution yet"). **Correction (2026-12-01):** the earlier claim that no code reads `GEMINI_API_KEY` was wrong; the provider chain reads it, so the coach may already be live (file 02).
- **Deploys apply migrations and content seeds (2026-12-01).** Every production build runs `prisma migrate deploy`, then `seed:content` and `seed:domains`, never the demo `seed.ts` (file 05). So "run the seed in production" is not a step anyone needs to do for course content.

## Check the `memberships` table once (no longer urgent)

The 2026-11 RLS run may have left RLS forced on `memberships`. Every deploy since has written and read production, and sign-in works, so it is almost certainly not blocking. Run the query in `04-tenancy-rls.md` (Steps, item 0) once to close the question.

## Decisions and actions needed (summary, 2026-12-01)

1. **Payments:** Razorpay or Cashfree, then an account, keys, a webhook and a test-mode run. Or leave payments off for launch.
2. **AI coach:** check once as a learner whether it already answers (the Gemini key is set). If not, set one provider key.
3. **Redis:** create an Upstash database (or add KV through Vercel) and set `UPSTASH_REDIS_REST_URL` and `_TOKEN` (or `KV_REST_API_*`). The code is ready.
4. **RLS:** approve the rewrite plan (file 04) and a staging database (a Neon branch). Not before.
5. **Database:** confirm Neon retention and test one restore; set up a disposable Postgres for the database tests.
6. **Uploads:** a ClamAV server for PDF and video, then `CLAMAV_HOST`.
7. **Neo4j:** needed or not. Keep off if not.
8. **GitHub sign-in:** create the OAuth app with the production-domain callback.
9. **Error monitoring:** create a Sentry project and set `SENTRY_DSN`. The code is ready.
10. **Deployment:** decide on preview databases and GitHub CI; delete the three unused `FEATURE_*` variables.

Closed since 2026-11-17: 06 (seed and admin), most of 05 (migrations), most of 11 (guarded deploys, custom domain).

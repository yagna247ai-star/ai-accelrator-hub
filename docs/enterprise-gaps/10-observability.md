# 10 — Observability (errors, analytics, tracing)

**Status (updated 2026-12-01):** server error reporting to Sentry is **built, tested and deployed, but off** until `SENTRY_DSN` is set. Product analytics and tracing are still not implemented.

## Current state

- `SENTRY_DSN`, `POSTHOG_KEY`, and `OTEL_EXPORTER_OTLP_ENDPOINT` are listed in `.env.example` and `PENDING_CREDENTIALS.md`.
- A search of `apps/web/lib`, `apps/web/app`, and `instrumentation*` found **no code that reads any of them.**
- Production sets none of these variables.
- Errors surface only in Vercel function logs. The health endpoint reports status but does not alert.

## Gap

- Production errors are invisible unless someone reads the Vercel logs.
- No way to measure learner funnel, drop-off, or AI spend over time.
- No alerting when the database or health check fails.

## Risk

- High operationally. Incidents will be found by users first.

## Decision needed

- Which provider: Sentry (errors), PostHog (analytics), and an OpenTelemetry backend such as Grafana Cloud (traces). A minimum is Sentry for errors.

## Steps to close

1. Create a Sentry project and set `SENTRY_DSN` on Vercel Production. Add the Sentry Next.js SDK, with source maps uploaded at build.
2. Add an alert on new error issues and on `/api/health` returning non-ok (uptime check).
3. Optionally add PostHog for funnel events (enrolment, activity submit, AI message, payment).
4. Trigger a test error in production and confirm it appears in Sentry.

## Update 2026-12-01
- **Built, without the Sentry SDK:** `lib/server/errorReport.ts` parses the DSN and posts one envelope (message, stack, route, method and request id) over HTTPS with a 2 second timeout, and never throws. `instrumentation.ts` calls it from Next's `onRequestError` hook for every unhandled server error, and does nothing when `SENTRY_DSN` is not set. It sends no email, name, request body or header (a test asserts the exact event keys). Tests: `test/error-report.test.ts` (4).
- **Not covered by this:** browser (client-side) errors, source maps, performance tracing, release tracking, and alert rules. Those need the SDK or Sentry-side settings.
- **To switch it on:** create a Sentry project, set `SENTRY_DSN` on Vercel Production, redeploy, then trigger one server error (for example call an API route with a deliberately bad internal state in a preview) and confirm it appears. Add an alert on new issues in Sentry, and an uptime check on `/api/health`.
- PostHog and OpenTelemetry (steps 3 above) remain unbuilt. Decide whether they are wanted before spending time on them.

# 01 — Payments (Razorpay)

**Status (updated 2026-12-01):** fails closed. Not live. Safe to launch without it, but learners cannot buy plans. Code is finished for **two** gateways; only accounts, keys and a test-mode run are missing.

## Current state

- `apps/web/lib/payments/razorpay.ts`
  - `paymentsConfigured()` is true only when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are both set. Production has neither.
  - Order creation throws `notConfigured('PAYMENTS', 'Online payments are not enabled yet…')` when unconfigured (line 37).
  - Webhook verification throws `notConfigured` when `RAZORPAY_WEBHOOK_SECRET` is missing (line 59).
  - Design is sound: the server creates orders, the browser never confirms payment, webhooks use HMAC-SHA256 with a constant-time compare and are deduplicated by event id.
- Route: `app/api/v1/billing/orders/route.ts`. Webhook route: `app/api/webhooks/razorpay`.
- `FEATURE_PAYMENTS_MOCK_FALLBACK=true` on production is **not read by any active code**. Only `_retired/` references it.

## Gap

- No Razorpay account or keys on Vercel.
- No webhook registered in the Razorpay dashboard. It should point to `https://aiachub.nachikethaenterprises.business/api/webhooks/razorpay` (the production domain; the old `.vercel.app` address is not the public one).
- Plans (`Plan` rows) are created by `packages/db/prisma/seed.ts`. That seed is **never** run by the production build (the build runs only `seed:content` and `seed:domains`, see file 05), so whether plan rows exist in production is **unverified**. Razorpay plan IDs are still pending.
- No end-to-end payment test has run against Razorpay test mode.

## Risk

- Low for launch if payments stay off. The route refuses orders.
- High if live keys are added without a verified webhook, an end-to-end test, and GST invoice review.

## Decision needed

- Launch with payments off, or set up the Razorpay account now (test keys first, then live).

## Steps to close

1. Create the Razorpay account (ap-south-1). Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` to Vercel Production.
2. Register the webhook URL above with the events the code handles. Confirm the signature with a test event.
3. Create the `Plan` rows in production without running the full demo seed (a small reviewed script or an admin screen), and confirm the Razorpay plan IDs.
4. Run an end-to-end test in test mode: order → checkout → webhook → entitlement → invoice.
5. Remove `FEATURE_PAYMENTS_MOCK_FALLBACK` from Vercel. It does nothing, and deleting it avoids confusion.
6. Only then switch to live keys.

## Update 2026-12-01: a second gateway exists
- `lib/payments/gateway.ts` switches gateways with `PAYMENT_PROVIDER=razorpay` (default) or `cashfree`. `lib/payments/cashfree.ts` has its own order creation and webhook verification (`app/api/webhooks/cashfree`); both write the same Order, Payment and Invoice rows.
- Either gateway needs its own keys and its own registered webhook. Nothing is live for either. Choose one before collecting keys.
- Tests: the Razorpay webhook has unit tests in `test/platform.test.ts`; nothing here has run against a gateway's test mode.

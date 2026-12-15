# 02 — AI coach assistants

**Status (updated 2026-12-01):** the code supports seven providers, and `GEMINI_API_KEY` is already set on production, so the coach **may already be live**. This has not been checked, because it needs a signed-in learner with credits. Check it first (steps below).

## Current state

- `apps/web/lib/ai/coach.ts`
  - The only provider is `anthropicProvider` (line 45). It is configured when `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN` is set. Neither is set on production.
  - `PROVIDERS` contains only Anthropic. A comment says self-hosted and OSS adapters go here.
  - When no provider is active, `coach.ts:96` throws `notConfigured('AI', …)` before any credit is spent. Nothing is mocked and nothing is faked.
  - Each message spends one `ai_credits` entitlement atomically and refunds on failure. Input is redacted before it reaches the model. Guardrails are appended to the system prompt.
  - Models in `PRICE`: `claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`. Requests use the beta header `server-side-fallback-2026-07-01`.
- `GEMINI_API_KEY` is set on production. **No code reads it.** `LITELLM_*` and `OPENAI_API_KEY` are also unread.

## Gap

- No provider key is wired, so the assistants are off.
- Gemini is not supported. Adding it requires a new adapter that implements the `AiProvider` interface.
- Model IDs and beta parameters have not been checked against a live account.

## Risk

- Low: the assistants are off, not broken.
- Medium once enabled: cost controls (`AI_TENANT_MONTHLY_BUDGET_USD`, `AI_USER_DAILY_BUDGET_USD`) are set, but spend tracking has not been tested end to end.

## Decision needed

- Which provider: Anthropic (ready in code, needs one key) or Gemini (needs a new adapter, which I can write).

## Steps to close

**If Anthropic:**
1. Add `ANTHROPIC_API_KEY` to Vercel Production. Remove the unused `GEMINI_API_KEY` if you do not want Gemini.
2. Redeploy. Sign in as a learner and send a message to a coach.
3. Confirm the response is live and a credit is spent. Confirm a refused or failed call refunds the credit.

**If Gemini:**
1. Write `geminiProvider` implementing `AiProvider`, add it to `PROVIDERS`, and add a unit test.
2. Set `GEMINI_API_KEY` (already present) and redeploy.
3. Run the same checks as above.

## Update 2026-12-01: corrections to the sections above
- The section "Current state" is out of date. `activeProvider()` in `lib/ai/coach.ts` now returns the **LangChain provider chain** in `lib/ai/providers/langchain.ts`, not only `anthropicProvider`. Supported keys: `ANTHROPIC_API_KEY` (default model `claude-haiku-5-5`), `GEMINI_API_KEY` or `GOOGLE_API_KEY` (`gemini-2.5-flash`), `OPENAI_API_KEY` (`gpt-4o-mini`), `XAI_API_KEY` (`grok-3-mini`), `ZHIPU_API_KEY` or `GLM_API_KEY` (`glm-4-flash`), `OPENROUTER_API_KEY`, `CEREBRAS_API_KEY`. A model can be overridden per provider with `AI_MODEL_<ID>`.
- So **Gemini is supported and no adapter needs writing.** The earlier statement that no code reads `GEMINI_API_KEY` is wrong.
- Still true: with no key set the coach throws `notConfigured` before any credit is spent; each message spends one `ai_credits` entitlement and refunds on failure; input is redacted first.
- Still unchecked: that the default model ids are valid on a live account; that spend tracking and the monthly and daily budgets work end to end.

### How to check it now (no code)
1. Sign in as a learner who has `ai_credits` remaining.
2. Open AI Coaches and send one question. A real answer means a provider is live; "AI coaches are not set up" means no key is reaching the app.
3. Confirm one credit was spent. Force a failure (for example a bad key in a preview) and confirm the credit comes back.

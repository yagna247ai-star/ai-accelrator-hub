/**
 * Server errors to Sentry, with no SDK (docs/enterprise-gaps/10-observability.md). Off until SENTRY_DSN is set.
 * It sends the message, the stack and the route only: never an email, a name, a request body or a header. It never throws.
 */
export type ErrorContext = { route?: string; method?: string; requestId?: string };

export function parseDsn(dsn: string | undefined): { url: string; key: string } | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn); const project = u.pathname.replace(/^\//, '');
    if (u.protocol !== 'https:' || !u.username || !/^\d+$/.test(project)) return null;
    return { url: `https://${u.host}/api/${project}/envelope/`, key: u.username };
  } catch { return null; }
}

export function buildEnvelope(err: unknown, ctx: ErrorContext, now = new Date()): string {
  const e = err instanceof Error ? err : new Error(String(err));
  const frames = (e.stack ?? '').split('\n').slice(1, 30).map(l => ({ filename: l.trim() }));
  const event = {
    event_id: crypto.randomUUID().replace(/-/g, ''), timestamp: now.getTime() / 1000, platform: 'node', level: 'error',
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'production',
    exception: { values: [{ type: e.name, value: e.message.slice(0, 500), stacktrace: { frames } }] },
    tags: { ...(ctx.route ? { route: ctx.route } : {}), ...(ctx.method ? { method: ctx.method } : {}), ...(ctx.requestId ? { request_id: ctx.requestId } : {}) },
  };
  return [JSON.stringify({ event_id: event.event_id, sent_at: now.toISOString() }), JSON.stringify({ type: 'event' }), JSON.stringify(event)].join('\n');
}

export async function reportError(err: unknown, ctx: ErrorContext = {}, fetchImpl: typeof fetch = fetch): Promise<void> {
  const dsn = parseDsn(process.env.SENTRY_DSN);
  if (!dsn) return;
  try {
    await fetchImpl(dsn.url, { method: 'POST', headers: { 'content-type': 'application/x-sentry-envelope', 'x-sentry-auth': `Sentry sentry_version=7, sentry_client=aihub/1.0, sentry_key=${dsn.key}` }, body: buildEnvelope(err, ctx), signal: AbortSignal.timeout(2000) });
  } catch { /* reporting must never break a request */ }
}

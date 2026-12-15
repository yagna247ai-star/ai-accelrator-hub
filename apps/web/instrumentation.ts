import type { Instrumentation } from 'next';

/** Unhandled server errors go to Sentry when SENTRY_DSN is set (lib/server/errorReport.ts). Otherwise this does nothing. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (!process.env.SENTRY_DSN) return;
  const { reportError } = await import('@/lib/server/errorReport');
  await reportError(err, { route: context.routePath, method: request.method, requestId: String(request.headers['x-request-id'] ?? '') });
};

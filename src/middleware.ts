/**
 * The sign-in gate (CS-1). Every route needs a signed-in, active member except the sign-in
 * page and the sign-in callback. Unauthenticated page requests go to /sign-in with a return
 * URL; API requests get 401. /admin is staff only. Every response gets the CS-8 headers.
 */
import { defineMiddleware } from 'astro:middleware';
import { createBackend } from './lib/server/backend';
import { json, SECURITY_HEADERS } from './lib/server/http';

const PUBLIC = ['/sign-in', '/auth/confirm', '/api/auth/sign-in'];
const isPublic = (path: string) => PUBLIC.some((p) => path === p || path === `${p}/`);

function withHeaders(res: Response): Response {
  try {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!res.headers.has(k)) res.headers.set(k, v);
    return res;
  } catch {
    // Some responses (e.g. Response.redirect) have immutable headers: copy them.
    const copy = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!copy.headers.has(k)) copy.headers.set(k, v);
    return copy;
  }
}

export const onRequest = defineMiddleware(async (ctx, next) => {
  const path = ctx.url.pathname;
  const backend = await createBackend(ctx);
  if (!backend) {
    // Fail closed: no sign-in configured means no pages.
    return withHeaders(new Response('Sign-in is not configured for this deployment.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }));
  }
  ctx.locals.backend = backend;
  const viewer = await backend.getViewer();
  ctx.locals.viewer = viewer;

  if (!viewer && !isPublic(path)) {
    if (path.startsWith('/api/')) return withHeaders(json({ error: 'Please sign in again.' }, 401));
    return withHeaders(ctx.redirect(`/sign-in?next=${encodeURIComponent(path + ctx.url.search)}`, 303));
  }
  if (path.startsWith('/admin') && viewer?.role !== 'staff') {
    return withHeaders(new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } }));
  }
  return withHeaders(await next());
});

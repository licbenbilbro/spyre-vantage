/**
 * The sign-in gate (CS-1). Every route needs a signed-in, active member except the sign-in
 * page and the sign-in callback. Unauthenticated page requests go to /sign-in with a return
 * URL; API requests get 401. /admin is staff only. Every response gets the CS-8 headers.
 * A signed-in viewer who has not accepted the current Terms (site.yaml legalVersion) is sent to
 * /welcome first; only the Terms and Privacy pages and sign-out are open to them until then.
 * The unbranded share page (/s/{token}) and its interest endpoint need no sign-in. On a share
 * domain (SHARE_HOSTS) only that page, its endpoints and static files exist; everything else is 404.
 * An offer's share page may also have an email gate (/api/share-access); see share-gate.ts.
 */
import { defineMiddleware } from 'astro:middleware';
import { createBackend } from './lib/server/backend';
import { json, SECURITY_HEADERS } from './lib/server/http';
import { getSite } from './lib/site';
import { slugForHost } from './lib/share';

const PUBLIC = ['/sign-in', '/auth/confirm', '/api/auth/sign-in'];
const TERMS_EXEMPT = ['/welcome', '/terms', '/privacy', '/api/auth/sign-out'];
const matches = (list: string[], path: string) => list.some((p) => path === p || path === `${p}/`);
const SHARE_API = ['/api/guest-interest', '/api/share-access'];
const isShare = (path: string) => /^\/s\/[^/]+\/?$/.test(path) || matches(SHARE_API, path);
const isPublic = (path: string) => matches(PUBLIC, path) || isShare(path);
const notFound = () => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });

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
  const shareHost = !!slugForHost(ctx.request.headers.get('host'));
  if (shareHost && path !== '/' && !matches(SHARE_API, path)) return withHeaders(notFound());
  const backend = await createBackend(ctx);
  if (!backend) {
    // Fail closed: no sign-in configured means no pages.
    return withHeaders(new Response('Sign-in is not configured for this deployment.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } }));
  }
  ctx.locals.backend = backend;
  if (shareHost) return withHeaders(path === '/' ? await next('/s/_host') : await next());
  if (isShare(path)) return withHeaders(await next());
  const viewer = await backend.getViewer();
  ctx.locals.viewer = viewer;

  if (!viewer && !isPublic(path)) {
    if (path.startsWith('/api/')) return withHeaders(json({ error: 'Please sign in again.' }, 401));
    return withHeaders(ctx.redirect(`/sign-in?next=${encodeURIComponent(path + ctx.url.search)}`, 303));
  }
  if (viewer && !isPublic(path) && !matches(TERMS_EXEMPT, path) && viewer.termsVersion !== getSite().legalVersion) {
    if (path.startsWith('/api/')) return withHeaders(json({ error: 'Please accept the Terms of use first.' }, 403));
    return withHeaders(ctx.redirect(`/welcome?next=${encodeURIComponent(path + ctx.url.search)}`, 303));
  }
  if (path.startsWith('/admin') && viewer?.role !== 'staff') {
    return withHeaders(new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } }));
  }
  return withHeaders(await next());
});

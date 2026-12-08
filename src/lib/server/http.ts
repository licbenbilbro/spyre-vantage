/** Small helpers shared by the API routes and the middleware. */

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });

/** Reads a JSON body, or null if it is missing, too large or not JSON. */
export async function readJson(request: Request, maxBytes = 32_000): Promise<unknown | null> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) return null;
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** A same-site path to return to after sign-in: must start with a single "/", never "//" or "/\". */
export function safeNext(next: string | null | undefined, fallback = '/offerings'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  if (next.startsWith('/sign-in') || next.startsWith('/auth/') || next.startsWith('/api/') || next.startsWith('/welcome')) return fallback;
  return next;
}

/** CS-8 and CS-1 response headers. */
export const SECURITY_HEADERS: Record<string, string> = {
  'content-security-policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    // YouTube: the video thumbnail, and the player, which loads only when a member presses play.
    "img-src 'self' data: https://i.ytimg.com",
    "frame-src https://www.youtube-nocookie.com",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'x-robots-tag': 'noindex, nofollow, noarchive',
  // Pages are per member: never cache them in a shared CDN or the back/forward cache after sign-out.
  'cache-control': 'private, no-store',
};

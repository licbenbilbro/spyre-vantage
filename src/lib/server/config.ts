/**
 * Server settings, read from the host's environment at request time (CS-10: secrets never
 * live in the repo). See .env.example for the full list.
 *
 * Which back end serves sign-in and data:
 *  - supabase: SUPABASE_URL and SUPABASE_ANON_KEY are set. The production path.
 *  - local:    the STAND-IN (fictional member, in-memory data). Only in `astro dev` or when
 *              VANTAGE_STANDIN=1, and never on Vercel, so a deploy cannot silently ship without sign-in.
 *  - unconfigured: anything else. Every request gets a 503 (fail closed).
 */
export type BackendKind = 'supabase' | 'local' | 'unconfigured';

export const env = (name: string): string | undefined => {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
};

export function backendKind(): BackendKind {
  if (env('SUPABASE_URL') && env('SUPABASE_ANON_KEY')) return 'supabase';
  if (env('VERCEL')) return 'unconfigured';
  if (import.meta.env.DEV || env('VANTAGE_STANDIN') === '1') return 'local';
  return 'unconfigured';
}

/** Comma-separated list in INTEREST_NOTIFY_TO (IF-13: recipients change without a code change). */
export const notifyRecipients = (): string[] =>
  (env('INTEREST_NOTIFY_TO') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** Public origin for links in emails, e.g. https://vantage.example.com. Falls back to the request's origin. */
export const siteUrl = (requestUrl: URL): string => (env('SITE_URL') ?? requestUrl.origin).replace(/\/$/, '');

/** Session cookies are Secure on Vercel and on any https request. */
export const isSecureContext = (requestUrl: URL): boolean => requestUrl.protocol === 'https:' || !!env('VERCEL');

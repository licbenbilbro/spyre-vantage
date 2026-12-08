/**
 * Helpers for the sign-in pages: the "check your email" note, the return URL kept while the
 * member opens their email, and the network-address hash used by the rate limit.
 */
import type { APIContext, AstroCookies } from 'astro';
import { env, isSecureContext } from './config';
import { safeNext } from './http';

/** Seconds before "Resend link" is offered (Supabase allows one link a minute per address). */
export const RESEND_SECONDS = 60;

const CHECK = 'vc_sign_in_check';
const NEXT = 'vc_sign_in_next';
const opts = (url: URL) => ({ path: '/', httpOnly: true, sameSite: 'lax' as const, secure: isSecureContext(url), maxAge: 60 * 60 });

/** What the "check your email" screen shows. previewLink: the stand-in only. */
export interface CheckNote {
  email: string;
  sentAt: number;
  previewLink?: string;
}

/**
 * Kept in an httpOnly cookie for an hour, never in the URL, so the address stays out of logs.
 * The return URL is kept too, so a link opened in the same browser lands where the member was going.
 */
export function rememberSignIn(cookies: AstroCookies, url: URL, note: CheckNote, next: string) {
  cookies.set(CHECK, JSON.stringify(note), opts(url));
  cookies.set(NEXT, next, opts(url));
}

export function readCheckNote(cookies: AstroCookies): CheckNote | null {
  try {
    const v = cookies.get(CHECK)?.json() as Partial<CheckNote> | undefined;
    if (!v || typeof v.email !== 'string' || typeof v.sentAt !== 'number') return null;
    return { email: v.email, sentAt: v.sentAt, previewLink: typeof v.previewLink === 'string' && v.previewLink.startsWith('/auth/confirm?') ? v.previewLink : undefined };
  } catch {
    return null;
  }
}

/** The return URL: from the link itself, else from this browser's sign-in request, else /offerings. */
export function returnUrl(cookies: AstroCookies, fromLink: string | null | undefined): string {
  return safeNext(fromLink || cookies.get(NEXT)?.value);
}

export function forgetSignIn(cookies: AstroCookies) {
  cookies.delete(CHECK, { path: '/' });
  cookies.delete(NEXT, { path: '/' });
}

/**
 * A one-way hash of the requester's network address, salted with a server setting, so the rate
 * limit can count requests without storing the address itself.
 */
export async function clientHash(ctx: Pick<APIContext, 'request' | 'clientAddress'>): Promise<string | null> {
  let ip = ctx.request.headers.get('x-real-ip') ?? ctx.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
  if (!ip) {
    try {
      ip = ctx.clientAddress;
    } catch {
      return null;
    }
  }
  if (!ip) return null;
  const salt = env('SIGN_IN_SALT') ?? env('SUPABASE_ANON_KEY') ?? 'vantage';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`vantage-sign-in:${salt}:${ip}`));
  return [...new Uint8Array(digest)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

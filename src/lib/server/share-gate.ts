/**
 * The share page's email gate (offers whose share block has `gate`). The visitor types an email
 * address and gets in at once, with no confirmation email or code. The address is recorded
 * (register_share_access) and the browser keeps a signed, httpOnly cookie for that offer, so it is
 * not asked again for 90 days. The signature only stops a hand-made cookie from skipping the form;
 * the address itself is not verified.
 */
import type { AstroCookies } from 'astro';
import { env, isSecureContext } from './config';

const DAYS = 90;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const cookieName = (slug: string) => `sv_gate_${slug.replace(/[^a-z0-9]/g, '_')}`;

export const isEmail = (s: string) => s.length >= 3 && s.length <= 160 && EMAIL.test(s);

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

async function sign(text: string): Promise<string> {
  const secret = env('SHARE_GATE_SECRET') ?? env('SIGN_IN_SALT') ?? env('SUPABASE_ANON_KEY') ?? 'vantage';
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(`vantage-share-gate:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text))));
}

/** Lets this browser in to the offer's share page and remembers the address it entered. */
export async function grantAccess(cookies: AstroCookies, url: URL, slug: string, email: string) {
  const exp = Math.floor(Date.now() / 1000) + DAYS * 86400;
  const e = b64(new TextEncoder().encode(email));
  const value = `${exp}.${e}.${await sign(`${slug}|${exp}|${e}`)}`;
  cookies.set(cookieName(slug), value, { path: '/', httpOnly: true, sameSite: 'lax', secure: isSecureContext(url), maxAge: DAYS * 86400 });
}

/** The address this browser entered for the offer, or null if it has not been let in (or the cookie is bad or expired). */
export async function accessEmail(cookies: AstroCookies, slug: string): Promise<string | null> {
  const v = cookies.get(cookieName(slug))?.value ?? '';
  const [exp, e, sig] = v.split('.');
  if (!exp || !e || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return null;
  if ((await sign(`${slug}|${exp}|${e}`)) !== sig) return null;
  try {
    const email = unb64(e);
    return isEmail(email) ? email : null;
  } catch {
    return null;
  }
}

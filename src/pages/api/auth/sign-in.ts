/**
 * POST from the sign-in form (and its "Resend link" button). Open sign-in (Dec 8, 2026): any
 * valid address gets a link; every address typed is recorded, valid or not. On success the
 * member sees "Check your email" (/sign-in?sent=1); the address is kept in a cookie, never the URL.
 * Local stand-in: the preview shortcuts (role buttons) sign in at once.
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { LocalBackend } from '../../../lib/server/local-backend';
import { safeNext } from '../../../lib/server/http';
import { siteUrl } from '../../../lib/server/config';
import { clientHash, rememberSignIn } from '../../../lib/server/sign-in';

export const prerender = false;

const Email = z.string().max(160).email();

export const POST: APIRoute = async (ctx) => {
  const { locals, request, redirect, url, cookies } = ctx;
  const form = await request.formData().catch(() => null);
  const next = safeNext(form?.get('next')?.toString());
  const back = (q: string) => redirect(`/sign-in?${q}&next=${encodeURIComponent(next)}`, 303);

  const role = form?.get('role')?.toString();
  if (locals.backend instanceof LocalBackend && role) {
    locals.backend.signInAs(role === 'member' ? 'member' : 'staff');
    return redirect(next, 303);
  }

  const entered = (form?.get('email')?.toString() ?? '').trim().slice(0, 160);
  if (!entered) return back('error=email');
  const valid = Email.safeParse(entered);
  const email = valid.success ? valid.data.toLowerCase() : null;
  const callback = `${siteUrl(url)}/auth/confirm?next=${encodeURIComponent(next)}`;
  const result = await locals.backend.requestSignIn({ entered, email, client: await clientHash(ctx) }, callback);
  if (!result.ok) return back(`error=${result.error === 'invalid' ? 'email' : result.error === 'rate_limited' ? 'rate' : 'send'}`);
  rememberSignIn(cookies, url, { email: email!, sentAt: Date.now(), previewLink: result.previewLink }, next);
  return back('sent=1');
};

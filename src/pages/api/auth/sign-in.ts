/**
 * POST from the sign-in form. Supabase: emails an invite-only sign-in link and returns to
 * /sign-in?sent=1 whatever the address, so the form never reveals who is a member.
 * Local stand-in: signs in at once as the chosen role.
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { LocalBackend } from '../../../lib/server/local-backend';
import { safeNext } from '../../../lib/server/http';
import { siteUrl } from '../../../lib/server/config';

export const prerender = false;

const Email = z.string().trim().toLowerCase().max(160).email();

export const POST: APIRoute = async ({ locals, request, redirect, url }) => {
  const form = await request.formData().catch(() => null);
  const next = safeNext(form?.get('next')?.toString());
  const back = (q: string) => redirect(`/sign-in?${q}&next=${encodeURIComponent(next)}`, 303);

  if (locals.backend instanceof LocalBackend) {
    locals.backend.signInAs(form?.get('role') === 'member' ? 'member' : 'staff');
    return redirect(next, 303);
  }

  const email = Email.safeParse(form?.get('email')?.toString() ?? '');
  if (!email.success) return back('error=email');
  const callback = `${siteUrl(url)}/auth/confirm?next=${encodeURIComponent(next)}`;
  const result = await locals.backend.requestSignIn(email.data, callback);
  return result.ok ? back('sent=1') : back('error=send');
};

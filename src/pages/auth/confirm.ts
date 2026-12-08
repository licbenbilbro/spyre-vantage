/**
 * Where the emailed sign-in link lands. Accepts token_hash + type (the email template in
 * docs/phase-4-setup.md, which works when the link is opened on another device) or a PKCE
 * code (Supabase's default template, same browser only).
 */
import type { APIRoute } from 'astro';
import { safeNext } from '../../lib/server/http';

export const prerender = false;

export const GET: APIRoute = async ({ locals, url, redirect }) => {
  const next = safeNext(url.searchParams.get('next'));
  const ok = await locals.backend.completeSignIn(url.searchParams);
  return redirect(ok ? next : `/sign-in?error=link&next=${encodeURIComponent(next)}`, 303);
};

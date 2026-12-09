/**
 * /api/share-access: the share page's email gate. A plain form post (works without JavaScript):
 *  POST offer, email, token?, website → 303 back to the share page.
 * A valid address is recorded and the browser let in at once (no confirmation email or code).
 * A bad address or the rate limit sends the visitor back to the gate with ?gate=invalid or ?gate=busy.
 * website is a hidden honeypot: when it is filled nothing is saved and nobody is let in.
 */
import type { APIRoute } from 'astro';
import { sharedOffer, slugForHost, slugForToken } from '../../lib/share';
import { RateLimitedError } from '../../lib/server/backend';
import { clientHash } from '../../lib/server/sign-in';
import { grantAccess, isEmail } from '../../lib/server/share-gate';

export const prerender = false;

export const POST: APIRoute = async (ctx) => {
  const { locals, request, cookies, url, redirect } = ctx;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  const field = (k: string) => String(form.get(k) ?? '').trim();
  const slug = field('offer');
  const token = field('token');

  // Where the page lives: a share domain's home page, or /s/{token}. Both must name this offer.
  const hostSlug = slugForHost(request.headers.get('host'));
  const back = hostSlug ? (hostSlug === slug ? '/' : null) : slugForToken(token) === slug ? `/s/${token}` : null;
  const offer = back ? await sharedOffer(slug) : undefined;
  if (!back || !offer?.share.gate) return new Response('Not found', { status: 404 });

  const email = field('email').slice(0, 160);
  if (field('website')) return redirect(back, 303);
  if (!isEmail(email)) return redirect(`${back}?gate=invalid`, 303);

  try {
    await locals.backend.registerShareAccess({
      offer: offer.slug,
      email,
      userAgent: (request.headers.get('user-agent') ?? '').slice(0, 400),
      client: await clientHash(ctx),
    });
  } catch (e) {
    if (e instanceof RateLimitedError) return redirect(`${back}?gate=busy`, 303);
    console.error('[share-access] save failed', e instanceof Error ? e.message : e);
    return redirect(`${back}?gate=error`, 303);
  }
  await grantAccess(cookies, url, offer.slug, email);
  return redirect(back, 303);
};

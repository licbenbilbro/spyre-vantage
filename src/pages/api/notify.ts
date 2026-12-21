/**
 * /api/notify (Dec 21, 2026): Notify me on a Coming soon offer.
 *  POST { offer, on }  (JSON)        → { on }
 *  POST offer=…&on=1|0 (a plain form, without JavaScript) → back to /offerings#coming-soon
 * Only an offer this viewer can see, and only while it is Coming soon.
 */
import type { APIRoute } from 'astro';
import { SLUG } from '../../lib/interest';
import { visibleOffers, groupOf } from '../../lib/offers';
import { json, readJson } from '../../lib/server/http';
import { RateLimitedError } from '../../lib/server/backend';

export const prerender = false;

export const POST: APIRoute = async ({ locals, request, redirect }) => {
  const viewer = locals.viewer!;
  const isForm = (request.headers.get('content-type') ?? '').includes('application/x-www-form-urlencoded');
  let offer: unknown;
  let on: unknown;
  if (isForm) {
    const form = await request.formData().catch(() => null);
    offer = form?.get('offer');
    on = form?.get('on') === '1';
  } else {
    const body = (await readJson(request)) as { offer?: unknown; on?: unknown } | null;
    offer = body?.offer;
    on = body?.on;
  }
  if (typeof offer !== 'string' || !SLUG.test(offer) || typeof on !== 'boolean') return json({ error: 'Please try again.' }, 400);

  const target = (await visibleOffers(viewer)).find((o) => o.slug === offer);
  if (!target) return json({ error: 'Unknown offer.' }, 404);
  if (groupOf(target) !== 'coming') return json({ error: 'This offering is not coming soon.' }, 400);

  try {
    await locals.backend.setNotify(viewer, target.slug, on);
  } catch (e) {
    if (e instanceof RateLimitedError) return json({ error: 'You have made several changes in the last hour. Please try again later.' }, 429);
    console.error('[notify] save failed', e instanceof Error ? e.message : e);
    return json({ error: 'Could not save that. Please try again.' }, 503);
  }
  return isForm ? redirect('/offerings#coming-soon', 303) : json({ on });
};

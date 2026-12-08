/**
 * /api/interest (IF-7 to IF-13).
 *  GET  ?offer={slug}  → { record } for the signed-in member, or { record: null }
 *  POST { offer, name, email, amount, questions, eligible? } → { record, updated }
 * The legal-text version is the server's, not the browser's (CS-7).
 */
import type { APIRoute } from 'astro';
import { checkAgainstOffer, InterestInput, SLUG } from '../../lib/interest';
import { findVisiblePage } from '../../lib/offers';
import { getSite, fill } from '../../lib/site';
import { json, readJson } from '../../lib/server/http';
import { RateLimitedError } from '../../lib/server/backend';
import { interestEmails, sendEmail } from '../../lib/server/email';
import { siteUrl } from '../../lib/server/config';

export const prerender = false;

export const GET: APIRoute = async ({ locals, url }) => {
  const viewer = locals.viewer!;
  const slug = url.searchParams.get('offer') ?? '';
  if (!SLUG.test(slug) || !(await findVisiblePage(slug, viewer))) return json({ error: 'Unknown offer.' }, 404);
  try {
    return json({ record: await locals.backend.getInterest(viewer, slug) });
  } catch (e) {
    console.error('[interest] lookup failed', e instanceof Error ? e.message : e);
    return json({ error: 'Could not load your response.' }, 503);
  }
};

export const POST: APIRoute = async ({ locals, request, url }) => {
  const viewer = locals.viewer!;
  // STAND-IN test hook (IF-10): ?fail=1 simulates an outage, only with the local back end.
  if (locals.backend.kind === 'local' && url.searchParams.has('fail')) return json({ error: 'Simulated failure.' }, 503);

  const parsed = InterestInput.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Please check the form.' }, 400);
  const input = parsed.data;
  const offer = await findVisiblePage(input.offer, viewer);
  if (!offer) return json({ error: 'Unknown offer.' }, 404);
  const problem = checkAgainstOffer(input, offer);
  if (problem) return json({ error: problem }, 400);

  const site = getSite();
  let saved;
  try {
    saved = await locals.backend.saveInterest(viewer, {
      offer: offer.slug,
      name: input.name,
      email: input.email,
      amount: input.amount,
      questions: input.questions,
      legalVersion: site.legalVersion,
      userAgent: (request.headers.get('user-agent') ?? '').slice(0, 400),
    });
  } catch (e) {
    if (e instanceof RateLimitedError) return json({ error: 'You have sent several responses in the last hour. Please try again later.' }, 429);
    console.error('[interest] save failed', e instanceof Error ? e.message : e);
    return json({ error: 'Could not save your interest.' }, 503);
  }

  // IF-13. The record is saved, so an email problem is logged but does not fail the request.
  const c = offer.content!;
  const mails = interestEmails({
    record: saved.record,
    updated: saved.updated,
    viewer,
    offerLabel: c.interest.offerLabel,
    pageUrl: `${siteUrl(url)}/offerings/${offer.slug}`,
    interestNotice: fill(site.interestNotice, { vehicle: c.disclaimer.vehicle.replace(/^the /, '') }),
    irEmail: offer.facts.H1.value?.irEmail ?? (site.investorRelationsEmail.includes('@') ? site.investorRelationsEmail : undefined),
  });
  await Promise.allSettled(mails.map(sendEmail));

  return json(saved);
};

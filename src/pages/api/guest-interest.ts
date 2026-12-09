/**
 * /api/guest-interest: interest from the unbranded share page, where visitors are not signed in.
 *  POST { offer, name, email, firm?, amount, questions, eligible?, website } → { submittedAt }
 * Only offers with an active share link are accepted. website is a hidden honeypot field: when it
 * is filled the request looks successful but nothing is saved. Rate limits live in the database
 * (5 per network address and 3 per email an hour, 300 per offer a day).
 */
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { checkAgainstOffer, InterestInput } from '../../lib/interest';
import { isShared, sharedOffer, slugForHost } from '../../lib/share';
import { getSite } from '../../lib/site';
import { json, readJson } from '../../lib/server/http';
import { RateLimitedError } from '../../lib/server/backend';
import { clientHash } from '../../lib/server/sign-in';
import { sendEmail } from '../../lib/server/email';
import { notifyRecipients } from '../../lib/server/config';

export const prerender = false;

const GuestInput = InterestInput.extend({
  firm: z.string().trim().max(120, 'Firm is too long.').default(''),
  website: z.string().max(200).default(''),
});

export const POST: APIRoute = async (ctx) => {
  const { locals, request, url } = ctx;
  if (locals.backend.kind === 'local' && url.searchParams.has('fail')) return json({ error: 'Simulated failure.' }, 503);

  const parsed = GuestInput.safeParse(await readJson(request));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Please check the form.' }, 400);
  const input = parsed.data;
  // A share domain may only post for its own offer.
  const hostSlug = slugForHost(request.headers.get('host'));
  if ((hostSlug && hostSlug !== input.offer) || !isShared(input.offer)) return json({ error: 'Unknown offer.' }, 404);
  const offer = await sharedOffer(input.offer);
  if (!offer) return json({ error: 'Unknown offer.' }, 404);
  const problem = checkAgainstOffer(input, offer);
  if (problem) return json({ error: problem }, 400);

  if (input.website) return json({ submittedAt: new Date().toISOString() });

  const site = getSite();
  let saved;
  try {
    saved = await locals.backend.saveGuestInterest({
      offer: offer.slug,
      name: input.name,
      email: input.email,
      firm: input.firm,
      amount: input.amount,
      questions: input.questions,
      legalVersion: site.legalVersion,
      userAgent: (request.headers.get('user-agent') ?? '').slice(0, 400),
      client: await clientHash(ctx),
    });
  } catch (e) {
    if (e instanceof RateLimitedError) return json({ error: 'Several responses have been sent from here recently. Please try again later.' }, 429);
    console.error('[guest-interest] save failed', e instanceof Error ? e.message : e);
    return json({ error: 'Could not save your interest.' }, 503);
  }

  // Internal notification only (INTEREST_NOTIFY_TO). The visitor gets no email from this site.
  const to = notifyRecipients();
  if (to.length) {
    await sendEmail({
      to,
      replyTo: input.email,
      subject: `Share page interest: ${offer.content!.interest.offerLabel} (${input.amount})`,
      text: [
        `New interest from the share page for ${offer.content!.interest.offerLabel}.`,
        '',
        `Name: ${input.name}`,
        `Email: ${input.email}`,
        `Firm: ${input.firm || '(not given)'}`,
        `Potential amount: ${input.amount}`,
        `Questions: ${input.questions || '(none)'}`,
        '',
        `Download all interest for this offer from /admin/interest/${offer.slug}.csv`,
      ].join('\n'),
    }).catch(() => {});
  }
  return json(saved);
};

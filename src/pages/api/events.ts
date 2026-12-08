/**
 * /api/events (ET-1 to ET-3): engagement events in batches, also from sendBeacon on page exit.
 * Only events for offers the member can see are kept; staff events are flagged and left out
 * of summaries by the database.
 */
import type { APIRoute } from 'astro';
import { EventBatch } from '../../lib/interest';
import { allOffers, canSee } from '../../lib/offers';
import { json, readJson } from '../../lib/server/http';
import { LocalBackend } from '../../lib/server/local-backend';

export const prerender = false;

export const POST: APIRoute = async ({ locals, request }) => {
  const viewer = locals.viewer!;
  const parsed = EventBatch.safeParse(await readJson(request, 64_000));
  if (!parsed.success) return json({ error: 'Invalid events.' }, 400);
  const visible = new Set((await allOffers()).filter((o) => canSee(o, viewer)).map((o) => o.slug));
  const events = parsed.data.events.filter((e) => visible.has(e.offer));
  if (events.length) {
    try {
      await locals.backend.recordEvents(viewer, events);
    } catch (e) {
      console.error('[events] not recorded', e instanceof Error ? e.message : e);
      return json({ error: 'Not recorded.' }, 503);
    }
  }
  return new Response(null, { status: 204 });
};

/** STAND-IN only: lets the end-to-end tests read back what this browser's stand-in member sent. */
export const GET: APIRoute = async ({ locals }) => {
  if (!(locals.backend instanceof LocalBackend)) return new Response(null, { status: 404 });
  return json({ events: locals.backend.eventsFor(locals.viewer!) });
};

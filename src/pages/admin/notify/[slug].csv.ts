/** Staff-only CSV of the members who asked to hear when an offer opens (Notify me, Dec 21, 2026). Logged (CS-9). */
import type { APIRoute } from 'astro';
import { allOffers } from '../../../lib/offers';
import { toCsv } from '../../../lib/server/csv';

export const prerender = false;

export const GET: APIRoute = async ({ locals, params }) => {
  const viewer = locals.viewer!;
  if (viewer.role !== 'staff') return new Response('Not found', { status: 404 });
  const offer = (await allOffers()).find((o) => o.slug === params.slug);
  if (!offer) return new Response('Not found', { status: 404 });
  let rows;
  try {
    rows = await locals.backend.exportNotify(viewer, offer.slug);
  } catch (e) {
    console.error('[admin] notify export failed', e instanceof Error ? e.message : e);
    return new Response('Export failed', { status: 503 });
  }
  const csv = toCsv(['Name', 'Email', 'Role', 'Asked'], rows.map((r) => [r.name, r.email, r.role, r.requestedAt]));
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="notify-me-${offer.slug}-${stamp}.csv"`,
    },
  });
};

/**
 * Staff-only CSV of who has looked at an offer: members' page views on the members site, and
 * openings of the share page by the address entered at its email gate. Logged (CS-9).
 */
import type { APIRoute } from 'astro';
import { allOffers } from '../../../lib/offers';
import { toCsv } from '../../../lib/server/csv';

export const prerender = false;

export const GET: APIRoute = async ({ locals, params }) => {
  const viewer = locals.viewer!;
  if (viewer.role !== 'staff') return new Response('Not found', { status: 404 });
  const offer = (await allOffers()).find((o) => o.slug === params.slug);
  if (!offer?.page) return new Response('Not found', { status: 404 });
  let rows;
  try {
    rows = await locals.backend.exportPageViews(viewer, offer.slug);
  } catch (e) {
    console.error('[admin] page view export failed', e instanceof Error ? e.message : e);
    return new Response('Export failed', { status: 503 });
  }
  const csv = toCsv(
    ['Email', 'Where', 'Role', 'Views', 'First view', 'Last view'],
    rows.map((r) => [r.email, r.source, r.role, r.views, r.firstView, r.lastView]),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="page-views-${offer.slug}-${stamp}.csv"`,
    },
  });
};

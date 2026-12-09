/** Staff-only CSV of every email address entered at an offer's share page email gate. Logged (CS-9). */
import type { APIRoute } from 'astro';
import { allOffers } from '../../../lib/offers';
import { toCsv } from '../../../lib/server/csv';

export const prerender = false;

export const GET: APIRoute = async ({ locals, params }) => {
  const viewer = locals.viewer!;
  if (viewer.role !== 'staff') return new Response('Not found', { status: 404 });
  const offer = (await allOffers()).find((o) => o.slug === params.slug);
  if (!offer?.share?.gate) return new Response('Not found', { status: 404 });
  let rows;
  try {
    rows = await locals.backend.exportShareAccess(viewer, offer.slug);
  } catch (e) {
    console.error('[admin] share access export failed', e instanceof Error ? e.message : e);
    return new Response('Export failed', { status: 503 });
  }
  const csv = toCsv(
    ['Email', 'First entered', 'Last entered', 'Times entered'],
    rows.map((r) => [r.email, r.firstEntered, r.lastEntered, r.timesEntered]),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="share-page-emails-${offer.slug}-${stamp}.csv"`,
    },
  });
};

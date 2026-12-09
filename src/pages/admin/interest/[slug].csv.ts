/** IF-14: staff-only CSV of all interest for one offer. Each export is logged (CS-9). */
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
    rows = await locals.backend.exportInterest(viewer, offer.slug);
  } catch (e) {
    console.error('[admin] export failed', e instanceof Error ? e.message : e);
    return new Response('Export failed', { status: 503 });
  }
  const csv = toCsv(
    ['Submitted', 'Updated', 'Name', 'Email', 'Firm', 'Potential amount', 'Questions', 'Legal text version', 'Source', 'Member ID'],
    rows.map((r) => [r.submittedAt, r.updatedAt, r.name, r.email, r.firm, r.amount, r.questions, r.legalVersion, r.source, r.memberId]),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="interest-${offer.slug}-${stamp}.csv"`,
    },
  });
};

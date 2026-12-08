/** Staff-only CSV of the visitor list: every address entered on the sign-in form and every member. Logged (CS-9). */
import type { APIRoute } from 'astro';
import { toCsv } from '../../lib/server/csv';

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  const viewer = locals.viewer!;
  if (viewer.role !== 'staff') return new Response('Not found', { status: 404 });
  let rows;
  try {
    rows = await locals.backend.listVisitors(viewer, { download: true });
  } catch (e) {
    console.error('[admin] visitor export failed', e instanceof Error ? e.message : e);
    return new Response('Export failed', { status: 503 });
  }
  const csv = toCsv(
    ['Email (as entered)', 'Status', 'Role', 'How they joined', 'First seen', 'Last link request', 'Link requests', 'Confirmed', 'Terms version', 'Terms accepted'],
    rows.map((r) => [r.email, r.status, r.role, r.source === 'self_sign_up' ? 'Signed up' : r.source === 'invited' ? 'Invited' : '', r.firstSeen, r.lastRequest, r.linkRequests, r.confirmedAt, r.termsVersion, r.termsAcceptedAt]),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="visitors-${stamp}.csv"` },
  });
};

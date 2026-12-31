/** How people arrived at an offer page: classifying a visit in the browser, and wording it for Staff reports. */

export type Referrer = 'home_card' | 'direct' | 'internal' | 'external' | 'email';

/** The referrer recorded with offer_view_start. Only home_card counts as arriving from the main page. */
export function classifyReferrer(referrer: string, origin: string, utmSource: string | null): Referrer {
  if (utmSource === 'email') return 'email';
  if (!referrer) return 'direct';
  const ref = new URL(referrer);
  if (ref.origin !== origin) return 'external';
  // No page but /offerings links to an offer, so "internal" is the sign-in or Terms step on the way from a direct link.
  return ref.pathname.replace(/\/$/, '') === '/offerings' ? 'home_card' : 'internal';
}

export interface Arrivals {
  source: string;
  views: number;
  fromMain: number;
  fromDirect: number;
  /** The person's first recorded visit: "main", "direct", or empty when no route was recorded. */
  firstFrom: string;
}

export const firstRoute = (r: Arrivals) =>
  r.source === 'share page' ? 'Share page' : r.firstFrom === 'main' ? 'Main page' : r.firstFrom === 'direct' ? 'Direct link' : 'Not recorded';

/** "Main page 3 · Direct link 1 (first)". The first route is marked only when there were two. */
export function arrivalText(r: Arrivals): string {
  if (r.source === 'share page') return 'Share page';
  const both = r.fromMain > 0 && r.fromDirect > 0;
  const part = (label: string, n: number, key: string) => (n > 0 ? [`${label} ${n}${both && r.firstFrom === key ? ' (first)' : ''}`] : []);
  const missing = Math.max(0, r.views - r.fromMain - r.fromDirect);
  return [...part('Main page', r.fromMain, 'main'), ...part('Direct link', r.fromDirect, 'direct'), ...(missing ? [`Not recorded ${missing}`] : [])].join(' · ');
}

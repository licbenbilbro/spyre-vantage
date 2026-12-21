/**
 * The unbranded share page: one offer on one page, no sign-in, no Spyre names.
 *
 * Links come from the host's SHARE_LINKS setting, "slug:token" pairs separated by commas, so the
 * unlisted token never sits in the repository. SHARE_HOSTS ("host=slug", comma-separated) serves an
 * offer's share page at the home page of its own domain, where nothing else on the site is reachable.
 * With neither set there are no share pages (fail closed).
 */
import type { Offer, Share } from './schema';
import { allOffers } from './offers';
import { unbrand } from './unbrand';
import { isActive } from './visibility';
import { env as setting } from './server/config';

export { unbrand };

const env = (name: string): string => setting(name) ?? '';
const TOKEN = /^[A-Za-z0-9_-]{16,80}$/;

function pairs(name: string, sep: string): [string, string][] {
  return env(name)
    .split(',')
    .map((p) => p.trim().split(sep).map((s) => s.trim()) as [string, string])
    .filter(([a, b]) => a && b);
}

/** The offer slug for a share token, or undefined. Tokens shorter than 16 characters are ignored. */
export function slugForToken(token: string | undefined): string | undefined {
  if (!token || !TOKEN.test(token)) return undefined;
  return pairs('SHARE_LINKS', ':').find(([, t]) => TOKEN.test(t) && t === token)?.[0];
}

/** The offer slug a share domain serves, or undefined for every other host. Takes the raw Host header: Astro's URL host may be normalised. */
export function slugForHost(host: string | null | undefined): string | undefined {
  const h = (host ?? '').toLowerCase().replace(/:\d+$/, '');
  return h ? pairs('SHARE_HOSTS', '=').find(([d]) => d.toLowerCase() === h)?.[1] : undefined;
}

/** Whether an offer has a live share link or share domain. */
export function isShared(slug: string): boolean {
  return pairs('SHARE_LINKS', ':').some(([s, t]) => s === slug && TOKEN.test(t)) || pairs('SHARE_HOSTS', '=').some(([, s]) => s === slug);
}

/** The share-ready offer for a slug: it must have a page and a share block. */
export async function sharedOffer(slug: string | undefined): Promise<(Offer & { share: Share }) | undefined> {
  if (!slug) return undefined;
  const offer = (await allOffers()).find((o) => o.slug === slug);
  if (!offer?.content || !offer.share || !offer.page) return undefined;
  // Like members, share page visitors see only Active offers.
  if (!isActive(offer)) return undefined;
  return unbrand(offer as Offer & { share: Share });
}

import { getCollection } from 'astro:content';
import type { Offer, Status } from './schema';
import type { Viewer } from './session';
import { daysBetween, todayIso } from './format';
import { canSee, hasPageFor } from './visibility';
export { canSee, dealLabel, groupOf, hasPageFor, isActive, isHiddenFromMembers, isReviewerOf, type Group } from './visibility';
import { groupOf } from './visibility';

/** HP-6: manual sortOrder first, then this status order. */
const STATUS_ORDER: Status[] = ['closing_soon', 'open', 'oversubscribed', 'coming_soon', 'pending_legal_review', 'closed', 'archived'];
const NEW_BADGE_DAYS = 21;

export async function allOffers(): Promise<Offer[]> {
  return (await getCollection('offers')).map((e) => e.data);
}

export function sortOffers(list: Offer[]): Offer[] {
  const rank = (o: Offer) => STATUS_ORDER.indexOf(o.facts.A4.value ?? 'open');
  return [...list].sort((a, b) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9) || rank(a) - rank(b) || (a.facts.A1.value ?? '').localeCompare(b.facts.A1.value ?? ''));
}

/** An offer with a full page that this viewer may see, or undefined (shown as 404). */
export async function findVisiblePage(slug: string | undefined, viewer: Viewer): Promise<Offer | undefined> {
  const offer = (await allOffers()).find((o) => o.slug === slug);
  return offer && canSee(offer, viewer) && hasPageFor(offer, viewer) ? offer : undefined;
}

export async function visibleOffers(viewer: Viewer): Promise<Offer[]> {
  return sortOffers((await allOffers()).filter((o) => canSee(o, viewer)));
}

/** "New" badge for 21 days after publishedAt; badge: new shows it regardless, badge: none never. */
export function showNewBadge(offer: Offer, today = todayIso()): boolean {
  if (offer.badge === 'new') return true;
  if (offer.badge === 'none' || !offer.publishedAt) return false;
  const age = daysBetween(offer.publishedAt, today);
  return age >= 0 && age <= NEW_BADGE_DAYS;
}

/** HP-4: counts for "1 active · 2 coming soon · 1 past · Updated {date}" (Dec 20, 2026: by group). */
export function countLine(list: Offer[]): { active: number; coming: number; past: number; updated: string | undefined } {
  const n = (g: string) => list.filter((o) => groupOf(o) === g).length;
  const updated = list
    .map((o) => o.facts.A8.value)
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);
  return { active: n('active'), coming: n('coming'), past: n('past'), updated };
}

export const offerHref = (o: Offer) => `/offerings/${o.slug}`;

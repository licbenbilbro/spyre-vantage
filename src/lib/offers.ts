import { getCollection } from 'astro:content';
import type { Offer, Status } from './schema';
import type { Viewer } from './session';
import { daysBetween, todayIso } from './format';

/** HP-6: manual sortOrder first, then this status order. */
const STATUS_ORDER: Status[] = ['closing_soon', 'open', 'pending_legal_review', 'oversubscribed', 'closed', 'archived'];
const NEW_BADGE_DAYS = 21;

export async function allOffers(): Promise<Offer[]> {
  return (await getCollection('offers')).map((e) => e.data);
}

/** Who may see an offer (CS-3, fact H3). Pending legal review is staff-only by default. */
export function canSee(offer: Offer, viewer: Viewer): boolean {
  const status = offer.facts.A4.value;
  if (status === 'closed' || status === 'archived') return false;
  if (viewer.role === 'staff') return true;
  if (offer.draft) return false;
  const vis = offer.facts.H3.value ?? 'staff';
  if (vis === 'staff') return false;
  if (status === 'pending_legal_review' && offer.facts.H3.source !== 'provided') return false;
  // "invited" lists arrive with sign-in in Phase 4; until then invited offers stay hidden from members.
  return vis === 'members';
}

/** Shown to staff on draft or staff-only offers. */
export function isHiddenFromMembers(offer: Offer): boolean {
  return offer.draft || (offer.facts.H3.value ?? 'staff') !== 'members' || offer.facts.A4.value === 'pending_legal_review';
}

export function sortOffers(list: Offer[]): Offer[] {
  const rank = (o: Offer) => STATUS_ORDER.indexOf(o.facts.A4.value ?? 'open');
  return [...list].sort((a, b) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9) || rank(a) - rank(b) || (a.facts.A1.value ?? '').localeCompare(b.facts.A1.value ?? ''));
}

/** Whether this viewer gets the full offer page (not just the card). Page drafts are staff only. */
export const hasPageFor = (offer: Offer, viewer: Pick<Viewer, 'role'>): boolean =>
  offer.page && !!offer.content && (!offer.pageDraft || viewer.role === 'staff');

/** An offer with a full page that this viewer may see, or undefined (shown as 404). */
export async function findVisiblePage(slug: string | undefined, viewer: Viewer): Promise<Offer | undefined> {
  const offer = (await allOffers()).find((o) => o.slug === slug);
  return offer && canSee(offer, viewer) && hasPageFor(offer, viewer) ? offer : undefined;
}

export async function visibleOffers(viewer: Viewer): Promise<Offer[]> {
  return sortOffers((await allOffers()).filter((o) => canSee(o, viewer)));
}

/** "New" badge for 21 days after publishedAt unless badge: none. */
export function showNewBadge(offer: Offer, today = todayIso()): boolean {
  if (offer.badge === 'none' || !offer.publishedAt) return false;
  const age = daysBetween(offer.publishedAt, today);
  return age >= 0 && age <= NEW_BADGE_DAYS;
}

/** HP-4: "3 open opportunities · 1 in review · Updated {date}" */
export function countLine(list: Offer[]): { open: number; review: number; updated: string | undefined } {
  const review = list.filter((o) => o.facts.A4.value === 'pending_legal_review').length;
  const updated = list
    .map((o) => o.facts.A8.value)
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);
  return { open: list.length - review, review, updated };
}

export const offerHref = (o: Offer) => `/offerings/${o.slug}`;

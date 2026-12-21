/**
 * Who may see an offer and its page: pure rules, no Astro imports, so unit tests can load them.
 * Re-exported from offers.ts.
 */
import type { Offer, Status } from './schema';
import type { Viewer } from './session';

/**
 * Home page groups (Dec 20, 2026). Members see every released offer's card in one of these groups,
 * but may open the full page only of an Active offer. Archived offers are hidden from everyone.
 */
export type Group = 'active' | 'coming' | 'past';
export const GROUP_OF: Record<Exclude<Status, 'archived'>, Group> = {
  open: 'active',
  closing_soon: 'active',
  oversubscribed: 'active',
  coming_soon: 'coming',
  pending_legal_review: 'coming',
  closed: 'past',
};
export const groupOf = (offer: Offer): Group | undefined => {
  const s = offer.facts.A4.value ?? 'open';
  return s === 'archived' ? undefined : GROUP_OF[s];
};
export const isActive = (offer: Offer): boolean => groupOf(offer) === 'active';

/** The card's deal line: "Secondary", or "Series D funding round". Undefined when not set. */
export const dealLabel = (offer: Offer): string | undefined =>
  !offer.round ? undefined : offer.round.type === 'secondary' ? 'Secondary' : `${offer.round.stage} funding round`;

/** Who may see an offer (CS-3, fact H3). Pending legal review is staff-only by default. */
export function canSee(offer: Offer, viewer: Viewer): boolean {
  const status = offer.facts.A4.value;
  if (status === 'archived') return false;
  if (viewer.role === 'staff') return true;
  // Reviewers (outside Spyre) preview the offers they are listed for, drafts included; nothing else changes.
  if (isReviewerOf(offer, viewer)) return true;
  if (offer.draft) return false;
  const vis = offer.facts.H3.value ?? 'staff';
  if (vis === 'staff') return false;
  if (status === 'pending_legal_review' && offer.facts.H3.source !== 'provided') return false;
  // "invited" lists arrive with sign-in in Phase 4; until then invited offers stay hidden from members.
  return vis === 'members';
}

/** True when this (non-staff) viewer is listed to preview the offer before release. */
export const isReviewerOf = (offer: Offer, viewer: { reviewOffers?: readonly string[] }): boolean =>
  (viewer.reviewOffers ?? []).includes(offer.slug);

/** Shown to staff on draft or staff-only offers. */
export function isHiddenFromMembers(offer: Offer): boolean {
  return offer.draft || (offer.facts.H3.value ?? 'staff') !== 'members' || offer.facts.A4.value === 'pending_legal_review';
}

/**
 * Whether this viewer gets the full offer page (not just the card). Members open only Active offers
 * (Dec 20, 2026), and never page drafts; staff and the offer's reviewers open any page, to check it.
 */
export const hasPageFor = (offer: Offer, viewer: Pick<Viewer, 'role'> & { reviewOffers?: readonly string[] }): boolean =>
  offer.page && !!offer.content && (viewer.role === 'staff' || isReviewerOf(offer, viewer) || (!offer.pageDraft && isActive(offer)));

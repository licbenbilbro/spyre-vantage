/** Who sees which offer: staff, members, and reviewers listed for one offer (Dec 17, 2026). */
import { describe, expect, it } from 'vitest';
import { loadOffers } from '../../src/lib/load';
import { canSee, dealLabel, groupOf, hasPageFor, isReviewerOf } from '../../src/lib/visibility';
import type { Offer, Status } from '../../src/lib/schema';
import type { Viewer } from '../../src/lib/session';

const offers = loadOffers().map((o) => o.offer);
const bySlug = (slug: string) => offers.find((o) => o.slug === slug)!;
const viewer = (role: Viewer['role'], reviewOffers: string[] = []): Viewer => ({
  role, memberId: 'm1', firstName: 'Alex', fullName: 'Alex Morgan', email: 'alex@example.com', termsVersion: 'v1', stub: false, reviewOffers,
});

describe('offer reviewers', () => {
  // A draft copy: Adventris itself was published on Dec 21, 2026.
  const adventris: Offer = { ...bySlug('adventris'), draft: true };
  const etched = bySlug('etched');

  it('a reviewer sees the draft offer they are listed for, with its full page', () => {
    const r = viewer('member', ['adventris']);
    expect(isReviewerOf(adventris, r)).toBe(true);
    expect(canSee(adventris, r)).toBe(true);
    expect(hasPageFor(adventris, r)).toBe(true);
  });

  it('a plain member does not see the draft', () => {
    expect(canSee(adventris, viewer('member'))).toBe(false);
  });

  it("a reviewer gets nothing extra on other offers (Etched's page draft stays staff only)", () => {
    const r = viewer('member', ['adventris']);
    expect(canSee(etched, r)).toBe(canSee(etched, viewer('member')));
    expect(hasPageFor(etched, r)).toBe(false);
    expect(hasPageFor(etched, viewer('staff'))).toBe(true);
  });

  it('archived offers stay hidden, even from their reviewers', () => {
    const archived = withStatus(adventris, 'archived');
    expect(canSee(archived, viewer('member', ['adventris']))).toBe(false);
    expect(canSee(archived, viewer('staff'))).toBe(false);
  });
});

/** A released, members-visible copy of an offer with a full page, at a given status. */
const withStatus = (o: Offer, status: Status, over: Partial<Offer> = {}): Offer => ({
  ...o, draft: false, pageDraft: false, page: true, ...over,
  facts: { ...o.facts, A4: { ...o.facts.A4, value: status }, H3: { value: 'members', source: 'provided' } },
});

describe('home page groups (Dec 20, 2026)', () => {
  const adventris = bySlug('adventris');

  it('sorts every status into Active, Coming soon or Past', () => {
    expect((['open', 'closing_soon', 'oversubscribed'] as Status[]).map((s) => groupOf(withStatus(adventris, s)))).toEqual(['active', 'active', 'active']);
    expect((['coming_soon', 'pending_legal_review'] as Status[]).map((s) => groupOf(withStatus(adventris, s)))).toEqual(['coming', 'coming']);
    expect(groupOf(withStatus(adventris, 'closed'))).toBe('past');
    expect(groupOf(withStatus(adventris, 'archived'))).toBeUndefined();
  });

  it('members see every group\'s card but open only Active pages; staff and reviewers open any', () => {
    for (const s of ['open', 'closing_soon', 'oversubscribed'] as Status[]) {
      expect(canSee(withStatus(adventris, s), viewer('member'))).toBe(true);
      expect(hasPageFor(withStatus(adventris, s), viewer('member'))).toBe(true);
    }
    for (const s of ['coming_soon', 'closed'] as Status[]) {
      const o = withStatus(adventris, s);
      expect(canSee(o, viewer('member'))).toBe(true);
      expect(hasPageFor(o, viewer('member'))).toBe(false);
      expect(hasPageFor(o, viewer('member', ['adventris']))).toBe(true);
      expect(hasPageFor(o, viewer('staff'))).toBe(true);
    }
  });

  it('active cards show the four standard figures and a company sentence, then an access sentence', () => {
    for (const o of offers.filter((x) => groupOf(x) === 'active')) {
      expect((o.facts.A6.value ?? []).map((x) => x.label), o.slug).toEqual(['Post-money', 'Allocation', 'Minimum', 'Wire by']);
      expect((o.facts.A5.value ?? '').split(/\n\s*\n/), o.slug).toHaveLength(2);
    }
  });

  it('labels the deal as a secondary or as a funding round with its stage', () => {
    expect(dealLabel(bySlug('etched'))).toBe('Series D funding round');
    expect(dealLabel(bySlug('adventris'))).toBe('Series A funding round');
    expect(dealLabel({ ...adventris, round: { type: 'secondary', source: 'provided' } })).toBe('Secondary');
    for (const o of offers) expect(dealLabel(o), o.slug).toBeTruthy();
  });
});

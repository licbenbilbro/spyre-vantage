/** Who sees which offer: staff, members, and reviewers listed for one offer (Dec 17, 2026). */
import { describe, expect, it } from 'vitest';
import { loadOffers } from '../../src/lib/load';
import { canSee, hasPageFor, isReviewerOf } from '../../src/lib/visibility';
import type { Viewer } from '../../src/lib/session';

const offers = loadOffers().map((o) => o.offer);
const bySlug = (slug: string) => offers.find((o) => o.slug === slug)!;
const viewer = (role: Viewer['role'], reviewOffers: string[] = []): Viewer => ({
  role, memberId: 'm1', firstName: 'Alex', fullName: 'Alex Morgan', email: 'alex@example.com', termsVersion: 'v1', stub: false, reviewOffers,
});

describe('offer reviewers', () => {
  const adventris = bySlug('adventris');
  const etched = bySlug('etched');

  it('a reviewer sees the draft offer they are listed for, with its full page', () => {
    expect(adventris.draft).toBe(true);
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

  it('closed or archived offers stay hidden, even from their reviewers', () => {
    const closed = { ...adventris, facts: { ...adventris.facts, A4: { ...adventris.facts.A4, value: 'closed' as const } } };
    expect(canSee(closed, viewer('member', ['adventris']))).toBe(false);
  });
});

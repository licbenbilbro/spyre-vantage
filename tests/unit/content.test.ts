import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { loadOfferFile, loadOffers, loadSite, ROOT } from '../../src/lib/load';
import { assess, publishingBlockers } from '../../src/lib/readiness';
import { FACTS } from '../../src/lib/facts';

describe('content', () => {
  const offers = loadOffers();

  it('every offer file and site.yaml validate against the schema', () => {
    expect(offers.length).toBeGreaterThanOrEqual(4);
    expect(() => loadSite()).not.toThrow();
  });

  it('a team Read more can be a text panel (Adventris, Dec 17) or, without text, cards', () => {
    const team = (slug: string) => offers.find((o) => o.offer.slug === slug)!.offer.content!.sections.find((s) => s.type === 'team');
    const adv = team('adventris');
    expect(adv?.type === 'team' && adv.more?.parts.length).toBeGreaterThan(0);
    const etched = team('etched');
    expect(etched?.type === 'team' && etched.more ? etched.more.paragraphs.length + etched.more.parts.length : 0).toBe(0);
  });

  it('the fact registry has all 55 facts', () => {
    expect(FACTS).toHaveLength(55);
  });

  it('no published offer has blockers (same rule as the build)', () => {
    for (const { offer } of offers.filter((o) => !o.offer.draft)) {
      expect(publishingBlockers(offer), offer.slug).toEqual([]);
    }
  });
});

describe('Adventris readiness matches the Offer Publishing Form', () => {
  const adv = loadOffers().find((o) => o.offer.slug === 'adventris')!.offer;
  const r = assess(adv);

  // Dec 14, 2026: B13 (commitment deadline) is now provided, from the approved page's key dates.
  // Dec 20, 2026: B6 (reference valuation) is now provided: the $22M seed post-money valuation.
  // Dec 20, 2026: C6 (business model) is now provided, from Spyre.
  it('counts 45 provided / 0 researched / 4 drafted / 3 missing / 3 N/A', () => {
    expect(r.counts).toEqual({ provided: 45, researched: 0, drafted: 4, missing: 3, na: 3 });
  });

  it('lists the Required facts still missing', () => {
    expect(r.requiredMissing.map((x) => x.def.id)).toEqual([]);
  });

  // Dec 20, 2026: every Required fact is in, so nothing blocks publishing; it stays a draft until
  // counsel has reviewed the efficacy wording and Spyre releases it.
  it('has no blockers but stays a draft until released', () => {
    expect(adv.draft).toBe(true);
    expect(r.blockers).toEqual([]);
  });
});

describe('a published offer with missing facts', () => {
  const bad = loadOfferFile(join(ROOT, 'tests/fixtures/broken/published-missing.yaml'));
  const r = assess(bad);
  it('is blocked, naming the missing fact and the placeholder', () => {
    expect(r.blockers.join('\n')).toMatch(/A2|A4|A8/);
    expect(r.blockers.join('\n')).toMatch(/A3/);
  });
});

import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { loadOfferFile, ROOT } from '../../src/lib/load';
import { unbrand } from '../../src/lib/unbrand';
import type { Offer, Share } from '../../src/lib/schema';

describe('Etched share page content', () => {
  const offer = loadOfferFile(join(ROOT, 'content/offers/etched.yaml')) as Offer & { share: Share };
  const shared = unbrand(offer);

  it('has a share block', () => expect(offer.share?.title).toBe('Etched · Next round'));

  it('leaves no Spyre name in the page content', () => {
    expect(JSON.stringify(shared.content)).not.toMatch(/spyre/i);
    expect(JSON.stringify(shared.facts.G5.value)).not.toMatch(/spyre/i);
  });

  it('drops the Spyre vehicle row and rewrites the deal paragraph', () => {
    const terms = shared.content!.sections.find((s) => s.type === 'terms') as { rows: { term: string }[] };
    expect(terms.rows.map((r) => r.term)).not.toContain('Spyre vehicle');
    expect(terms.rows.map((r) => r.term)).toContain('Security');
    const deal = shared.content!.sections.find((s) => s.type === 'deal') as { paragraphs: string[] };
    expect(deal.paragraphs[0]).toMatch(/^This opportunity comes through the general partner/);
  });

  it('does not change the member page', () => {
    expect(JSON.stringify(offer.content)).toMatch(/Spyre has partnered/);
  });
});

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

  it('keeps the Security row and rewrites the research source', () => {
    const terms = shared.content!.sections.find((s) => s.type === 'terms') as { rows: { term: string }[] };
    expect(terms.rows.map((r) => r.term)).toContain('Security');
    expect(JSON.stringify(shared.content)).toMatch(/Source: competitive landscape research, Dec 2026\./);
  });

  it('does not change the member page', () => {
    expect(JSON.stringify(offer.content)).toMatch(/Source: Spyre research, Dec 2026\./);
  });
});

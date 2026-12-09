/** The share page's content rewrite, kept free of Astro imports so unit tests can run it. */
import type { Offer, Share } from './schema';

/** Applies the share block: every string replaced, items carrying an omit string dropped, legal slots swapped. */
export function unbrand<T extends Offer & { share: Share }>(offer: T): T {
  const { replace, omit } = offer.share;
  const fix = (s: string) => replace.reduce((acc, r) => acc.split(r.find).join(r.with), s);
  const carries = (v: unknown): boolean =>
    typeof v === 'string' ? omit.includes(v) : Array.isArray(v) ? false : !!v && typeof v === 'object' && Object.values(v).some((x) => typeof x === 'string' && omit.includes(x));
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return fix(v);
    if (Array.isArray(v)) return v.filter((x) => !carries(x)).map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  const out = walk({ facts: offer.facts, content: offer.content }) as Pick<Offer, 'facts' | 'content'>;
  const content = out.content!;
  return {
    ...offer,
    facts: out.facts,
    content: {
      ...content,
      disclaimer: { ...content.disclaimer, provider: '', shortName: '', compensation: offer.share.compensation },
      footerNote: offer.share.footerNote,
    },
  };
}

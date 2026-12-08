import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { Offer } from './lib/schema';
import { publishingBlockers } from './lib/readiness';

/**
 * Offers: one YAML file per offer in content/offers. Files starting with "_" are ignored.
 * The build fails when a non-draft offer has publishing blockers (missing Required facts,
 * placeholders, unsourced research): PRD goal 4, CS-5, CS-13.
 */
const offers = defineCollection({
  loader: glob({ pattern: ['*.yaml', '!_*.yaml'], base: './content/offers' }),
  schema: Offer.superRefine((offer, ctx) => {
    if (offer.draft) return;
    for (const b of publishingBlockers(offer)) {
      ctx.addIssue({ code: 'custom', message: `Not ready to publish: ${b}. Fix it or set draft: true (npm run report ${offer.slug}).` });
    }
  }),
});

export const collections = { offers };

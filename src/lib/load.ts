// Node-side loaders for scripts and tests (the site itself uses Astro content collections).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { Offer } from './schema';
import { Site } from './site-schema';

// fileURLToPath, not URL.pathname: pathname keeps %20 for spaces and breaks Windows drive paths.
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));

export function loadOfferFile(path: string) {
  const raw = parse(readFileSync(path, 'utf8'));
  return Offer.parse(raw);
}

export function loadOffers(dir = join(ROOT, 'content/offers')) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml') && !f.startsWith('_'))
    .map((f) => ({ file: f, offer: loadOfferFile(join(dir, f)) }));
}

export function loadSite() {
  return Site.parse(parse(readFileSync(join(ROOT, 'content/site.yaml'), 'utf8')));
}

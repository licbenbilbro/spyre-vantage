import { parse } from 'yaml';
import { Site } from './site-schema';
// Bundled into the build (?raw), so the server never reads files at request time: on Vercel
// the content folder is not there. Scripts and tests use loadSite() in load.ts instead.
import raw from '../../content/site.yaml?raw';

let cached: Site | undefined;
/** content/site.yaml, as it was when the site was built. */
export function getSite(): Site {
  cached ??= Site.parse(parse(raw));
  return cached;
}

/** Fill {slots} in a template. Unknown slots are left as-is so they show up in review. */
export function fill(template: string, vars: Record<string, string | undefined>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

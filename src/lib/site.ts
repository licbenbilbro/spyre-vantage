import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { Site } from './site-schema';

let cached: Site | undefined;
/** content/site.yaml, read at build time. */
export function getSite(): Site {
  cached ??= Site.parse(parse(readFileSync(new URL('../../content/site.yaml', import.meta.url), 'utf8')));
  return cached;
}

/** Fill {slots} in a template. Unknown slots are left as-is so they show up in review. */
export function fill(template: string, vars: Record<string, string | undefined>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

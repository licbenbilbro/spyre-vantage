/**
 * Publish-readiness report: npm run report [slug] [--all] [--strict]
 * Prints counts by source tag, Required facts still missing, other blockers, and the
 * All-facts table in the same shape as the Reports tab of the Offer Publishing Form.
 * --strict exits non-zero if any non-draft offer has blockers (used in CI).
 */
import { assess, publishingBlockers, toMarkdown } from '../src/lib/readiness';
import { loadOffers } from '../src/lib/load';

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const slug = args.find((a) => !a.startsWith('--'));
const offers = loadOffers();
const chosen = slug ? offers.filter((o) => o.offer.slug === slug) : offers;
if (slug && !chosen.length) {
  console.error(`No offer with slug "${slug}". Known: ${offers.map((o) => o.offer.slug).join(', ')}`);
  process.exit(2);
}

let failures = 0;
if (!slug && !args.includes('--all')) {
  console.log('| Offer | Draft | Page | Provided | Researched | Drafted | Missing | N/A | Blockers |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
}
for (const { offer } of chosen) {
  const r = assess(offer);
  if (!offer.draft && publishingBlockers(offer).length) failures++;
  if (slug || args.includes('--all')) console.log(toMarkdown(r));
  else {
    const c = r.counts;
    console.log(`| ${r.name} | ${offer.draft ? 'yes' : 'no'} | ${offer.page ? (offer.pageDraft ? 'page draft' : 'yes') : 'card only'} | ${c.provided} | ${c.researched} | ${c.drafted} | ${c.missing} | ${c.na} | ${r.blockers.length} |`);
  }
}
if (!slug && !args.includes('--all')) console.log('\nRun `npm run report <slug>` for one offer\'s full report.');
if (strict && failures) {
  console.error(`\n${failures} published offer(s) have blockers.`);
  process.exit(1);
}

/**
 * Screenshot the built page next to its prototype in reference/ and write
 * compare-output/{slug}-{width}.png (prototype | build | diff) plus a mismatch %.
 * Usage: npm run build && npm run compare -- [slug] (needs `npm run preview` on :4321)
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { ROOT } from '../src/lib/load';

const slug = process.argv[2] ?? 'adventris';
const base = process.env.BASE_URL ?? 'http://localhost:4321';
const out = join(ROOT, 'compare-output');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
for (const width of [1280, 390]) {
  const shot = async (url: string, hideStaffBars: boolean) => {
    const p = await browser.newPage({ viewport: { width, height: 900 } });
    await p.goto(url, { waitUntil: 'networkidle' });
    if (hideStaffBars) await p.addStyleTag({ content: '.stub, .draft { display: none !important; }' });
    const buf = await p.screenshot({ fullPage: true });
    await p.close();
    return PNG.sync.read(buf);
  };
  const ref = await shot(pathToFileURL(join(ROOT, 'reference', `${slug}.html`)).href, false);
  const now = await shot(`${base}/offerings/${slug}/`, true);
  const h = Math.min(ref.height, now.height);
  const crop = (img: PNG) => {
    const c = new PNG({ width, height: h });
    PNG.bitblt(img, c, 0, 0, width, h, 0, 0);
    return c;
  };
  const a = crop(ref), b = crop(now), diff = new PNG({ width, height: h });
  const n = pixelmatch(a.data, b.data, diff.data, width, h, { threshold: 0.15 });
  const sheet = new PNG({ width: width * 3, height: h });
  PNG.bitblt(a, sheet, 0, 0, width, h, 0, 0);
  PNG.bitblt(b, sheet, 0, 0, width, h, width, 0);
  PNG.bitblt(diff, sheet, 0, 0, width, h, width * 2, 0);
  const file = join(out, `${slug}-${width}.png`);
  writeFileSync(file, PNG.sync.write(sheet));
  console.log(`${width}px: ${((100 * n) / (width * h)).toFixed(1)}% pixels differ (heights ${ref.height} vs ${now.height}) → ${file}`);
}
await browser.close();

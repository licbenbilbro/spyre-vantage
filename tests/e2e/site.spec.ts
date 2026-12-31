import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** Serious or critical axe violations. (The cast bridges axe's bundled Playwright types.) */
async function seriousViolations(page: Page) {
  const r = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

const OFFER = '/offerings/adventris/';

test.describe('home', () => {
  test('lists the offers with a link to Adventris', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/offerings\/?$/);
    await expect(page.locator('article.card')).toHaveCount(5);
    // Kalshi: a card in Past, with no offer page behind it.
    await expect(page.locator('#panel-past article[data-offer="kalshi"]')).toContainText('This offering has closed');
    await expect(page.locator('article[data-offer="kalshi"] a')).toHaveCount(0);
    await expect(page.locator('article[data-offer="etched"]')).toContainText('Page draft — members see this card only');
    await page.locator('article[data-offer="adventris"] a', { hasText: 'View offer' }).click();
    await expect(page.locator('h1')).toContainText('A vaccine designed');
  });

  test('shows offers in Active, Coming soon and Past tabs, each card naming the deal', async ({ page }) => {
    await page.goto('/offerings/');
    const tabs = page.getByRole('tablist', { name: 'Offerings by status' });
    await expect(tabs.getByRole('tab')).toHaveText(['Active 2', 'Coming soon 2', 'Past 1']);
    const active = page.getByRole('tabpanel', { name: /Active/ });
    await expect(active.locator('article[data-offer="etched"] .deal')).toHaveText('Deal: Series D funding round');
    await expect(active.locator('article[data-offer="adventris"] .deal')).toHaveText('Deal: Series A funding round');
    await expect(page.locator('article[data-offer="project-lights"]')).toBeHidden();
    await expect(page.locator('#offerings .meta').first()).toContainText(/Updated/);
    expect(await seriousViolations(page)).toEqual([]);

    await tabs.getByRole('tab', { name: /Coming soon/ }).click();
    await expect(page).toHaveURL(/#coming-soon$/);
    await expect(page.locator('article[data-offer="project-lights"]')).toBeVisible();
    await expect(page.locator('article[data-offer="vertical-semiconductor"]')).toBeVisible();
    await expect(page.locator('article[data-offer="etched"]')).toBeHidden();

    // Arrow keys move between tabs.
    await page.keyboard.press('ArrowRight');
    await expect(tabs.getByRole('tab', { name: /Past/ })).toBeFocused();
    await expect(page.locator('article[data-offer="kalshi"]')).toBeVisible();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test('a link can open a tab', async ({ page }) => {
    await page.goto('/offerings/#past');
    await expect(page.getByRole('tab', { name: /Past/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('article[data-offer="kalshi"]')).toBeVisible();
    await page.evaluate(() => { location.hash = 'coming-soon'; });
    await expect(page.getByRole('tab', { name: /Coming soon/ })).toHaveAttribute('aria-selected', 'true');
  });

  test('notify me: a Coming soon card remembers the request, and staff see it', async ({ page }) => {
    await page.goto('/offerings/#coming-soon');
    const card = page.locator('article[data-offer="project-lights"]');
    await expect(card.getByRole('button', { name: 'Notify me when Project Lights opens' })).toBeVisible();
    await expect(card.getByRole('link')).toHaveCount(0);
    await card.getByRole('button', { name: /Notify me/ }).click();
    await expect(card).toContainText("We'll let you know when it opens.");
    await expect(card.getByRole('button', { name: /Turn off/ })).toBeFocused();
    expect(await seriousViolations(page)).toEqual([]);

    await page.reload();
    await expect(card).toContainText("We'll let you know when it opens.");
    await expect(card.getByRole('button', { name: /Notify me/ })).toBeHidden();

    await page.goto('/admin/offers/project-lights');
    await expect(page.locator('section[aria-labelledby="h-notify"] table')).toContainText('alex.morgan@example.com');

    await page.goto('/offerings/#coming-soon');
    await card.getByRole('button', { name: /Turn off/ }).click();
    await expect(card.getByRole('button', { name: /Notify me/ })).toBeVisible();
  });

  test('notify me is only for Coming soon offers', async ({ page }) => {
    await page.goto('/offerings/');
    const res = await page.request.post('/api/notify', { data: { offer: 'etched', on: true } });
    expect(res.status()).toBe(400);
    const res2 = await page.request.post('/api/notify', { data: { offer: 'project-lights', on: 'yes' } });
    expect(res2.status()).toBe(400);
  });

  test('staff get a link to the staff reports in the footer, on the home and offer pages', async ({ page }) => {
    for (const path of ['/offerings/', OFFER]) {
      await page.goto(path);
      await expect(page.locator('footer').getByRole('link', { name: 'Staff reports' })).toHaveAttribute('href', '/admin');
    }
    await page.locator('footer').getByRole('link', { name: 'Staff reports' }).click();
    await expect(page.locator('h1')).toHaveText('Staff reports');
  });

  test('staff reports: totals for every offer in one table, matching the activity page', async ({ page, browser }) => {
    // A member looks at Adventris, so its totals are at least one.
    const member = await browser.newContext();
    await member.addCookies([{ name: 'vc_dev_role', value: 'member', url: 'http://localhost:' + new URL(test.info().project.use.baseURL!).port }]);
    expect((await member.request.get(test.info().project.use.baseURL + OFFER)).status()).toBe(200);
    await member.close();

    await page.goto('/admin');
    const table = page.getByRole('region', { name: 'Activity by offer' });
    await expect(table.getByRole('columnheader')).toHaveText(['Offer', 'People who looked', 'Page views', 'Share page emails', 'Interest', 'Notify me', 'Download CSV']);
    const adv = table.locator('tr[data-offer="adventris"]');
    expect(Number(await adv.locator('td').nth(0).textContent())).toBeGreaterThanOrEqual(1);
    expect(Number(await adv.locator('td').nth(1).textContent())).toBeGreaterThanOrEqual(1);
    // Active, and nobody asked before it opened: no Notify me count or download.
    await expect(adv.locator('td').nth(4)).toHaveText('—');
    await expect(adv.getByRole('link', { name: /notify me/ })).toHaveCount(0);
    const lights = table.locator('tr[data-offer="project-lights"]');
    await expect(lights.locator('td').nth(4)).toHaveText(/^\d+$/);
    await expect(lights.getByRole('link', { name: 'Project Lights: notify me (CSV)' })).toHaveAttribute('href', '/admin/notify/project-lights.csv');
    expect(await seriousViolations(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test('staff reports: how people arrived at an offer', async ({ page }) => {
    // The stand-in viewer is staff: one visit from the main page, one by direct link.
    const seen = () => page.waitForResponse((r) => r.url().endsWith('/api/events') && r.status() === 204);
    await page.goto('/offerings');
    let sent = seen();
    await page.locator('a[href="/offerings/adventris"]').first().click();
    await expect(page).toHaveURL(/\/offerings\/adventris$/);
    await sent;
    sent = seen();
    await page.goto(OFFER);
    await sent;
    await page.goto('/admin/offers/adventris');
    const table = page.getByRole('region', { name: 'Page views' });
    await expect(table.getByRole('columnheader')).toHaveText(['Email', 'Where', 'Role', 'Views', 'How they arrived', 'First view', 'Last view']);
    await expect(table.getByRole('row', { name: /alex\.morgan@example\.com/ })).toContainText(/Main page \d+.* · Direct link \d+/);
    expect(await seriousViolations(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test('is not indexable', async ({ page }) => {
    await page.goto('/offerings/');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });
});

test.describe('offer page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(OFFER);
  });

  test('calculator presets update the result after fees and carry', async ({ page }) => {
    const box = page.locator('#returns .opt');
    await expect(box).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Capstan sale · $2.1B' })).toHaveAttribute('aria-pressed', 'true');
    await expect(box.locator('.v')).toHaveText('$2,031,000');
    await expect(box.locator('.m')).toHaveText('8.12×');
    await expect(box.locator('.irr')).toHaveText('69%');
    await expect(page.locator('#fc-math')).toHaveText('$2.1B ÷ $141M post-money = 14.9× · after 30% dilution = 10.43× gross · management fees: 5% of commitment · carry: $445K');
    await page.getByRole('button', { name: 'Mirati sale · $5.8B' }).click();
    await expect(page.getByRole('button', { name: 'Mirati sale · $5.8B' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Capstan sale · $2.1B' })).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#fc-exit-o')).toHaveText('$5.8B');
    await expect(page.getByRole('button', { name: /IPO/ })).toHaveCount(0);
  });

  test('hero: key dates, investor logos and the video still linking to YouTube', async ({ page }) => {
    await expect(page.locator('.dates li')).toHaveText(['Jan 12 Soft commitment', 'Jan 22 Firm commitment', 'Jan 29 Wire']);
    await expect(page.locator('.inv ul').first().locator('img')).toHaveCount(5);
    const poster = page.locator('.hero a.poster');
    await expect(poster).toHaveAttribute('href', 'https://www.youtube.com/watch?v=o_2cR5ofTzs&t=99s');
    await expect(poster.locator('img')).toHaveAttribute('src', '/media/adventris-video.jpg');
    // Link only: no player is embedded on this page.
    await expect(page.locator('.hero figure[data-video]')).toHaveCount(0);
  });

  test('team: founders up front, the wider team in a Read more text panel', async ({ page }) => {
    await expect(page.locator('#team ul.team').first().locator('li')).toHaveCount(3);
    // Since Dec 17 the panel is text (bullets), not cards for the rest of C8.
    await expect(page.locator('#team details ul.team')).toHaveCount(0);
    const panel = page.locator('#team details.more');
    await panel.locator('summary', { hasText: 'Read more: the wider team and advisors' }).click();
    // Each line has its people's photos beside it (Catherine Wu and Rekha Hemrajani share one; so do Neeha Zaidi and Amanda Huff).
    await expect(panel.locator('ul.ppl > li')).toHaveCount(5);
    await expect(panel.locator('ul.ppl .faces img')).toHaveCount(7);
    await expect(panel).toContainText('Timothy Herpin, PhD');
    await expect(panel).toContainText('The Hopkins link.');
  });

  test('team photos: the founders and the wider team, every picture loads', async ({ page }) => {
    await expect(page.locator('#team ul.team').first().locator('img.pic')).toHaveCount(3);
    await page.locator('#team details.more summary').click();
    const imgs = page.locator('#team img');
    await expect(imgs).toHaveCount(10);
    for (const img of await imgs.all()) {
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
  });

  test('read more panels: one in each section that has one, all closed at first', async ({ page }) => {
    const panels = page.locator('main section[data-section] details.more:not([data-panel^="risk-"])');
    const bySection = await panels.evaluateAll((ds) => ds.map((d) => (d as HTMLElement).dataset.section));
    expect(bySection).toEqual(['company', 'team', 'evidence', 'valuation', 'market', 'returns', 'terms']);
    for (const d of await panels.all()) await expect(d).not.toHaveAttribute('open', '');
    await expect(page.locator('#risks details.more summary')).toHaveText([
      'ADV8121 is still preclinical', 'More capital may be needed', 'Manufacturing and management gaps',
      'Competition', 'Patents and exit', 'The round may not close as described',
    ]);
  });

  test('express interest: submit, thanks, all buttons marked, persists', async ({ page }) => {
    await page.locator('[data-open-interest]:visible').first().click();
    const dlg = page.locator('dialog#interest');
    await expect(dlg).toBeVisible();
    await dlg.getByRole('radio', { name: '$501K – $5M' }).check();
    await dlg.getByLabel(/Questions/).fill('When is the wire date?');
    await dlg.getByRole('button', { name: 'Submit interest' }).click();
    await expect(dlg.locator('[data-view="thanks"]')).toBeVisible();
    await dlg.getByRole('button', { name: 'Close' }).click();
    for (const b of await page.locator('[data-open-interest]').all()) await expect(b).toHaveText('Interest shared ✓');
    await page.reload();
    await expect(page.locator('[data-open-interest]').first()).toHaveText('Interest shared ✓');
    // Events reach /api/events in batches, so poll what the stand-in back end received.
    await expect
      .poll(async () => ((await (await page.request.get('/api/events')).json()) as { events: { name: string }[] }).events.map((e) => e.name), { timeout: 15_000 })
      .toEqual(expect.arrayContaining(['offer_view_start', 'cta_click', 'interest_submitted']));
  });

  test('validation: amount is required', async ({ page }) => {
    await page.locator('[data-open-interest]:visible').first().click();
    const dlg = page.locator('dialog#interest');
    await dlg.getByRole('button', { name: 'Submit interest' }).click();
    await expect(dlg.locator('[data-view="thanks"]')).toBeHidden();
  });

  test('failed submission shows the copyable fallback', async ({ page }) => {
    await page.goto(`${OFFER}?interestFail=1`);
    await page.locator('[data-open-interest]:visible').first().click();
    const dlg = page.locator('dialog#interest');
    await dlg.getByRole('radio', { name: '$5M – $10M' }).check();
    await dlg.getByRole('button', { name: 'Submit interest' }).click();
    await expect(dlg.locator('[data-view="fallback"]')).toBeVisible({ timeout: 10_000 });
    await expect(dlg.locator('#if-fallback')).toHaveValue(/\$5M – \$10M/);
  });

  test('no serious accessibility violations', async ({ page }) => {
    expect(await seriousViolations(page)).toEqual([]);
  });
});

test('home page has no serious accessibility violations', async ({ page }) => {
  await page.goto('/offerings/');
  expect(await seriousViolations(page)).toEqual([]);
});

test('home page card figures never run into each other', async ({ page }) => {
  await page.goto('/offerings/');
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    for (const card of document.querySelectorAll('article.card')) {
      const boxes = [...card.querySelectorAll('.figs > div')].map((div) => {
        const dd = div.querySelector('dd')!;
        const cell = div.getBoundingClientRect();
        const r = document.createRange();
        r.selectNodeContents(dd);
        const text = r.getBoundingClientRect();
        if (dd.scrollWidth > dd.clientWidth + 1 || text.right > cell.right + 1) out.push(`${card.getAttribute('data-offer')}: "${dd.textContent}" overflows its column`);
        return text;
      });
      for (let i = 1; i < boxes.length; i++) {
        const a = boxes[i - 1]!, b = boxes[i]!;
        if (a.right > b.left + 1 && a.top < b.bottom && b.top < a.bottom) out.push(`${card.getAttribute('data-offer')}: figures ${i} and ${i + 1} overlap`);
      }
    }
    return out;
  });
  expect(problems).toEqual([]);
});

test.describe('layout', () => {
  test('desktop: chapter bar sticks, mobile bar hidden', async ({ page, isMobile }) => {
    test.skip(isMobile);
    await page.goto(OFFER);
    await page.mouse.wheel(0, 3000);
    await expect.poll(() => page.locator('nav[aria-label="Sections"]').evaluate((n) => n.getBoundingClientRect().top)).toBe(0);
    await expect(page.locator('.mbar')).toBeHidden();
  });

  test('mobile: fixed interest bar is shown', async ({ page, isMobile }) => {
    test.skip(!isMobile);
    await page.goto(OFFER);
    await expect(page.locator('.mbar')).toBeVisible();
    await expect(page.locator('.mbar')).toContainText('$90M Series A · Wire by Jan 29');
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('read-more panels still open', async ({ page }) => {
    await page.goto(OFFER);
    const d = page.locator('details[data-panel]').first();
    await d.locator('summary').click();
    await expect(d).toHaveAttribute('open', '');
  });
});

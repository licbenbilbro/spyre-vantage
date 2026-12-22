/**
 * Phase 4: the sign-in gate, roles, the interest API, the admin export and security headers.
 * Runs against the local stand-in back end; cookies stand in for a signed-in member.
 */
import { expect, test } from '@playwright/test';
import type { BrowserContext, ConsoleMessage } from '@playwright/test';

const BASE = 'http://localhost:4329';
const OFFER = '/offerings/adventris/';
const setCookies = (ctx: BrowserContext, cookies: Record<string, string>) =>
  ctx.addCookies(Object.entries(cookies).map(([name, value]) => ({ name, value, url: BASE })));

test.describe('sign-in gate', () => {
  test('signed-out visitors are sent to sign-in and the API refuses them', async ({ page, context }) => {
    await setCookies(context, { vc_dev_signed_out: '1' });
    await page.goto(OFFER);
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fofferings%2Fadventris/);
    await expect(page.locator('h1')).toHaveText('Sign in to Vantage Club');
    expect((await page.request.get('/api/interest?offer=adventris')).status()).toBe(401);
    expect((await page.request.get('/admin/interest/adventris.csv', { maxRedirects: 0 })).status()).toBe(303);
  });

  test('sign out, then sign back in as a member and land where you were going', async ({ page }) => {
    await page.goto('/offerings/');
    await page.getByRole('button', { name: 'Sign out' }).click({ force: true });
    await expect(page).toHaveURL(/\/sign-in\?signedOut=1/);
    await page.goto(OFFER);
    await expect(page).toHaveURL(/\/sign-in\?next=/);
    await page.getByRole('button', { name: 'Continue as a member' }).click();
    // Adventris is published (Dec 21, 2026), so the member lands on its page.
    await expect(page.locator('main[data-offer-page="adventris"]')).toBeVisible();
    await page.goto('/offerings/');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  });
});

test.describe('member view', () => {
  test.beforeEach(async ({ context }) => setCookies(context, { vc_dev_role: 'member' }));

  test('shows only offers published to members', async ({ page }) => {
    await page.goto('/offerings/');
    await expect(page.locator('article.card')).toHaveCount(3);
    await expect(page.locator('article[data-offer="etched"]')).toBeVisible();
    await expect(page.locator('article[data-offer="adventris"]')).toBeVisible();
    await expect(page.locator('article[data-offer="adventris"] .staffnote')).toHaveCount(0);
    // Kalshi: a past card, with no link for members either.
    await expect(page.locator('article[data-offer="kalshi"]')).toContainText('This offering has closed');
    await expect(page.locator('article[data-offer="kalshi"] a')).toHaveCount(0);
  });

  test('page drafts show the card only, and the page is not found', async ({ page }) => {
    await page.goto('/offerings/');
    const card = page.locator('article[data-offer="etched"]');
    await expect(card).toContainText('Offer page coming soon');
    await expect(card.getByRole('link')).toHaveCount(0);
    expect((await page.goto('/offerings/etched/'))?.status()).toBe(404);
  });

  test('draft offer pages are not found', async ({ page }) => {
    // Etched's page is still a page draft (staff only).
    const res = await page.goto('/offerings/etched/');
    expect(res?.status()).toBe(404);
    expect((await page.request.get('/api/interest?offer=etched')).status()).toBe(404);
  });

  test('no staff reports link in the footer', async ({ page }) => {
    for (const path of ['/offerings/', OFFER]) {
      await page.goto(path);
      await expect(page.locator('footer')).toBeVisible();
      await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);
    }
  });

  test('cannot export interest or open staff tools', async ({ page }) => {
    expect((await page.request.get('/admin/interest/adventris.csv')).status()).toBe(404);
    expect((await page.request.get('/admin')).status()).toBe(404);
  });
});

test.describe('Etched page draft (staff)', () => {
  test('staff see the full page with the banner, and the fee calculator compares both options', async ({ page }) => {
    const res = await page.goto('/offerings/etched/');
    expect(res?.status()).toBe(200);
    await expect(page.getByText('Page draft')).toHaveCount(0);
    await expect(page.getByText('Preview build')).toHaveCount(0);
    await expect(page.locator('h1')).toContainText('Etched is rearchitecting the entire compute infrastructure');
    const opts = page.locator('[data-feecalc] .opt');
    // All fees are taken up front, so Option 1 is 7% of the commitment whatever the years until exit.
    await expect(opts.nth(0).locator('.m')).toHaveText('1.49×');
    await expect(opts.nth(1).locator('.m')).toHaveText('1.50×');
    await expect(opts.nth(0).locator('.irr')).toHaveText('10%');
    await page.locator('#fc-yrs').fill('10');
    await expect(opts.nth(0).locator('.m')).toHaveText('1.49×');
    await expect(opts.nth(0).locator('.irr')).toHaveText('4%');
    await page.locator('[data-feecalc] .pre button', { hasText: '$150B' }).click();
    await expect(opts.nth(0).locator('.m')).toHaveText('2.79×');
    await expect(opts.nth(1).locator('.m')).toHaveText('2.72×');
    await expect(opts.nth(0)).toHaveClass(/win/);
    // Doubles is the preset, there is no down scenario, and each box restates its terms.
    await expect(page.locator('[data-feecalc] .pre button')).toHaveText(['Baseline · $40B', 'Doubles · $80B', '$150B']);
    await expect(opts.nth(0).locator('.terms')).toContainText('No carry');
    // The investment amount is entered in dollars and the dollar result leads.
    const inv = page.locator('#fc-inv');
    await expect(inv).toHaveValue('$1,000,000');
    await inv.fill('$12,500,000');
    await inv.blur();
    await expect(inv).toHaveValue('$12,500,000');
    await expect(opts.nth(0).locator('.v')).toHaveText(/^\$\d{2},\d{3},000$/);
  });

  test('the hero shows the Sequoia quote with her photo, and the wire deadline sits under the offer at a glance', async ({ page }) => {
    await page.goto('/offerings/etched/');
    await expect(page.locator('.hero .quote blockquote')).toContainText('Etched is that company');
    await expect(page.locator('.hero .quote figcaption')).toHaveText(/Sonya Huang, Partner, Sequoia Capital · Sequoia is an Etched investor/);
    await expect(page.locator('.hero .alert')).toHaveCount(0);
    // The portrait is served without sign-in checks getting in the way, and the intro is in two columns.
    const img = page.locator('.hero .quote figcaption img');
    await expect(img).toHaveAttribute('src', '/people/sonya-huang.jpg');
    expect(await img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    await expect(page.locator('.hero .intro.cols .lede')).toHaveCount(7);
    // The section nav is the first thing on the page and carries the only interest button above the fold.
    await expect(page.locator('main > nav.chapters.top')).toHaveCount(1);
    expect(await page.locator('main').evaluate((m) => m.firstElementChild?.matches('nav.chapters'))).toBe(true);
    await expect(page.locator('.hero .hcta')).toHaveCount(0);
    // The key dates sit under the hero figures, which no longer include the wire deadline.
    await expect(page.locator('.hero .terms > div')).toHaveCount(3);
    await expect(page.locator('.hero .dates li')).toHaveText(['Dec 15 Soft interest', 'Dec 21 Q&A and hard commitment', 'Dec 24 Wire']);
    await expect(page.locator('section#terms .notice')).toHaveCount(0);
    // Competition compares general-purpose chips with ASICs, with Etched highlighted.
    await expect(page.locator('section#competition .grp h3')).toHaveText(['Legacy players', 'Emerging players']);
    await expect(page.locator('section#company .stk li')).toHaveCount(8);
    await expect(page.locator('section#company .facts')).toHaveCount(0);
    await expect(page.locator('section#company .stk [role="group"]')).toHaveCount(3);
    // Team: the three founders up front, the rest under Read more with its own lead-in.
    const team = page.locator('section#team');
    await expect(team.locator('ul.team:not(.rest) > li')).toHaveCount(3);
    await expect(team.locator('ul.team.rest > li')).toHaveCount(6);
    await expect(team.locator('ul.team.rest')).toBeHidden();
    await team.locator('summary', { hasText: 'the leadership team' }).click();
    await expect(team.locator('.lead')).toContainText('Its 500+ employees include veterans of Nvidia');
    await expect(team.locator('ul.team.rest')).toBeVisible();
    await expect(page.locator('section#company .stk li.base b')).toHaveText('Sohu chip');
    await expect(page.locator('.hero .terms dt')).toHaveText(['Pre-money valuation', 'Total round size', 'Secured allocation']);
    // Existing investors: logos load, names without a logo show as text, and the looping copy is hidden from screen readers.
    const inv = page.locator('.hero .inv ul').first();
    await expect(inv.locator('li')).toHaveCount(10);
    await expect(inv.locator('.txt')).toHaveText(['Blackstone', 'Peter Thiel']);
    for (const src of await inv.locator('img').evaluateAll((is) => is.map((i) => i.getAttribute('src')!))) expect((await page.request.get(src)).status()).toBe(200);
    await expect(page.locator('.hero .inv ul').nth(1)).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('section#competition li.hl')).toHaveText('Etched Sohu');
  });

  test('the valuation chart shows the rounds on a timeline with the gaps between them', async ({ page }) => {
    await page.goto('/offerings/etched/');
    const chart = page.locator('section#valuation .vt svg:visible');
    await expect(chart.locator('.pt')).toHaveCount(5);
    await expect(chart.locator('.gap text')).toHaveText(page.viewportSize()!.width > 640 ? ['18 months', '6 months', '1 month', '5 months'] : ['18 mo', '6 mo', '1 mo', '5 mo']);
    await expect(page.locator('section#valuation .sr-only table', { has: page.locator('caption', { hasText: 'Valuation by round' }) }).locator('tbody tr')).toHaveCount(5);
  });

  test('the valuation comparisons sit under Valuation, and Deal terms follow it', async ({ page }) => {
    await page.goto('/offerings/etched/');
    await expect(page.locator('section#competition details')).toHaveCount(0);
    const val = page.locator('section#valuation');
    await expect(val.locator('details > summary')).toHaveText([
      "Read more: how Etched's valuation compares",
      'Read more: what supports the premium',
    ]);
    await val.locator('summary', { hasText: 'valuation compares' }).click();
    // A log-scale dot chart: 5 incumbents and 8 startups, Etched highlighted, with a table for screen readers.
    await expect(val.locator('.dp .row.hl .nm')).toContainText('Etched');
    await expect(val.locator('.dp .sr-only tbody th[scope="row"]')).toHaveCount(13);
    await expect(val.locator('.dp .sr-only')).toContainText('~$21B');
    expect(await page.locator('section[id]').evaluateAll((s) => s.map((e) => e.id).join(' '))).toMatch(/valuation terms/);
    await expect(page.locator('section#deal')).toHaveCount(0);
    // The comparables are shown here, so the returns section does not repeat them.
    await expect(page.locator('section#returns table')).toHaveCount(0);
  });

  test('the hero video loads the YouTube player only when play is pressed', async ({ page }) => {
    await page.route(/youtube|ytimg/, (r) => r.abort());
    await page.goto('/offerings/etched/');
    const fig = page.locator('.hero figure[data-video]');
    await expect(fig.locator('iframe')).toHaveCount(0);
    await expect(fig.locator('a.poster')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=IewsHHOI7Gs');
    await fig.getByRole('link', { name: /Play video/ }).click();
    await expect(fig.locator('iframe')).toHaveAttribute('src', /^https:\/\/www\.youtube-nocookie\.com\/embed\/IewsHHOI7Gs\?autoplay=1/);
    await expect(fig.locator('a.poster')).toHaveCount(0);
  });

  test('has no serious accessibility violations', async ({ page }) => {
    await page.goto('/offerings/etched/');
    const { default: AxeBuilder } = await import('@axe-core/playwright');
    const r = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
});

test.describe('interest API', () => {
  test('a response shows on another device, and staff can export it as CSV', async ({ page, context, browser }) => {
    await page.goto(OFFER);
    const res = await page.request.post('/api/interest', {
      data: { offer: 'adventris', name: 'Alex Morgan', email: 'alex.morgan@example.com', amount: '$5M – $10M', questions: '=HYPERLINK("x")', eligible: true },
    });
    expect(res.status()).toBe(200);
    expect(((await res.json()) as { updated: boolean }).updated).toBe(false);

    // A second browser signed in as the same member sees "Interest shared ✓" (IF-8).
    const member = (await context.cookies()).find((c) => c.name === 'vc_dev_member')!.value;
    const other = await browser.newContext();
    await setCookies(other, { vc_dev_member: member });
    const p2 = await other.newPage();
    await p2.goto(OFFER);
    await expect(p2.locator('[data-open-interest]').first()).toHaveText('Interest shared ✓');
    await other.close();

    const csv = await page.request.get('/admin/interest/adventris.csv');
    expect(csv.status()).toBe(200);
    expect(csv.headers()['content-type']).toContain('text/csv');
    const text = await csv.text();
    expect(text).toContain(member);
    expect(text).toContain(`"'=HYPERLINK(""x"")"`); // formula defused
  });

  test('rejects a band the offer does not offer, and over-long questions', async ({ page }) => {
    await page.goto(OFFER);
    const base = { offer: 'adventris', name: 'Alex Morgan', email: 'alex.morgan@example.com', eligible: true };
    expect((await page.request.post('/api/interest', { data: { ...base, amount: '$1B' } })).status()).toBe(400);
    expect((await page.request.post('/api/interest', { data: { ...base, amount: '$5M – $10M', questions: 'x'.repeat(601) } })).status()).toBe(400);
    expect((await page.request.post('/api/interest', { data: { ...base, amount: '$5M – $10M', email: 'not-an-email' } })).status()).toBe(400);
  });

  test('limits a member to 5 submissions an hour', async ({ page }) => {
    await page.goto(OFFER);
    const data = { offer: 'adventris', name: 'Alex Morgan', email: 'alex.morgan@example.com', amount: '$5M – $10M', eligible: true };
    for (let i = 0; i < 5; i++) expect((await page.request.post('/api/interest', { data })).status()).toBe(200);
    expect((await page.request.post('/api/interest', { data })).status()).toBe(429);
  });

  test('events for unknown offers are dropped and malformed batches refused', async ({ page }) => {
    await page.goto(OFFER);
    const at = new Date().toISOString();
    const ok = await page.request.post('/api/events', { data: { events: [{ name: 'cta_click', offer: 'not-an-offer', session: 's1', at, props: {} }] } });
    expect(ok.status()).toBe(204);
    const bad = await page.request.post('/api/events', { data: { events: [{ name: 'drop_table', offer: 'adventris', session: 's1', at }] } });
    expect(bad.status()).toBe(400);
    const events = ((await (await page.request.get('/api/events')).json()) as { events: { offer: string }[] }).events;
    expect(events.some((e) => e.offer === 'not-an-offer')).toBe(false);
  });
});

test('staff tools list the CSV exports', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByRole('link', { name: /Adventris: interest/ })).toHaveAttribute('href', '/admin/interest/adventris.csv');
});

test('sign-in page has no serious accessibility violations', async ({ page, context }) => {
  await setCookies(context, { vc_dev_signed_out: '1' });
  await page.goto('/sign-in');
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const r = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).analyze();
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
});

test.describe('security', () => {
  test('pages carry the CS-8 headers and are never cached', async ({ page }) => {
    const res = await page.goto(OFFER);
    const h = res!.headers();
    expect(h['content-security-policy']).toContain("script-src 'self'");
    expect(h['cache-control']).toBe('private, no-store');
    expect(h['x-robots-tag']).toContain('noindex');
    expect(h['x-frame-options']).toBe('DENY');
  });

  test('the offer page runs under the content security policy without violations', async ({ page }) => {
    const problems: string[] = [];
    page.on('console', (m: ConsoleMessage) => {
      if (m.type() === 'error' && /Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text());
    });
    await page.goto(OFFER);
    await page.locator('[data-open-interest]:visible').first().click();
    await expect(page.locator('dialog#interest')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('cross-site form posts are refused', async ({ page }) => {
    await page.goto('/offerings/');
    const res = await page.request.post('/api/auth/sign-out', { headers: { origin: 'https://evil.example', 'content-type': 'application/x-www-form-urlencoded' }, data: 'x=1' });
    expect(res.status()).toBe(403);
  });
});

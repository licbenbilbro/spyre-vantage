/**
 * The unbranded share page (/s/{token}): open without sign-in behind an email gate (Etched has one),
 * no Spyre names anywhere it sends, and the soft-interest form saving to the staff export.
 * SHARE_LINKS and SHARE_HOSTS come from playwright.config.ts.
 */
import { expect, test, type Page } from '@playwright/test';

const SHARE = '/s/e2e-share-token-0123456789';
const HEADLINE = 'Etched is rearchitecting the entire compute infrastructure';

/** Opens the share page and gets past the email gate. */
async function enter(page: Page, email = 'reader@example.com') {
  await page.goto(SHARE);
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'View the opportunity' }).click();
  await expect(page.locator('h1')).toContainText(HEADLINE);
  // The buttons work once the page's scripts have run, which is before the load event.
  await page.waitForLoadState('load');
}

test.describe('share page', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('asks for an email first, sends none of the page until then, and names no one', async ({ page }) => {
    const sent: string[] = [];
    page.on('response', async (r) => {
      const type = r.headers()['content-type'] ?? '';
      if (/html|javascript|css|json/.test(type)) sent.push(`${r.url()}\n${await r.text().catch(() => '')}`);
    });
    const res = await page.goto(SHARE);
    expect(res?.status()).toBe(200);
    expect(res?.headers()['x-robots-tag']).toContain('noindex');
    await expect(page).toHaveTitle('Etched · Next round');
    await expect(page.locator('h1')).toHaveText('Etched: next round');
    const gateHtml = await res!.text();
    expect(gateHtml).not.toContain(HEADLINE);
    expect(gateHtml).not.toContain('Preferred stock');
    expect(page.url()).not.toContain('reader');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);

    await page.getByLabel('Email address').fill('reader@example.com');
    await page.getByRole('button', { name: 'View the opportunity' }).click();
    await expect(page).toHaveURL(new RegExp(`${SHARE}$`));
    await expect(page.locator('h1')).toContainText(HEADLINE);
    await expect(page.getByText('Preferred stock')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);
    await expect(page.locator('.logo')).toHaveCount(0);
    // Nothing wider than the screen (a phone would otherwise zoom the whole page out).
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.waitForLoadState('networkidle');
    for (const body of sent) expect(body.toLowerCase(), body.split('\n')[0]).not.toContain('spyre');
  });

  test('unknown tokens and the members site stay closed', async ({ page }) => {
    expect((await page.request.get('/s/not-a-real-token-000000000')).status()).toBe(404);
    expect((await page.request.get('/s/_host')).status()).toBe(404);
  });

  test('entry is immediate, remembered, and every address reaches the staff list', async ({ page, browser }) => {
    await enter(page, 'Gate.Visitor@Example.com');
    await page.reload();
    await expect(page.locator('h1')).toContainText(HEADLINE);
    const staff = await browser.newContext();
    const csv = await (await staff.request.get('/admin/share-access/etched.csv')).text();
    expect(csv.split('\r\n')[0]).toContain('"Email","First entered","Last entered","Times entered"');
    expect(csv).toContain('gate.visitor@example.com');
    expect((await staff.request.get('/admin/share-access/adventris.csv')).status()).toBe(404);
    expect(await (await staff.request.get('/admin')).text()).toContain('share page emails (CSV)');

    // Who has looked: both share-page openings (entry and reload), and a members-site view.
    await staff.request.get('/offerings/etched/');
    const views = await (await staff.request.get('/admin/page-views/etched.csv')).text();
    expect(views.split('\r\n')[0]).toContain('"Email","Where","Role","Views","First view","Last view","First arrived by","From main page","By direct link"');
    const line = views.split('\r\n').find((l) => l.startsWith('"gate.visitor@example.com"'))!;
    expect(line).toContain('"share page"');
    expect(Number(line.split(',')[3]!.replace(/"/g, ''))).toBeGreaterThanOrEqual(2);
    expect(views).toContain('"members site"');
    expect(await (await staff.request.get('/admin')).text()).toContain('page views (CSV)');

    // The same lists on screen, for staff only.
    const sp = await staff.newPage();
    await sp.goto('/admin');
    await sp.getByRole('link', { name: 'View activity' }).first().click();
    await expect(sp).toHaveURL(/\/admin\/offers\/etched$/);
    await expect(sp.getByRole('heading', { level: 1 })).toHaveText('Etched: activity');
    await expect(sp.getByRole('region', { name: 'Page views' }).getByRole('row', { name: /gate\.visitor@example\.com/ })).toContainText('share page');
    await expect(sp.getByRole('region', { name: 'Share page emails' }).getByRole('row', { name: /gate\.visitor@example\.com/ })).toBeVisible();
    await expect(sp.getByRole('heading', { name: 'Expressions of interest' })).toBeVisible();
    const { default: AxeBuilder } = await import('@axe-core/playwright');
    const r = await new AxeBuilder({ page: sp as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
    expect(await sp.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await staff.close();

    const member = await browser.newContext();
    await member.addCookies([{ name: 'vc_dev_role', value: 'member', url: new URL(page.url()).origin }]);
    expect((await member.request.get('/admin/offers/etched')).status()).toBe(404);
    await member.close();
  });

  test('a bad address, the honeypot and a forged cookie do not get in', async ({ page, context }) => {
    await page.goto(SHARE);
    await page.getByLabel('Email address').fill('not-an-address');
    await page.getByLabel('Email address').evaluate((el: HTMLInputElement) => (el.type = 'text'));
    await page.getByRole('button', { name: 'View the opportunity' }).click();
    await expect(page.getByRole('alert')).toHaveText('Please enter a valid email address.');
    await expect(page.locator('h1')).toHaveText('Etched: next round');

    await page.locator('#g-website').evaluate((el: HTMLInputElement) => (el.value = 'http://spam.example'));
    await page.getByLabel('Email address').fill('bot@example.com');
    await page.getByRole('button', { name: 'View the opportunity' }).click();
    await expect(page.locator('h1')).toHaveText('Etched: next round');

    const url = new URL(page.url());
    await context.addCookies([{ name: 'sv_gate_etched', value: `${Math.floor(Date.now() / 1000) + 3600}.Ym90QGV4YW1wbGUuY29t.forged`, domain: url.hostname, path: '/' }]);
    await page.goto(SHARE);
    await expect(page.locator('h1')).toHaveText('Etched: next round');
  });

  test('interest is saved without an account and reaches the staff export', async ({ page, browser }) => {
    await enter(page, 'jordan@example.com');
    await page.getByRole('button', { name: 'Express soft interest' }).first().click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByText('our team will follow up')).toBeVisible();
    await dlg.getByLabel('Full name').fill('Jordan Broker');
    await expect(dlg.getByLabel('Email address')).toHaveValue('jordan@example.com');
    await dlg.getByLabel('Firm (optional)').fill('Example Securities');
    await dlg.getByRole('radio', { name: '$5M – $10M' }).check();
    const elig = dlg.getByRole('checkbox');
    if (await elig.count()) await elig.check();
    await dlg.getByRole('button', { name: 'Submit interest' }).click();
    await expect(dlg.getByRole('heading', { name: 'Thank you' })).toBeVisible();
    await expect(dlg.getByText('Our team will be in touch shortly')).toBeVisible();

    // Staff (the stand-in's default viewer) download it.
    const staff = await browser.newContext();
    const csv = await (await staff.request.get('/admin/interest/etched.csv')).text();
    expect(csv).toContain('Jordan Broker');
    expect(csv).toContain('Example Securities');
    expect(csv).toContain('share page');
    await staff.close();
  });

  test('the honeypot field and bad input are refused quietly', async ({ request, browser }) => {
    const base = { offer: 'etched', name: 'Bot', email: 'bot@example.com', amount: '$1M – $5M', questions: '', eligible: true };
    expect((await request.post('/api/guest-interest', { data: { ...base, website: 'http://spam.example' } })).status()).toBe(200);
    expect((await request.post('/api/guest-interest', { data: { ...base, amount: '$1' } })).status()).toBe(400);
    expect((await request.post('/api/guest-interest', { data: { ...base, offer: 'adventris' } })).status()).toBe(404);
    const staff = await browser.newContext();
    expect(await (await staff.request.get('/admin/interest/etched.csv')).text()).not.toContain('bot@example.com');
    await staff.close();
  });

  test('a share domain serves only the page, behind the same gate', async ({ request, page, context }) => {
    const home = await request.get('/', { headers: { host: 'share.localhost:4329' } });
    expect(home.status()).toBe(200);
    const gate = await home.text();
    expect(gate).toContain('Etched: next round');
    expect(gate).not.toContain(HEADLINE);
    await enter(page);
    const cookie = (await context.cookies()).find((c) => c.name === 'sv_gate_etched')!;
    const inside = await request.get('/', { headers: { host: 'share.localhost:4329', cookie: `${cookie.name}=${cookie.value}` } });
    expect(await inside.text()).toContain(HEADLINE);
    expect((await request.get('/offerings/', { headers: { host: 'share.localhost:4329' } })).status()).toBe(404);
    expect((await request.get('/sign-in', { headers: { host: 'share.localhost:4329' } })).status()).toBe(404);
  });
});

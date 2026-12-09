/**
 * The unbranded share page (/s/{token}): open without sign-in, no Spyre names anywhere it sends,
 * and the soft-interest form saving to the staff export. SHARE_LINKS and SHARE_HOSTS come from
 * playwright.config.ts.
 */
import { expect, test } from '@playwright/test';

const SHARE = '/s/e2e-share-token-0123456789';

test.describe('share page', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('opens without signing in and names no one', async ({ page }) => {
    const sent: string[] = [];
    page.on('response', async (r) => {
      const type = r.headers()['content-type'] ?? '';
      if (/html|javascript|css|json/.test(type)) sent.push(`${r.url()}\n${await r.text().catch(() => '')}`);
    });
    const res = await page.goto(SHARE);
    expect(res?.status()).toBe(200);
    expect(res?.headers()['x-robots-tag']).toContain('noindex');
    await expect(page).toHaveURL(new RegExp(`${SHARE}$`));
    await expect(page).toHaveTitle('Etched · Next round');
    await expect(page.locator('h1')).toContainText('Etched is rearchitecting the entire compute infrastructure');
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

  test('interest is saved without an account and reaches the staff export', async ({ page, browser }) => {
    await page.goto(SHARE);
    await page.getByRole('button', { name: 'Express soft interest' }).first().click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByText('our team will follow up')).toBeVisible();
    await dlg.getByLabel('Full name').fill('Jordan Broker');
    await dlg.getByLabel('Email address').fill('jordan@example.com');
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

  test('a share domain serves only the page', async ({ request }) => {
    const home = await request.get('/', { headers: { host: 'share.localhost:4329' } });
    expect(home.status()).toBe(200);
    expect(await home.text()).toContain('Etched is rearchitecting the entire compute infrastructure');
    expect((await request.get('/offerings/', { headers: { host: 'share.localhost:4329' } })).status()).toBe(404);
    expect((await request.get('/sign-in', { headers: { host: 'share.localhost:4329' } })).status()).toBe(404);
  });
});

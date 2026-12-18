/**
 * Open sign-in (decided Dec 8, 2026): any email address, confirmed from the emailed link with a
 * "Confirm sign-in" button, then the Terms step. The stand-in sends no email and shows the link.
 */
import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';

const BASE = 'http://localhost:4329';
const setCookies = (ctx: BrowserContext, cookies: Record<string, string>) =>
  ctx.addCookies(Object.entries(cookies).map(([name, value]) => ({ name, value, url: BASE })));
const unique = (name: string) => `${name}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}@example.com`;

async function requestLink(page: Page, email: string, from = '/offerings/etched/') {
  await page.goto(from);
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.locator('h1')).toHaveText('Check your email');
}

test.describe('open sign-in', () => {
  test.beforeEach(({ context }) => setCookies(context, { vc_dev_signed_out: '1' }));

  test('any address can sign in: check email, confirm, accept the Terms, land where you were going', async ({ page }) => {
    const email = unique('Pat');
    await requestLink(page, email, '/offerings/');
    await expect(page.locator('.addr')).toHaveText(email.toLowerCase());
    expect(page.url()).not.toContain('example.com'); // the address never goes in the URL
    await expect(page.getByRole('button', { name: /Resend link in \d+s/ })).toBeDisabled();
    await expect(page.getByRole('link', { name: 'Use a different email' })).toBeVisible();

    await page.getByRole('link', { name: 'Open the sign-in link' }).click();
    await expect(page.locator('h1')).toHaveText('Confirm sign-in');
    // Opening the link alone signs nobody in (email scanners open links too).
    expect((await page.request.get('/offerings/', { maxRedirects: 0 })).headers()['location']).toMatch(/^\/sign-in/);

    await page.getByRole('button', { name: 'Confirm sign-in' }).click();
    await expect(page).toHaveURL(/\/welcome\?next=%2Fofferings%2F/);
    await expect(page.locator('h1')).toHaveText('Before you continue');
    // Until the Terms are accepted, other pages and the API are closed.
    expect((await page.request.get('/api/interest?offer=etched')).status()).toBe(403);
    expect((await page.request.get('/offerings/', { maxRedirects: 0 })).headers()['location']).toMatch(/^\/welcome/);
    expect((await page.request.get('/terms')).status()).toBe(200);

    await page.getByRole('checkbox', { name: /I have read and agree/ }).check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL(/\/offerings\/$/);
    await expect(page.locator('.welcome .eyebrow')).toHaveText('Welcome to Vantage Club');
    await page.goto('/welcome');
    await expect(page).toHaveURL(/\/offerings$/);
  });

  test('a sign-in link works once', async ({ page, browser }) => {
    await requestLink(page, unique('once'));
    const link = await page.getByRole('link', { name: 'Open the sign-in link' }).getAttribute('href');
    await page.goto(link!);
    await page.getByRole('button', { name: 'Confirm sign-in' }).click();
    await expect(page).toHaveURL(/\/welcome/);
    // The same link opened again, on another device, is refused.
    const other = await browser.newContext();
    await setCookies(other, { vc_dev_signed_out: '1' });
    const op = await other.newPage();
    await op.goto(BASE + link!);
    await op.getByRole('button', { name: 'Confirm sign-in' }).click();
    await expect(op).toHaveURL(/\/sign-in\?error=link/);
    await expect(op.getByRole('status')).toContainText('expired or was already used');
    await other.close();
  });

  test('the Terms step needs the box ticked', async ({ page }) => {
    await requestLink(page, unique('terms'));
    await page.getByRole('link', { name: 'Open the sign-in link' }).click();
    await page.getByRole('button', { name: 'Confirm sign-in' }).click();
    await expect(page).toHaveURL(/\/welcome/);
    // Skip the browser's own required-field check to reach the server's.
    await page.locator('form[action^="/welcome"]').evaluate((f: HTMLFormElement) => (f.noValidate = true));
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toHaveText('Please tick the box to continue.');
  });

  test('an invalid address is refused, but recorded for staff', async ({ page, browser }) => {
    const junk = `not-an-email-${Date.now()}`;
    await page.goto('/sign-in');
    await page.getByLabel('Email address').fill(junk);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('status')).toHaveText('Please enter a valid email address.');

    const staff = await browser.newContext();
    const sp = await staff.newPage();
    await sp.goto(`${BASE}/admin/visitors`);
    await expect(sp.getByRole('row', { name: new RegExp(junk) })).toContainText('Not a valid email address');
    await staff.close();
  });
});

test.describe('visitor list', () => {
  test('staff see confirmed and unconfirmed addresses, and can download them', async ({ page, browser }) => {
    const visitor = await browser.newContext();
    await setCookies(visitor, { vc_dev_signed_out: '1' });
    const vp = await visitor.newPage();
    const pending = unique('pending');
    await requestLink(vp, pending);
    await visitor.close();

    await page.goto('/admin');
    await page.getByRole('link', { name: 'Visitors' }).click();
    await expect(page.getByRole('row', { name: new RegExp(pending.replace(/[.+]/g, '\\$&')) })).toContainText('Link sent, not confirmed');
    const csv = await page.request.get('/admin/visitors.csv');
    expect(csv.headers()['content-disposition']).toMatch(/attachment; filename="visitors-/);
    expect(await csv.text()).toContain(pending);
  });

  test('members cannot see it', async ({ page, context }) => {
    await setCookies(context, { vc_dev_role: 'member' });
    expect((await page.request.get('/admin/visitors')).status()).toBe(404);
    expect((await page.request.get('/admin/visitors.csv')).status()).toBe(404);
  });
});

test.describe('session length', () => {
  const hoursAgo = (h: number) => String(Date.now() - h * 60 * 60 * 1000);

  test('staff are signed out after 12 hours', async ({ page, context }) => {
    await setCookies(context, { vc_dev_role: 'staff', vc_dev_signed_in_at: hoursAgo(13) });
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fadmin/);
  });

  test('members stay signed in after 12 hours, until 30 days', async ({ page, context }) => {
    await setCookies(context, { vc_dev_role: 'member', vc_dev_signed_in_at: hoursAgo(13) });
    await page.goto('/offerings/');
    await expect(page).toHaveURL(/\/offerings\/$/);
    await setCookies(context, { vc_dev_signed_in_at: hoursAgo(31 * 24) });
    await page.goto('/offerings/');
    await expect(page).toHaveURL(/\/sign-in/);
  });
});

test('the check-email, confirm and Terms pages have no serious accessibility violations', async ({ page, context }) => {
  await setCookies(context, { vc_dev_signed_out: '1' });
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  const check = async () => {
    const r = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).analyze();
    expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  };
  await requestLink(page, unique('axe'));
  await check();
  await page.getByRole('link', { name: 'Open the sign-in link' }).click();
  await check();
  await page.getByRole('button', { name: 'Confirm sign-in' }).click();
  await expect(page).toHaveURL(/\/welcome/);
  await check();
});

test.describe('offer reviewers (Dec 17, 2026)', () => {
  // The stand-in lists the fictional reviewer@example.com for Adventris (a draft), like public.offer_reviewers.
  const signInAs = (ctx: BrowserContext, email: string) =>
    setCookies(ctx, { vc_dev_email: email, vc_dev_member: `stub-${email}`, vc_dev_terms: '2026-12-07-draft', vc_dev_signed_in_at: String(Date.now()) });

  test('a reviewer previews their draft offer, and nothing staff-only', async ({ page, context }) => {
    await signInAs(context, 'reviewer@example.com');
    await page.goto('/offerings/');
    const card = page.locator('[data-offer="adventris"]');
    await expect(card.locator('.staffnote')).toHaveText('Preview — not yet released to members');
    await page.goto('/offerings/adventris');
    await expect(page.locator('main[data-offer-page="adventris"]')).toBeVisible();
    expect((await page.request.get('/admin', { maxRedirects: 0 })).status()).not.toBe(200);
    // Etched's page is a page draft: staff only, so a reviewer of another offer gets a 404.
    expect((await page.request.get('/offerings/etched')).status()).toBe(404);
  });

  test('a member who is not listed cannot see the draft', async ({ page, context }) => {
    await signInAs(context, 'someone.else@example.com');
    await page.goto('/offerings/');
    await expect(page.locator('[data-offer="adventris"]')).toHaveCount(0);
    expect((await page.request.get('/offerings/adventris')).status()).toBe(404);
  });
});

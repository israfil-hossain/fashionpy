import { expect, test, type Page } from '@playwright/test';

const REGION = process.env.STOREFRONT_REGION ?? 'bd';

const collectPageErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
};

const FATAL_PATTERNS = [
  /RangeError/,
  /Invalid time value/,
  /Image with src/,
  /Maximum update depth/,
  /Hydration failed/
];

const fatalErrors = (errors: string[]) =>
  errors.filter(error => FATAL_PATTERNS.some(pattern => pattern.test(error)));

const signup = async (page: Page, email: string) => {
  await page.goto(`/${REGION}/register`);
  await page.getByTestId('register-first-name-input').fill('Storefront');
  await page.getByTestId('register-last-name-input').fill('Probe');
  await page.getByTestId('register-email-input').fill(email);
  await page.getByTestId('register-phone-input').fill('01700000000');
  await page.getByTestId('register-password-input').fill('Supersecret1!');
  await page.getByTestId('register-submit-button').click();
  await page.waitForURL(url => url.pathname.endsWith('/user'));
};

test('home renders without runtime errors', async ({ page }) => {
  const errors = collectPageErrors(page);
  const response = await page.goto(`/${REGION}`);

  expect(response?.status()).toBe(200);
  await expect(page.getByTestId('header')).toBeVisible();
  expect(fatalErrors(errors)).toEqual([]);
});

test('guest header cart is login-gated and never opens an empty cart', async ({
  page
}) => {
  await page.goto(`/${REGION}`);

  await page.getByTestId('header-cart-link').click();

  await expect(page.getByText('Log in to continue')).toBeVisible();
  expect(new URL(page.url()).pathname).not.toContain('/cart');
});

test('signup, logout and login show confirmation toasts', async ({ page }) => {
  const email = `storefront.e2e.${Date.now()}@fashionpy.test`;

  await signup(page, email);
  await expect(page.getByText('Account created')).toBeVisible();

  await page.getByTestId('user-dropdown-toggle').click();
  await page
    .getByTestId('dropdown')
    .getByRole('button', { name: 'Logout' })
    .click();
  await expect(page.getByText('Logged out')).toBeVisible();
  await page.waitForURL(url => !url.pathname.includes('/user'));

  await page.goto(`/${REGION}/login`);
  await page.getByTestId('login-email-input').fill(email);
  await page.getByTestId('login-password-input').fill('Supersecret1!');
  await page.getByTestId('login-submit-button').click();

  await page.waitForURL(url => url.pathname.endsWith('/user'));
  await expect(page.getByText('Welcome back')).toBeVisible();
});

test('product listing appends more products on scroll without pagination', async ({
  page,
}) => {
  const errors = collectPageErrors(page);
  await page.goto(`/${REGION}/categories`);

  const cards = page.getByTestId('product-card');
  await expect(cards.first()).toBeVisible();

  // Default sort scrolls infinitely instead of rendering numbered pagination
  await expect(page.getByTestId('pagination')).toHaveCount(0);
  await expect(page.getByTestId('product-listing-infinite')).toBeVisible();

  const countText = await page
    .getByTestId('product-listing-count')
    .innerText();
  const total = parseInt(countText, 10);

  if (total > 12) {
    const initialCount = await cards.count();
    expect(initialCount).toBeGreaterThan(0);
    expect(initialCount).toBeLessThanOrEqual(12);

    await page.evaluate(() =>
      window.scrollTo(0, document.body.scrollHeight)
    );
    await expect
      .poll(async () => cards.count(), { timeout: 15_000 })
      .toBeGreaterThan(initialCount);
  }

  expect(fatalErrors(errors)).toEqual([]);
});

test('price-sorted product listing keeps numbered pagination', async ({
  page,
}) => {
  await page.goto(`/${REGION}/categories?sortBy=price_asc`);

  await expect(page.getByTestId('product-card').first()).toBeVisible();
  await expect(page.getByTestId('product-listing-infinite')).toHaveCount(0);

  const countText = await page
    .getByTestId('product-listing-count')
    .innerText();
  if (parseInt(countText, 10) > 12) {
    await expect(page.getByTestId('pagination')).toBeVisible();
  }
});

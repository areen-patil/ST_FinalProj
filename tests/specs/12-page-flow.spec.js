// Requirement area: navigation - every page can be reached the way a user reaches it, and every
// transition in the page-flow model (flow-model.js) works.
// Technique: PAGE-FLOW (navigation graph) COVERAGE. The first coverage measurement of specs 01-08
// (scripts/flow-coverage.js) showed 13 of 31 transitions were never exercised by the application itself
// (tests jumped there with page.goto). These tests drive exactly those transitions by clicking,
// so that every edge of the model is covered.
import { test, expect } from '../fixtures.js';
import { resetDb, apiRegister, apiLogin, setSession, getProduct, apiAddToCart, ADMIN } from '../helpers.js';

test.beforeEach(async ({ request }) => { await resetDb(request); });

async function submitLogin(page, { email, password }) {
  await page.getByTestId('login-email').fill(email);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
}

test('TC-NAV-01: guest moves between the login and register forms with their links and the navbar', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-register').click(); // T31
  await expect(page).toHaveURL(/\/register$/);
  await page.locator('p', { hasText: 'Have an account?' }).getByRole('link', { name: 'Login' }).click(); // T07
  await expect(page).toHaveURL(/\/login$/);
  await page.locator('p', { hasText: 'No account?' }).getByRole('link', { name: 'Register' }).click(); // T06
  await expect(page.getByTestId('reg-submit')).toBeVisible();
});

for (const [id, title, target, check] of [
  ['TC-NAV-02', 'guest opening /cart logs in and is returned to /cart', '/cart', 'cart-empty'],
  ['TC-NAV-03', 'guest opening /checkout logs in and is returned to /checkout', '/checkout', 'cart-empty'],
  ['TC-NAV-04', 'guest opening /profile logs in and is returned to /profile', '/profile', 'profile-save'],
]) {
  test(`${id}: ${title}`, async ({ page, request }) => {
    const u = await apiRegister(request);
    await page.goto(target); // guard -> /login?next=...
    await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(target)}`));
    await submitLogin(page, u); // T20 / T21 / T23
    await expect(page).toHaveURL(new RegExp(`${target}$`));
    await expect(page.getByTestId(check)).toBeVisible();
  });
}

test('TC-NAV-05: admin deep link to /admin survives login; navbar reaches Admin and Profile', async ({ page }) => {
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
  await submitLogin(page, ADMIN); // T24
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId('stats')).toBeVisible();
  await page.getByTestId('nav-user').click(); // T28
  await expect(page.getByTestId('profile-email')).toBeVisible();
  await page.getByTestId('nav-admin').click(); // T29
  await expect(page.getByTestId('stats')).toBeVisible();
});

test('TC-NAV-06: guest opening an order link is sent to login (route guard on /orders/:id)', async ({ page, request }) => {
  const u = await apiRegister(request);
  const p = await getProduct(request, 'Clean Code');
  await apiAddToCart(request, u, p._id, 1);
  await page.goto('/orders/0123456789abcdef01234567'); // T17
  await expect(page).toHaveURL(/\/login\?next=%2Forders%2F0123456789abcdef01234567/);
});

test('TC-NAV-07: cart links - product name opens the product, empty cart offers "Continue shopping"', async ({ page, request }) => {
  const u = await apiRegister(request);
  await apiAddToCart(request, u, (await getProduct(request, 'Clean Code'))._id, 1);
  await setSession(page, u);
  await page.goto('/cart');
  await page.getByTestId('cart-item').getByRole('link', { name: 'Clean Code' }).click(); // T09
  await expect(page.getByTestId('detail-name')).toHaveText('Clean Code');
  await page.getByTestId('nav-cart').click();
  await page.getByTestId('remove-item').click();
  await expect(page.getByTestId('cart-empty')).toBeVisible();
  await page.getByRole('link', { name: 'Continue shopping' }).click(); // T10
  await expect(page.getByTestId('product-grid')).toBeVisible();
});

test('TC-NAV-08: checkout with an empty cart offers a "Shop now" link back to the catalogue', async ({ page, request }) => {
  await setSession(page, await apiRegister(request));
  await page.goto('/checkout');
  await expect(page.getByTestId('cart-empty')).toBeVisible();
  await page.getByRole('link', { name: 'Shop now' }).click(); // T12
  await expect(page.getByTestId('product-grid')).toBeVisible();
});

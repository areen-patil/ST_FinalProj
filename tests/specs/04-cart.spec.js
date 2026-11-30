// Requirement area: shopping cart (server-side, per user) - add / edit / remove records.
// Techniques: boundary value analysis on quantity (1..10) and stock, state persistence checks.
import { test, expect } from '../fixtures.js';
import { resetDb, apiRegister, setSession, getProduct, apiAddToCart, loginViaUI, API, auth } from '../helpers.js';

let user;
test.beforeEach(async ({ request }) => {
  await resetDb(request);
  user = await apiRegister(request);
});

async function openProduct(page, name) {
  await page.goto('/');
  await page.getByTestId('search').fill(name);
  await page.getByTestId('product-card').first().click();
  await expect(page.getByTestId('detail-name')).toHaveText(name);
}

test('TC-CART-01: guest clicking "Add to cart" is sent to login and returned to the product afterwards', async ({ page }) => {
  await openProduct(page, 'Clean Code');
  await page.getByTestId('add-to-cart').click();
  await expect(page).toHaveURL(/\/login\?next=%2Fproducts%2F/);
  await page.getByTestId('login-email').fill(user.email);
  await page.getByTestId('login-password').fill(user.password);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('detail-name')).toHaveText('Clean Code');
});

test('TC-CART-02: adding a product updates the cart badge and the cart page', async ({ page }) => {
  await setSession(page, user);
  await openProduct(page, 'Clean Code');
  await page.getByTestId('qty').fill('2');
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-msg')).toHaveText('Added to cart');
  await expect(page.getByTestId('cart-count')).toHaveText('2');
  await page.getByTestId('nav-cart').click();
  await expect(page.getByTestId('cart-item')).toHaveCount(1);
  await expect(page.getByTestId('line-total')).toHaveText('$69.98');
  await expect(page.getByTestId('cart-subtotal')).toHaveText('$69.98');
});

test('TC-CART-03: adding the same product twice merges into one line', async ({ page }) => {
  await setSession(page, user);
  await openProduct(page, 'Clean Code');
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-count')).toHaveText('1');
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-count')).toHaveText('2');
  await page.getByTestId('nav-cart').click();
  await expect(page.getByTestId('cart-item')).toHaveCount(1);
  await expect(page.getByTestId('item-qty')).toHaveText('2');
});

test('TC-CART-04: quantity can be increased and decreased in the cart; totals recalculate', async ({ page, request }) => {
  const p = await getProduct(request, 'Cotton T-Shirt'); // $14.99
  await apiAddToCart(request, user, p._id, 1);
  await setSession(page, user);
  await page.goto('/cart');
  await expect(page.getByTestId('qty-dec')).toBeDisabled(); // boundary: min qty 1
  await page.getByTestId('qty-inc').click();
  await expect(page.getByTestId('item-qty')).toHaveText('2');
  await expect(page.getByTestId('cart-subtotal')).toHaveText('$29.98');
  await page.getByTestId('qty-dec').click();
  await expect(page.getByTestId('cart-subtotal')).toHaveText('$14.99');
});

test('TC-CART-05: removing the last item shows the empty cart', async ({ page, request }) => {
  const p = await getProduct(request, 'Cotton T-Shirt');
  await apiAddToCart(request, user, p._id, 1);
  await setSession(page, user);
  await page.goto('/cart');
  await page.getByTestId('remove-item').click();
  await expect(page.getByTestId('cart-empty')).toBeVisible();
  await expect(page.getByTestId('cart-count')).toHaveText('0');
});

test('TC-CART-06: cannot add more than the available stock (Testing Basics has 3)', async ({ page }) => {
  await setSession(page, user);
  await openProduct(page, 'Software Testing Basics');
  await page.getByTestId('qty').fill('4');
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-error')).toContainText('Only 3 left');
  await expect(page.getByTestId('cart-count')).toHaveText('0');
});

test('TC-CART-07: boundary - exactly the available stock (3) is accepted', async ({ page }) => {
  await setSession(page, user);
  await openProduct(page, 'Software Testing Basics');
  await page.getByTestId('qty').fill('3');
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-count')).toHaveText('3');
});

test('TC-CART-08: boundary - quantity 11 and 0 are rejected', async ({ page }) => {
  await setSession(page, user);
  await openProduct(page, 'Cotton T-Shirt');
  for (const bad of ['11', '0']) {
    await page.getByTestId('qty').fill(bad);
    await page.getByTestId('add-to-cart').click();
    await expect(page.getByTestId('cart-error')).toContainText('between 1 and 10');
  }
  await expect(page.getByTestId('cart-count')).toHaveText('0');
});

test('TC-CART-09: boundary - 10 units is the maximum per product', async ({ page }) => {
  await setSession(page, user);
  await openProduct(page, 'Cotton T-Shirt');
  await page.getByTestId('qty').fill('10');
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-count')).toHaveText('10');
  await page.getByTestId('add-to-cart').click(); // would make 11
  await expect(page.getByTestId('cart-error')).toContainText('Maximum 10');
  await page.goto('/cart');
  await expect(page.getByTestId('qty-inc')).toBeDisabled();
});

test('TC-CART-10: cart is stored on the server and survives logout/login', async ({ page, request }) => {
  const p = await getProduct(request, 'Cotton T-Shirt');
  await apiAddToCart(request, user, p._id, 2);
  await loginViaUI(page, user);
  await expect(page.getByTestId('cart-count')).toHaveText('2');
  await page.getByTestId('logout-btn').click();
  await loginViaUI(page, user);
  await expect(page.getByTestId('cart-count')).toHaveText('2');
});

test('TC-CART-11: carts are private - another user starts with an empty cart', async ({ page, request }) => {
  const p = await getProduct(request, 'Cotton T-Shirt');
  await apiAddToCart(request, user, p._id, 2);
  const other = await apiRegister(request);
  await setSession(page, other);
  await page.goto('/cart');
  await expect(page.getByTestId('cart-empty')).toBeVisible();
});

test('TC-CART-12: when an admin deletes a product it disappears from carts', async ({ page, request }) => {
  const p = await getProduct(request, 'Cotton T-Shirt');
  await apiAddToCart(request, user, p._id, 1);
  const admin = await (await request.post(`${API}/auth/login`, { data: { email: 'admin@shopease.com', password: 'Admin@123' } })).json();
  const del = await request.delete(`${API}/products/${p._id}`, { headers: auth({ token: admin.token }) });
  expect(del.ok()).toBeTruthy();
  await setSession(page, user);
  await page.goto('/cart');
  await expect(page.getByTestId('cart-empty')).toBeVisible();
});

// ---- added after mutation analysis (mutant M13 survived: the product page blocks an 11th unit in the browser,
// so the server's own limit was never reached by TC-CART-09) ----
test('TC-CART-13: the server refuses an 11th unit added in a second request (bypassing the product page)', async ({ request }) => {
  const p = await getProduct(request, 'Cotton T-Shirt');
  expect((await request.post(`${API}/cart/items`, { headers: auth(user), data: { productId: p._id, qty: 6 } })).status()).toBe(201);
  const over = await request.post(`${API}/cart/items`, { headers: auth(user), data: { productId: p._id, qty: 5 } }); // 6 + 5 = 11
  expect(over.status()).toBe(400);
  expect((await over.json()).error).toContain('Maximum 10');
  expect((await request.post(`${API}/cart/items`, { headers: auth(user), data: { productId: p._id, qty: 4 } })).status()).toBe(201); // 6 + 4 = 10
  expect((await (await request.get(`${API}/cart`, { headers: auth(user) })).json()).count).toBe(10);
});

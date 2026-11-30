// Requirement area (PDF): negative and edge cases generated with CLIENT-SIDE techniques -
//   A) SESSION-DATA based : manipulate localStorage (token / user) to simulate missing, expired,
//                           corrupt, forged and privilege-escalated sessions.
//   B) BYPASS             : skip the UI's validation and call the API directly with illegal data,
//                           proving the server does not trust the client.
//   C) NETWORK FAILURE    : abort / fail / delay requests with page.route().
import { test, expect } from '../fixtures.js';
import {
  resetDb, apiRegister, apiLogin, setSession, buy, getProduct, apiAddToCart, forgeToken, ADMIN, ADDRESS, VALID_CARD, API, auth,
  fillCheckout,
} from '../helpers.js';

test.beforeEach(async ({ request }) => { await resetDb(request); });

// ============================================================
// A) SESSION-DATA BASED
// ============================================================
test.describe('A. Session data (unauthorized access)', () => {
  const protectedRoutes = ['/cart', '/checkout', '/orders', '/profile', '/admin'];
  for (const [i, route] of protectedRoutes.entries()) {
    test(`TC-NEG-S${String(i + 1).padStart(2, '0')}: guest visiting ${route} is redirected to login`, async ({ page }) => {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    });
  }

  test('TC-NEG-S06: a normal user opening /admin sees 403 and no admin data', async ({ page, request }) => {
    await setSession(page, await apiRegister(request));
    await page.goto('/admin');
    await expect(page.getByTestId('forbidden')).toBeVisible();
    await expect(page.getByTestId('nav-admin')).toHaveCount(0);
  });

  test('TC-NEG-S07: tampering localStorage role to "admin" shows the admin UI but the server still refuses', async ({ page, request }) => {
    const u = await apiRegister(request);
    await setSession(page, u);
    await page.evaluate(() => {
      const user = JSON.parse(localStorage.getItem('user'));
      localStorage.setItem('user', JSON.stringify({ ...user, role: 'admin' }));
    });
    await page.goto('/admin');
    await expect(page.getByTestId('tab-orders')).toBeVisible(); // client-side guard bypassed...
    await page.getByTestId('tab-orders').click();
    await expect(page.getByTestId('admin-error')).toHaveText('Admin access required'); // ...server enforces 403
    await expect(page.getByTestId('admin-order-row')).toHaveCount(0);
  });

  test('TC-NEG-S08: corrupt token -> 401 -> session cleared and redirected with "expired" message', async ({ page, request }) => {
    const u = await apiRegister(request);
    await setSession(page, { ...u, token: 'garbage.token.value' });
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/login\?expired=1/);
    await expect(page.getByTestId('form-error')).toContainText('Session expired');
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });

  test('TC-NEG-S09: expired (but correctly signed) token is rejected', async ({ page, request }) => {
    const u = await apiRegister(request);
    const expired = forgeToken({ id: u.user.id, expiresInSeconds: -60 });
    await setSession(page, { ...u, token: expired });
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/login\?expired=1/);
  });

  test('TC-NEG-S10: token signed with the wrong secret and role=admin is rejected (forgery)', async ({ request }) => {
    const u = await apiRegister(request);
    const forged = forgeToken({ id: u.user.id, role: 'admin', secret: 'not-the-secret' });
    const r = await request.get(`${API}/admin/stats`, { headers: { Authorization: `Bearer ${forged}` } });
    expect(r.status()).toBe(401);
  });

  test('TC-NEG-S11: removing the token mid-session blocks the next protected navigation', async ({ page, request }) => {
    await setSession(page, await apiRegister(request));
    await page.goto('/orders');
    await expect(page.getByTestId('no-orders')).toBeVisible();
    await page.evaluate(() => localStorage.removeItem('token'));
    await page.goto('/cart');
    await expect(page).toHaveURL(/\/login/);
  });

  test('TC-NEG-S12: IDOR - a user cannot open another user\'s order (UI and API)', async ({ page, request }) => {
    const owner = await apiRegister(request);
    const intruder = await apiRegister(request);
    const order = await buy(request, owner, 'Clean Code');
    expect((await request.get(`${API}/orders/${order._id}`, { headers: auth(intruder) })).status()).toBe(403);
    await setSession(page, intruder);
    await page.goto(`/orders/${order._id}`);
    await expect(page.getByTestId('order-error')).toHaveText('Forbidden');
  });

  test('TC-NEG-S13: IDOR - a user cannot cancel another user\'s order', async ({ request }) => {
    const owner = await apiRegister(request);
    const intruder = await apiRegister(request);
    const order = await buy(request, owner, 'Clean Code');
    expect((await request.post(`${API}/orders/${order._id}/cancel`, { headers: auth(intruder) })).status()).toBe(403);
  });

  test('TC-NEG-S14: a deleted user\'s still-valid token no longer works', async ({ request }) => {
    const u = await apiRegister(request);
    // reset removes non-admin users; the token itself is still cryptographically valid
    await resetDb(request);
    const r = await request.get(`${API}/auth/me`, { headers: auth(u) });
    expect(r.status()).toBe(401);
  });
});

// ============================================================
// B) BYPASS (direct API calls skipping client-side validation)
// ============================================================
test.describe('B. Bypass client-side validation', () => {
  test('TC-NEG-B01: weak password / bad email accepted by UI rules are still rejected by the server', async ({ request }) => {
    for (const data of [
      { name: 'Valid Name', email: 'x@y.com', password: 'short1' },
      { name: 'Valid Name', email: 'not-an-email', password: 'Passw0rd1' },
      { name: 'V', email: 'x@y.com', password: 'Passw0rd1' },
      { email: 'x@y.com', password: 'Passw0rd1' },
    ]) {
      expect((await request.post(`${API}/auth/register`, { data })).status()).toBe(400);
    }
  });

  test('TC-NEG-B02: NoSQL-injection style login payload is rejected', async ({ request }) => {
    const r = await request.post(`${API}/auth/login`, { data: { email: { $gt: '' }, password: { $gt: '' } } });
    expect(r.status()).toBe(400);
  });

  test('TC-NEG-B03: cart quantity edge values are rejected server-side (0, 11, 1.5, "2", -1)', async ({ request }) => {
    const u = await apiRegister(request);
    const p = await getProduct(request, 'Cotton T-Shirt');
    for (const qty of [0, 11, 1.5, '2', -1]) {
      const r = await request.post(`${API}/cart/items`, { headers: auth(u), data: { productId: p._id, qty } });
      expect(r.status(), `qty=${JSON.stringify(qty)}`).toBe(400);
    }
  });

  test('TC-NEG-B04: invalid or unknown ids give 400 / 404, not 500', async ({ request }) => {
    const u = await apiRegister(request);
    expect((await request.get(`${API}/products/not-an-id`)).status()).toBe(400);
    expect((await request.get(`${API}/products/000000000000000000000000`)).status()).toBe(404);
    expect((await request.get(`${API}/orders/000000000000000000000000`, { headers: auth(u) })).status()).toBe(404);
    expect((await request.post(`${API}/cart/items`, { headers: auth(u), data: { productId: 'zzz' } })).status()).toBe(400);
  });

  test('TC-NEG-B05: a normal user cannot create, edit or delete products (403)', async ({ request }) => {
    const u = await apiRegister(request);
    const p = await getProduct(request, 'Clean Code');
    const body = { name: 'Hacked Item', price: 1, stock: 1, category: 'Home' };
    expect((await request.post(`${API}/products`, { headers: auth(u), data: body })).status()).toBe(403);
    expect((await request.put(`${API}/products/${p._id}`, { headers: auth(u), data: { price: 0.01 } })).status()).toBe(403);
    expect((await request.delete(`${API}/products/${p._id}`, { headers: auth(u) })).status()).toBe(403);
    expect((await getProduct(request, 'Clean Code')).price).toBe(34.99);
  });

  test('TC-NEG-B06: unauthenticated calls to protected endpoints return 401', async ({ request }) => {
    for (const [method, path] of [['get', '/cart'], ['get', '/orders'], ['post', '/orders'], ['get', '/auth/me'], ['get', '/admin/stats']]) {
      expect((await request[method](`${API}${path}`)).status(), `${method} ${path}`).toBe(401);
    }
  });

  test('TC-NEG-B07: admin product API validation (price, stock, category, name)', async ({ request }) => {
    const admin = await apiLogin(request, ADMIN);
    const ok = { name: 'Valid Item', price: 10, stock: 1, category: 'Home' };
    for (const patch of [{ price: -5 }, { price: 0 }, { price: '10' }, { stock: 1.5 }, { stock: -1 }, { category: 'Toys' }, { name: 'ab' }]) {
      const r = await request.post(`${API}/products`, { headers: auth(admin), data: { ...ok, ...patch } });
      expect(r.status(), JSON.stringify(patch)).toBe(400);
    }
  });

  test('TC-NEG-B08: price/total sent by the client are ignored - the server prices from the database', async ({ request }) => {
    const u = await apiRegister(request);
    const p = await getProduct(request, 'Clean Code');
    await apiAddToCart(request, u, p._id, 1);
    const r = await request.post(`${API}/orders`, {
      headers: auth(u),
      data: {
        shippingAddress: ADDRESS, paymentMethod: 'card', card: VALID_CARD,
        items: [{ product: p._id, price: 0.01, qty: 1 }], total: 0.01, subtotal: 0.01,
      },
    });
    expect(r.status()).toBe(201);
    expect((await r.json()).order.subtotal).toBe(34.99);
  });

  test('TC-NEG-B09: checkout API validation (address, phone, zip, card, payment method)', async ({ request }) => {
    const u = await apiRegister(request);
    await apiAddToCart(request, u, (await getProduct(request, 'Clean Code'))._id, 1);
    const base = { shippingAddress: ADDRESS, paymentMethod: 'card', card: VALID_CARD };
    const cases = [
      { ...base, shippingAddress: { ...ADDRESS, zip: 'abc' } },
      { ...base, shippingAddress: { ...ADDRESS, phone: '123' } },
      { ...base, shippingAddress: {} },
      { ...base, card: { ...VALID_CARD, number: '1234' } },
      { ...base, card: { ...VALID_CARD, expiry: '13/30' } },
      { ...base, card: { ...VALID_CARD, cvv: '12345' } },
      { ...base, paymentMethod: 'bitcoin' },
    ];
    for (const data of cases) expect((await request.post(`${API}/orders`, { headers: auth(u), data })).status()).toBe(400);
  });

  test('TC-NEG-B10: review API validation (rating range, comment length, purchase required)', async ({ request }) => {
    const u = await apiRegister(request);
    const p = await getProduct(request, 'Clean Code');
    const post = (data) => request.post(`${API}/products/${p._id}/reviews`, { headers: auth(u), data });
    expect((await post({ rating: 6 })).status()).toBe(400);
    expect((await post({ rating: 0 })).status()).toBe(400);
    expect((await post({ rating: 3.5 })).status()).toBe(400);
    expect((await post({ rating: 5, comment: 'x'.repeat(501) })).status()).toBe(400);
    expect((await post({ rating: 5 })).status()).toBe(403); // valid rating but never purchased
  });

  test('TC-NEG-B11: list query edge values - bad price filter 400, huge limit capped, page 0 treated as 1', async ({ request }) => {
    expect((await request.get(`${API}/products?minPrice=abc`)).status()).toBe(400);
    const big = await (await request.get(`${API}/products?limit=1000`)).json();
    expect(big.products.length).toBeLessThanOrEqual(50);
    const p0 = await (await request.get(`${API}/products?page=0`)).json();
    expect(p0.page).toBe(1);
  });

  test('TC-NEG-B12: malformed JSON body returns a client error, not a crash', async ({ request }) => {
    const r = await request.post(`${API}/auth/login`, { headers: { 'Content-Type': 'application/json' }, data: '{"email": ' });
    expect(r.status()).toBe(400);
  });

  // added after mutation analysis (mutant M25 survived: TC-NEG-B01 only sent a password that was also too short)
  test('TC-NEG-B13: each password rule is enforced by the server on its own (no digit, no letter, 7 chars)', async ({ request }) => {
    const reg = (password) => request.post(`${API}/auth/register`, { data: { name: 'Rule Tester', email: `rule${Date.now()}${Math.random().toString(36).slice(2, 6)}@test.com`, password } });
    for (const weak of ['abcdefgh', '12345678', 'abc1234']) {
      expect((await reg(weak)).status(), `"${weak}" must be refused`).toBe(400);
    }
    expect((await reg('abcdefg1')).status()).toBe(201); // 8 chars, letter + digit: accepted
    const u = await apiRegister(request);
    const change = await request.put(`${API}/auth/profile`, { headers: auth(u), data: { currentPassword: u.password, newPassword: 'abcdefgh' } });
    expect(change.status()).toBe(400);
  });
});

// ============================================================
// C) NETWORK FAILURES
// ============================================================
test.describe('C. Network failures', () => {
  test('TC-NEG-N01: product list request aborted -> error + Retry recovers', async ({ page }) => {
    await page.route('**/api/products**', (r) => r.abort());
    await page.goto('/');
    await expect(page.getByTestId('list-error')).toContainText('Network error');
    await page.unroute('**/api/products**');
    await page.getByTestId('retry-btn').click();
    await expect(page.getByTestId('product-card').first()).toBeVisible();
    await expect(page.getByTestId('list-error')).toHaveCount(0);
  });

  test('TC-NEG-N02: server error 500 on product list shows the error message', async ({ page }) => {
    await page.route('**/api/products**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Internal server error' }) }));
    await page.goto('/');
    await expect(page.getByTestId('list-error')).toContainText('Internal server error');
  });

  test('TC-NEG-N03: login request aborted shows a network error and keeps the user on the form', async ({ page, request }) => {
    const u = await apiRegister(request);
    await page.route('**/api/auth/login', (r) => r.abort());
    await page.goto('/login');
    await page.getByTestId('login-email').fill(u.email);
    await page.getByTestId('login-password').fill(u.password);
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('form-error')).toContainText('Network error');
    await expect(page.getByTestId('login-submit')).toBeEnabled();
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });

  test('TC-NEG-N04: registration request aborted shows a network error and creates no account', async ({ page }) => {
    await page.route('**/api/auth/register', (r) => r.abort());
    await page.goto('/register');
    await page.getByTestId('reg-name').fill('Net Fail');
    await page.getByTestId('reg-email').fill('netfail@test.com');
    await page.getByTestId('reg-password').fill('Passw0rd1');
    await page.getByTestId('reg-confirm').fill('Passw0rd1');
    await page.getByTestId('reg-submit').click();
    await expect(page.getByTestId('form-error')).toContainText('Network error');
    await page.unroute('**/api/auth/register');
  });

  test('TC-NEG-N05: order placement fails mid-checkout -> error shown, no order created, cart intact, retry succeeds', async ({ page, request }) => {
    const u = await apiRegister(request);
    await apiAddToCart(request, u, (await getProduct(request, 'Clean Code'))._id, 1);
    await setSession(page, u);
    await page.goto('/checkout');
    await fillCheckout(page);
    await page.route('**/api/orders', (r) => (r.request().method() === 'POST' ? r.abort() : r.continue()));
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('checkout-error')).toContainText('Network error');
    await expect(page.getByTestId('place-order')).toBeEnabled();
    expect((await (await request.get(`${API}/orders`, { headers: auth(u) })).json()).orders).toHaveLength(0);
    expect((await (await request.get(`${API}/cart`, { headers: auth(u) })).json()).count).toBe(1);
    await page.unroute('**/api/orders');
    await page.getByTestId('place-order').click(); // user retries
    await expect(page.getByTestId('order-success')).toBeVisible();
  });

  test('TC-NEG-N06: cart page request aborted shows an error with Retry', async ({ page, request }) => {
    const u = await apiRegister(request);
    await setSession(page, u);
    await page.route('**/api/cart', (r) => r.abort());
    await page.goto('/cart');
    await expect(page.getByTestId('cart-error')).toContainText('Network error');
    await page.unroute('**/api/cart');
    await page.getByTestId('retry-btn').click();
    await expect(page.getByTestId('cart-empty')).toBeVisible();
  });

  test('TC-NEG-N07: add-to-cart request aborted shows an error and the cart badge is unchanged', async ({ page, request }) => {
    const u = await apiRegister(request);
    await setSession(page, u);
    await page.goto('/');
    await page.getByTestId('search').fill('Clean Code');
    await page.getByTestId('product-card').first().click();
    await page.route('**/api/cart/items', (r) => r.abort());
    await page.getByTestId('add-to-cart').click();
    await expect(page.getByTestId('cart-error')).toContainText('Network error');
    await expect(page.getByTestId('cart-count')).toHaveText('0');
  });

  test('TC-NEG-N08: slow network - loading indicator is shown, then the data appears', async ({ page }) => {
    await page.route('**/api/products**', async (r) => { await new Promise((res) => setTimeout(res, 1500)); await r.continue(); });
    await page.goto('/');
    await expect(page.getByTestId('loading')).toBeVisible();
    await expect(page.getByTestId('product-card').first()).toBeVisible({ timeout: 10_000 });
  });

  test('TC-NEG-N09: order list server error 500 shows error and Retry', async ({ page, request }) => {
    const u = await apiRegister(request);
    await setSession(page, u);
    await page.route('**/api/orders', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Internal server error' }) }));
    await page.goto('/orders');
    await expect(page.getByTestId('orders-error')).toContainText('Internal server error');
    await page.unroute('**/api/orders');
    await page.getByTestId('retry-btn').click();
    await expect(page.getByTestId('no-orders')).toBeVisible();
  });

  test('TC-NEG-N10: offline mode (browser context offline) shows a network error', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.getByTestId('product-card').first()).toBeVisible();
    await context.setOffline(true);
    await page.getByTestId('search').fill('Clean');
    await expect(page.getByTestId('list-error')).toContainText('Network error');
    await context.setOffline(false);
    await page.getByTestId('retry-btn').click();
    await expect(page.getByTestId('product-card')).toHaveCount(1);
  });
});

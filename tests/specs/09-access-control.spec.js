// Requirement area: access control (who may do what) and session replay (re-using captured tokens / requests).
// Techniques:
//  - Access-control matrix: every API endpoint x every role (guest, owner, other customer, admin), expected
//    status derived from the requirements, not from the code.
//  - Page-access matrix through the UI for guest / customer / admin.
//  - Privilege escalation: mass assignment of server-controlled fields (role, status, rating).
//  - Sensitive data exposure: password hashes must never leave the server.
//  - Session replay: a captured token must stop working after logout / password change; a captured
//    state-changing request replayed later must not change data a second time.
import { test, expect } from '../fixtures.js';
import {
  resetDb, apiRegister, apiLogin, setSession, buy, getProduct, apiAddToCart, loginViaUI, fillCheckout,
  ADMIN, API, auth,
} from '../helpers.js';

test.beforeEach(async ({ request }) => { await resetDb(request); });

// ------------------------------------------------------------------------------------------------
// A. API access-control matrix
// ------------------------------------------------------------------------------------------------
/** Users and records the matrix runs against. `owner` owns orderA / orderB and bought Clean Code. */
async function world(request) {
  const owner = await apiRegister(request, { name: 'Owner' });
  const other = await apiRegister(request, { name: 'Other' });
  const admin = await apiLogin(request, ADMIN);
  const orderA = await buy(request, owner, 'Clean Code', 1);
  const orderB = await buy(request, owner, 'Ceramic Coffee Mug', 1);
  const book = await getProduct(request, 'Clean Code');
  const lamp = await getProduct(request, 'LED Desk Lamp');
  return { owner, other, admin, orderA, orderB, book, lamp };
}

// Roles are exercised in this order so that state-changing calls by the legitimate role come last.
const ROLE_ORDER = ['guest', 'other', 'admin', 'owner'];
let n = 0;
const MATRIX = [
  // [id, title, method, path(w), body(w), expected status per role]
  ['TC-AC-01', 'GET /products - catalogue is public', 'GET', () => '/products', null, { guest: 200, other: 200, admin: 200, owner: 200 }],
  ['TC-AC-02', 'GET /products/:id - product detail is public', 'GET', (w) => `/products/${w.book._id}`, null, { guest: 200, other: 200, admin: 200, owner: 200 }],
  ['TC-AC-03', 'GET /products/:id/reviews - reviews are public', 'GET', (w) => `/products/${w.book._id}/reviews`, null, { guest: 200, other: 200, admin: 200, owner: 200 }],
  ['TC-AC-04', 'POST /products - only admin can create products', 'POST', () => '/products', () => ({ name: `AC Product ${n++}`, price: 5, stock: 1, category: 'Home' }), { guest: 401, other: 403, admin: 201, owner: 403 }],
  ['TC-AC-05', 'PUT /products/:id - only admin can edit products', 'PUT', (w) => `/products/${w.book._id}`, () => ({ stock: 60 }), { guest: 401, other: 403, admin: 200, owner: 403 }],
  ['TC-AC-06', 'DELETE /products/:id - only admin can delete products', 'DELETE', (w) => `/products/${w.lamp._id}`, null, { guest: 401, other: 403, owner: 403, admin: 200 }],
  ['TC-AC-07', 'GET /auth/me - any logged-in user, not guests', 'GET', () => '/auth/me', null, { guest: 401, other: 200, admin: 200, owner: 200 }],
  ['TC-AC-08', 'PUT /auth/profile - any logged-in user, not guests', 'PUT', () => '/auth/profile', () => ({ phone: '9999999999' }), { guest: 401, other: 200, admin: 200, owner: 200 }],
  ['TC-AC-09', 'GET /cart - any logged-in user, not guests', 'GET', () => '/cart', null, { guest: 401, other: 200, admin: 200, owner: 200 }],
  ['TC-AC-10', 'POST /cart/items - any logged-in user, not guests', 'POST', () => '/cart/items', (w) => ({ productId: w.book._id, qty: 1 }), { guest: 401, other: 201, admin: 201, owner: 201 }],
  ['TC-AC-11', 'GET /orders - any logged-in user (own orders only)', 'GET', () => '/orders', null, { guest: 401, other: 200, admin: 200, owner: 200 }],
  ['TC-AC-12', 'GET /orders/:id - owner and admin only', 'GET', (w) => `/orders/${w.orderA._id}`, null, { guest: 401, other: 403, admin: 200, owner: 200 }],
  ['TC-AC-13', 'POST /orders/:id/cancel - owner only', 'POST', (w) => `/orders/${w.orderA._id}/cancel`, null, { guest: 401, other: 403, admin: 403, owner: 200 }],
  ['TC-AC-14', 'POST /products/:id/reviews - only a customer who bought it', 'POST', (w) => `/products/${w.book._id}/reviews`, () => ({ rating: 4, comment: 'ok' }), { guest: 401, other: 403, admin: 403, owner: 201 }],
  ['TC-AC-15', 'GET /admin/stats - admin only', 'GET', () => '/admin/stats', null, { guest: 401, other: 403, admin: 200, owner: 403 }],
  ['TC-AC-16', 'GET /admin/orders - admin only', 'GET', () => '/admin/orders', null, { guest: 401, other: 403, admin: 200, owner: 403 }],
  ['TC-AC-17', 'GET /admin/users - admin only', 'GET', () => '/admin/users', null, { guest: 401, other: 403, admin: 200, owner: 403 }],
  ['TC-AC-18', 'PUT /admin/orders/:id/status - admin only', 'PUT', (w) => `/admin/orders/${w.orderB._id}/status`, () => ({ status: 'shipped' }), { guest: 401, other: 403, owner: 403, admin: 200 }],
];

test.describe('A. API access-control matrix (endpoint x role)', () => {
  for (const [id, title, method, pathOf, bodyOf, expected] of MATRIX) {
    test(`${id}: ${title}`, async ({ request }) => {
      const w = await world(request);
      const order = Object.keys(expected).sort((a, b) => ROLE_ORDER.indexOf(a) - ROLE_ORDER.indexOf(b));
      const actual = {};
      for (const role of order) {
        const headers = role === 'guest' ? {} : auth(w[role]);
        const r = await request.fetch(`${API}${pathOf(w)}`, { method, headers, data: bodyOf ? bodyOf(w) : undefined });
        actual[role] = r.status();
      }
      expect(actual, `${method} ${pathOf(w)}`).toEqual(Object.fromEntries(order.map((k) => [k, expected[k]])));
    });
  }
});

// ------------------------------------------------------------------------------------------------
// B. Page-access matrix through the UI
// ------------------------------------------------------------------------------------------------
const PAGES = ['/cart', '/checkout', '/orders', '/profile', '/admin'];
const pageOutcome = async (page) => {
  await page.waitForLoadState('networkidle');
  if (/\/login/.test(page.url())) return 'login';
  if (await page.getByTestId('forbidden').isVisible()) return '403';
  return 'page';
};

test.describe('B. Page-access matrix (UI)', () => {
  test('TC-AC-19: guest is sent to login from every protected page', async ({ page }) => {
    const seen = {};
    for (const p of PAGES) { await page.goto(p); seen[p] = await pageOutcome(page); }
    expect(seen).toEqual({ '/cart': 'login', '/checkout': 'login', '/orders': 'login', '/profile': 'login', '/admin': 'login' });
  });

  test('TC-AC-20: customer can open customer pages but gets 403 on /admin', async ({ page, request }) => {
    await setSession(page, await apiRegister(request));
    const seen = {};
    for (const p of PAGES) { await page.goto(p); seen[p] = await pageOutcome(page); }
    expect(seen).toEqual({ '/cart': 'page', '/checkout': 'page', '/orders': 'page', '/profile': 'page', '/admin': '403' });
    await expect(page.getByTestId('nav-admin')).toHaveCount(0); // no admin link for customers
  });

  test('TC-AC-21: admin can open every page, including /admin', async ({ page, request }) => {
    await setSession(page, await apiLogin(request, ADMIN));
    const seen = {};
    for (const p of PAGES) { await page.goto(p); seen[p] = await pageOutcome(page); }
    expect(seen).toEqual({ '/cart': 'page', '/checkout': 'page', '/orders': 'page', '/profile': 'page', '/admin': 'page' });
    await expect(page.getByTestId('stats')).toBeVisible();
  });
});

// ------------------------------------------------------------------------------------------------
// C. Privilege escalation and data exposure
// ------------------------------------------------------------------------------------------------
test.describe('C. Privilege escalation and data exposure', () => {
  test('TC-AC-22: role cannot be set by the client at registration or in the profile', async ({ request }) => {
    const r = await request.post(`${API}/auth/register`, { data: { name: 'Mallory', email: `mallory${Date.now()}@test.com`, password: 'Passw0rd1', role: 'admin' } });
    expect(r.status()).toBe(201);
    const m = await r.json();
    expect(m.user.role).toBe('user');
    await request.put(`${API}/auth/profile`, { headers: auth(m), data: { role: 'admin', name: 'Mallory' } });
    const me = await (await request.get(`${API}/auth/me`, { headers: auth(m) })).json();
    expect(me.user.role).toBe('user');
    // a fresh login still yields a customer token
    const again = await apiLogin(request, { email: m.user.email, password: 'Passw0rd1' });
    expect((await request.get(`${API}/admin/stats`, { headers: auth(again) })).status()).toBe(403);
  });

  test('TC-AC-23: server-controlled fields (order status, totals, rating) cannot be set by the client', async ({ request }) => {
    const u = await apiRegister(request);
    const p = await getProduct(request, 'Clean Code');
    await apiAddToCart(request, u, p._id, 1);
    const r = await request.post(`${API}/orders`, {
      headers: auth(u),
      data: { shippingAddress: { fullName: 'A B', street: '12 Main Street', city: 'Pune', zip: '411001', phone: '9876543210' },
        paymentMethod: 'cod', status: 'delivered', total: 1, discount: 999, user: '000000000000000000000000' },
    });
    expect(r.status()).toBe(201);
    const { order } = await r.json();
    expect(order.status).toBe('placed');
    expect(order.discount).toBe(0);
    expect(order.total).toBeGreaterThan(30);
    expect(order.user).toBe(u.user.id);
    const admin = await apiLogin(request, ADMIN);
    const created = await (await request.post(`${API}/products`, { headers: auth(admin), data: { name: 'Fake Rated', price: 5, stock: 1, category: 'Home', rating: 5, reviewCount: 999 } })).json();
    expect(created.product.rating).toBe(0);
    expect(created.product.reviewCount).toBe(0);
  });

  test('TC-AC-24: password hashes never appear in any API response', async ({ request }) => {
    const u = await apiRegister(request);
    const admin = await apiLogin(request, ADMIN);
    const bodies = [
      await (await request.post(`${API}/auth/login`, { data: { email: u.email, password: u.password } })).text(),
      await (await request.get(`${API}/auth/me`, { headers: auth(u) })).text(),
      await (await request.put(`${API}/auth/profile`, { headers: auth(u), data: { name: 'Renamed' } })).text(),
      await (await request.get(`${API}/admin/users`, { headers: auth(admin) })).text(),
      await (await request.get(`${API}/admin/orders`, { headers: auth(admin) })).text(),
    ];
    for (const b of bodies) {
      expect(b).not.toMatch(/"password"/);
      expect(b).not.toMatch(/\$2[aby]\$\d\d\$/); // bcrypt hash prefix
    }
  });
});

// ------------------------------------------------------------------------------------------------
// D. Session replay
// ------------------------------------------------------------------------------------------------
test.describe('D. Session replay', () => {
  test('TC-SR-01: a token captured before logout is rejected after logout', async ({ page, request }) => {
    const u = await apiRegister(request);
    await loginViaUI(page, u);
    await expect(page.getByTestId('logout-btn')).toBeVisible();
    const captured = await page.evaluate(() => localStorage.getItem('token'));
    await page.getByTestId('logout-btn').click();
    await expect(page.getByTestId('nav-login')).toBeVisible();
    const replay = await request.get(`${API}/orders`, { headers: { Authorization: `Bearer ${captured}` } });
    expect(replay.status(), 'replayed token after logout').toBe(401);
  });

  test('TC-SR-02: a session copied to another browser stops working when the victim logs out', async ({ page, browser, request }) => {
    const u = await apiRegister(request);
    await buy(request, u, 'Clean Code', 1);
    await loginViaUI(page, u);
    await expect(page.getByTestId('logout-btn')).toBeVisible();
    const stolen = await page.context().storageState(); // what an attacker would copy (localStorage)
    const attacker = await browser.newContext({ storageState: stolen });
    const ap = await attacker.newPage();
    await ap.goto('/orders');
    await expect(ap.getByTestId('order-row')).toHaveCount(1); // replay works while the victim is logged in
    await page.getByTestId('logout-btn').click(); // victim logs out
    await expect(page.getByTestId('nav-login')).toBeVisible();
    await ap.reload();
    await expect(ap, 'attacker must be sent to login after the victim logs out').toHaveURL(/\/login/);
    await attacker.close();
  });

  test('TC-SR-03: a token issued before a password change is rejected afterwards', async ({ request }) => {
    const u = await apiRegister(request);
    const old = u.token;
    const r = await request.put(`${API}/auth/profile`, { headers: auth(u), data: { currentPassword: u.password, newPassword: 'NewPassw0rd9' } });
    expect(r.status()).toBe(200);
    const replay = await request.get(`${API}/orders`, { headers: { Authorization: `Bearer ${old}` } });
    expect(replay.status(), 'old token after password change').toBe(401);
  });

  test('TC-SR-04: a captured login request stops working after the password is changed', async ({ page, request }) => {
    const u = await apiRegister(request);
    const loginReq = page.waitForRequest((r) => r.url().endsWith('/api/auth/login') && r.method() === 'POST');
    await loginViaUI(page, u);
    const captured = await loginReq;
    await request.put(`${API}/auth/profile`, { headers: auth(u), data: { currentPassword: u.password, newPassword: 'NewPassw0rd9' } });
    const replay = await request.fetch(captured.url(), { method: 'POST', headers: { 'content-type': 'application/json' }, data: captured.postData() });
    expect(replay.status()).toBe(401);
  });

  test('TC-SR-05: replaying a captured checkout request does not create a second order', async ({ page, request }) => {
    const u = await apiRegister(request);
    await apiAddToCart(request, u, (await getProduct(request, 'Smart Watch'))._id, 1);
    await setSession(page, u);
    await page.goto('/checkout');
    await fillCheckout(page);
    const orderReq = page.waitForRequest((r) => r.url().endsWith('/api/orders') && r.method() === 'POST');
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId('order-success')).toBeVisible();
    const captured = await orderReq;
    const replay = await request.fetch(captured.url(), { method: 'POST', headers: captured.headers(), data: captured.postData() });
    expect(replay.status()).toBe(400); // cart is already empty
    expect((await (await request.get(`${API}/orders`, { headers: auth(u) })).json()).orders).toHaveLength(1);
    expect((await getProduct(request, 'Smart Watch')).stock).toBe(7); // decremented once
  });

  test('TC-SR-06: replaying a captured cancel request does not restore stock twice', async ({ page, request }) => {
    const u = await apiRegister(request);
    const order = await buy(request, u, 'Smart Watch', 2);
    await setSession(page, u);
    await page.goto(`/orders/${order._id}`);
    page.once('dialog', (d) => d.accept());
    const cancelReq = page.waitForRequest((r) => r.url().endsWith('/cancel') && r.method() === 'POST');
    await page.getByTestId('cancel-order').click();
    await expect(page.getByTestId('order-status')).toHaveText('cancelled');
    const captured = await cancelReq;
    const replay = await request.fetch(captured.url(), { method: 'POST', headers: captured.headers() });
    expect(replay.status()).toBe(409);
    expect((await getProduct(request, 'Smart Watch')).stock).toBe(8);
  });

  test('TC-SR-07: replaying a captured review submission does not add a second review', async ({ page, request }) => {
    const u = await apiRegister(request);
    await buy(request, u, 'Clean Code', 1);
    const p = await getProduct(request, 'Clean Code');
    await setSession(page, u);
    await page.goto(`/products/${p._id}`);
    await page.getByTestId('review-rating').selectOption('5');
    await page.getByTestId('review-comment').fill('Great book');
    const reviewReq = page.waitForRequest((r) => r.url().endsWith('/reviews') && r.method() === 'POST');
    await page.getByTestId('review-submit').click();
    await expect(page.getByTestId('review-item')).toHaveCount(1);
    const captured = await reviewReq;
    const replay = await request.fetch(captured.url(), { method: 'POST', headers: captured.headers(), data: captured.postData() });
    expect(replay.status()).toBe(409);
    expect((await getProduct(request, 'Clean Code')).reviewCount).toBe(1);
  });

  test('TC-SR-08: replaying a captured admin status change does not apply it twice', async ({ page, request }) => {
    const u = await apiRegister(request);
    const order = await buy(request, u, 'Clean Code', 1);
    await setSession(page, await apiLogin(request, ADMIN));
    await page.goto('/admin');
    await page.getByTestId('tab-orders').click();
    const statusReq = page.waitForRequest((r) => r.url().endsWith('/status') && r.method() === 'PUT');
    await page.getByTestId('mark-shipped').click();
    await expect(page.getByTestId('admin-order-status')).toHaveText('shipped');
    const captured = await statusReq;
    const replay = await request.fetch(captured.url(), { method: 'PUT', headers: captured.headers(), data: captured.postData() });
    expect(replay.status()).toBe(409);
    const admin = await apiLogin(request, ADMIN);
    expect((await (await request.get(`${API}/orders/${order._id}`, { headers: auth(admin) })).json()).order.status).toBe('shipped');
  });
});

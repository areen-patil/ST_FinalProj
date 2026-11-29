// Requirement area: robustness - the server must never crash (HTTP 500) or corrupt data when it
// receives unexpected input or when requests arrive at the same moment.
// Techniques: error guessing (wrong data types), race-condition / concurrency testing,
// boundary analysis on a library limit (bcrypt 72 bytes), plus two CONTROL tests that should pass
// (atomic stock reservation, XSS escaping) to show the suite can tell good behaviour from bad.
import { test, expect } from '@playwright/test';
import {
  resetDb, apiRegister, apiLogin, setSession, getProduct, apiAddToCart, apiPlaceOrder, buy,
  uniqueEmail, ADMIN, ADDRESS, VALID_CARD, API, auth,
} from '../helpers.js';

test.beforeEach(async ({ request }) => { await resetDb(request); });

const statuses = (responses) => responses.map((r) => r.status()).sort();

// ---------------- concurrency ----------------
test.describe('Concurrency / race conditions', () => {
  test('TC-ROB-01: six simultaneous registrations with the same email -> exactly one account, no 500', async ({ request }) => {
    const email = uniqueEmail('race');
    const data = { name: 'Race User', email, password: 'Passw0rd1' };
    const rs = await Promise.all(Array.from({ length: 6 }, () => request.post(`${API}/auth/register`, { data })));
    expect(statuses(rs), `actual statuses: ${statuses(rs)}`).toEqual([201, 409, 409, 409, 409, 409]); // one winner, the rest cleanly refused
  });

  test('TC-ROB-02: the same cart submitted six times at the same moment creates only one order', async ({ request }) => {
    const u = await apiRegister(request);
    const p = await getProduct(request, 'Wireless Headphones');
    await apiAddToCart(request, u, p._id, 1);
    const rs = await Promise.all(Array.from({ length: 6 }, () => apiPlaceOrder(request, u)));
    const orders = (await (await request.get(`${API}/orders`, { headers: auth(u) })).json()).orders;
    expect(orders, `statuses: ${statuses(rs)}`).toHaveLength(1);
    expect((await getProduct(request, 'Wireless Headphones')).stock).toBe(24); // decremented once
  });

  test('TC-ROB-03: (control) two customers racing for the last units - stock never goes negative', async ({ request }) => {
    const a = await apiRegister(request);
    const b = await apiRegister(request);
    const p = await getProduct(request, 'Software Testing Basics'); // stock 3
    await apiAddToCart(request, a, p._id, 2);
    await apiAddToCart(request, b, p._id, 2);
    const rs = await Promise.all([apiPlaceOrder(request, a), apiPlaceOrder(request, b)]);
    expect(statuses(rs)).toEqual([201, 409]);
    expect((await getProduct(request, 'Software Testing Basics')).stock).toBe(1);
  });

  test('TC-ROB-04: simultaneous add-to-cart requests never produce a server error or exceed 10 units', async ({ request }) => {
    const u = await apiRegister(request);
    const p = await getProduct(request, 'Cotton T-Shirt');
    const rs = await Promise.all(Array.from({ length: 6 }, () =>
      request.post(`${API}/cart/items`, { headers: auth(u), data: { productId: p._id, qty: 3 } })));
    expect(rs.map((r) => r.status()).filter((s) => s >= 500), 'no 5xx allowed').toEqual([]);
    const cart = await (await request.get(`${API}/cart`, { headers: auth(u) })).json();
    expect(cart.count).toBeLessThanOrEqual(10);
  });

  test('TC-ROB-05: cancelling the same order six times at the same moment restores stock only once', async ({ request }) => {
    const u = await apiRegister(request);
    const order = await buy(request, u, 'Wireless Headphones', 2); // stock 25 -> 23
    const rs = await Promise.all(Array.from({ length: 6 }, () =>
      request.post(`${API}/orders/${order._id}/cancel`, { headers: auth(u) })));
    expect(statuses(rs)).toEqual([200, 409, 409, 409, 409, 409]);
    expect((await getProduct(request, 'Wireless Headphones')).stock).toBe(25); // not 27
  });
});

// ---------------- wrong data types / unexpected shapes ----------------
test.describe('Unexpected input types must give 400, never 500', () => {
  test('TC-ROB-06: checkout with a numeric full name / street', async ({ request }) => {
    const u = await apiRegister(request);
    await apiAddToCart(request, u, (await getProduct(request, 'Clean Code'))._id, 1);
    const r = await request.post(`${API}/orders`, {
      headers: auth(u),
      data: { shippingAddress: { ...ADDRESS, fullName: 12345, street: 67890 }, paymentMethod: 'card', card: VALID_CARD },
    });
    expect(r.status()).toBe(400);
  });

  test('TC-ROB-07: checkout with shippingAddress = null', async ({ request }) => {
    const u = await apiRegister(request);
    await apiAddToCart(request, u, (await getProduct(request, 'Clean Code'))._id, 1);
    const r = await request.post(`${API}/orders`, { headers: auth(u), data: { shippingAddress: null, paymentMethod: 'cod' } });
    expect(r.status()).toBe(400);
  });

  test('TC-ROB-08: product description sent as an object', async ({ request }) => {
    const admin = await apiLogin(request, ADMIN);
    const r = await request.post(`${API}/products`, {
      headers: auth(admin), data: { name: 'Odd Item', price: 10, stock: 1, category: 'Home', description: { a: 1 } },
    });
    expect(r.status()).toBe(400);
  });

  test('TC-ROB-09: product price below one cent (0.005)', async ({ request }) => {
    const admin = await apiLogin(request, ADMIN);
    const r = await request.post(`${API}/products`, { headers: auth(admin), data: { name: 'Cheap Item', price: 0.005, stock: 1, category: 'Home' } });
    expect(r.status()).toBe(400);
  });

  test('TC-ROB-10: review comment sent as an object', async ({ request }) => {
    const u = await apiRegister(request);
    const order = await buy(request, u, 'Clean Code', 1);
    const r = await request.post(`${API}/products/${order.items[0].product}/reviews`, { headers: auth(u), data: { rating: 5, comment: { x: 1 } } });
    expect(r.status()).toBe(400);
  });

  test('TC-ROB-11: profile address sent as an object', async ({ request }) => {
    const u = await apiRegister(request);
    const r = await request.put(`${API}/auth/profile`, { headers: auth(u), data: { address: { street: 'x' } } });
    expect(r.status()).toBe(400);
  });
});

// ---------------- security-minded boundary ----------------
test('TC-ROB-12: passwords longer than 72 bytes must not be silently truncated (bcrypt limit)', async ({ request }) => {
  const email = uniqueEmail('long');
  const base = 'Aa1' + 'x'.repeat(69); // exactly 72 chars
  const reg = await request.post(`${API}/auth/register`, { data: { name: 'Long Pass', email, password: base + 'ORIGINAL-TAIL' } });
  if (reg.status() === 400) return; // acceptable: server rejects over-long passwords
  const login = await request.post(`${API}/auth/login`, { data: { email, password: base + 'COMPLETELY-DIFFERENT-TAIL' } });
  expect(login.status(), 'a different password must not log in').toBe(401);
});

// ---------------- controls: these should PASS ----------------
test.describe('Controls (expected to pass)', () => {
  test('TC-ROB-13: product names with HTML/script are rendered as text, not executed (XSS)', async ({ page, request }) => {
    const admin = await apiLogin(request, ADMIN);
    const evil = '<img src=x onerror="window.__xss=1">';
    const r = await request.post(`${API}/products`, { headers: auth(admin), data: { name: evil, price: 5, stock: 3, category: 'Home' } });
    expect(r.status()).toBe(201);
    await page.goto('/');
    await page.getByTestId('search').fill('onerror');
    await expect(page.getByTestId('product-name')).toHaveText(evil);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test('TC-ROB-14: an order keeps the price paid even if the admin changes the product price later', async ({ page, request }) => {
    const u = await apiRegister(request);
    const order = await buy(request, u, 'Clean Code', 1); // 34.99
    const admin = await apiLogin(request, ADMIN);
    await request.put(`${API}/products/${order.items[0].product}`, { headers: auth(admin), data: { price: 99 } });
    await setSession(page, u);
    await page.goto(`/orders/${order._id}`);
    await expect(page.getByTestId('order-item')).toContainText('$34.99');
    await expect(page.getByTestId('order-total')).toHaveText(`$${order.total.toFixed(2)}`);
  });
});

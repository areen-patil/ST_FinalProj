import { expect } from '@playwright/test';
import crypto from 'node:crypto';

export const API = 'http://localhost:5001/api';
export const ADMIN = { email: 'admin@shopease.com', password: 'Admin@123' };
export const VALID_CARD = { number: '4242424242424242', expiry: '12/30', cvv: '123' };
export const DECLINED_CARD = { number: '4000000000000002', expiry: '12/30', cvv: '123' };
export const ADDRESS = { fullName: 'Test Buyer', street: '12 Main Street', city: 'Pune', zip: '411001', phone: '9876543210' };

let counter = 0;
export const uniqueEmail = (prefix = 'user') => `${prefix}${Date.now()}${counter++}@test.com`;
export const auth = (s) => ({ Authorization: `Bearer ${s.token}` });

// ---------- test-data / API helpers (fast setup that bypasses the UI) ----------
export async function resetDb(request) {
  const r = await request.post(`${API}/test/reset`);
  expect(r.ok(), 'test reset endpoint must be enabled (ENABLE_TEST_RESET=true)').toBeTruthy();
}

export async function apiRegister(request, o = {}) {
  const email = o.email || uniqueEmail();
  const password = o.password || 'Passw0rd1';
  const name = o.name || 'Test User';
  const r = await request.post(`${API}/auth/register`, { data: { name, email, password } });
  expect(r.status()).toBe(201);
  const b = await r.json();
  return { email, password, name, token: b.token, user: b.user };
}

export async function apiLogin(request, { email, password }) {
  const r = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(r.status()).toBe(200);
  const b = await r.json();
  return { email, password, token: b.token, user: b.user };
}

export async function getProduct(request, name) {
  const r = await request.get(`${API}/products?search=${encodeURIComponent(name)}&limit=50`);
  const { products } = await r.json();
  const p = products.find((x) => x.name === name);
  if (!p) throw new Error(`Seed product not found: ${name}`);
  return p;
}

export async function apiAddToCart(request, s, productId, qty = 1) {
  const r = await request.post(`${API}/cart/items`, { headers: auth(s), data: { productId, qty } });
  expect(r.status()).toBe(201);
}

export const apiPlaceOrder = (request, s, { method = 'card', card = VALID_CARD, coupon } = {}) =>
  request.post(`${API}/orders`, {
    headers: auth(s),
    data: { shippingAddress: ADDRESS, paymentMethod: method, card: method === 'card' ? card : undefined, coupon },
  });

/** Buy `qty` of a product through the API and return the created order. */
export async function buy(request, s, productName, qty = 1) {
  const p = await getProduct(request, productName);
  await apiAddToCart(request, s, p._id, qty);
  const r = await apiPlaceOrder(request, s);
  expect(r.status()).toBe(201);
  return (await r.json()).order;
}

// ---------- client-side session helpers (the "session data based" technique) ----------
/** Put a session straight into localStorage, skipping the login form. */
export async function setSession(page, s) {
  await page.goto('/login');
  await page.evaluate(([t, u]) => {
    localStorage.setItem('token', t);
    localStorage.setItem('user', JSON.stringify(u));
  }, [s.token, s.user]);
}

/** Build a JWT locally. Used to forge/expire tokens. The test server signs with 'test-secret'. */
export function forgeToken({ id, role = 'user', secret = 'test-secret', expiresInSeconds = 3600 }) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ id, role, iat: now, exp: now + expiresInSeconds })}`;
  return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
}

// ---------- UI helpers ----------
export async function loginViaUI(page, { email, password }) {
  await page.goto('/login');
  await page.getByTestId('login-email').fill(email);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
}

export async function fillCheckout(page, { address = ADDRESS, card = VALID_CARD, method = 'card' } = {}) {
  await page.getByTestId('co-fullName').fill(address.fullName);
  await page.getByTestId('co-street').fill(address.street);
  await page.getByTestId('co-city').fill(address.city);
  await page.getByTestId('co-zip').fill(address.zip);
  await page.getByTestId('co-phone').fill(address.phone);
  if (method === 'cod') {
    await page.getByTestId('pay-cod').check();
  } else {
    await page.getByTestId('pay-card').check();
    await page.getByTestId('co-number').fill(card.number);
    await page.getByTestId('co-expiry').fill(card.expiry);
    await page.getByTestId('co-cvv').fill(card.cvv);
  }
}

export const acceptNextDialog = (page) => page.once('dialog', (d) => d.accept());

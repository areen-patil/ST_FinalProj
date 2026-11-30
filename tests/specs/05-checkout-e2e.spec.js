// Requirement area: critical end-to-end workflow - browse -> cart -> checkout -> order -> cancel,
// with database side effects (stock, orders, cart) verified through the API.
// Pricing rules: coupon SAVE10 = 10% off; FLAT50 = $50 off if subtotal >= 200; shipping $10 if
// (subtotal - discount) < 100 else free; tax 5% of (subtotal - discount). Amounts rounded to cents.
import { test, expect } from '../fixtures.js';
import {
  resetDb, apiRegister, apiLogin, setSession, getProduct, apiAddToCart, apiPlaceOrder, buy, fillCheckout, acceptNextDialog, ADMIN,
  uniqueEmail, VALID_CARD, DECLINED_CARD, ADDRESS, API, auth,
} from '../helpers.js';

test.beforeEach(async ({ request }) => { await resetDb(request); });

async function checkoutWith(page, request, user, items) {
  for (const [name, qty] of items) await apiAddToCart(request, user, (await getProduct(request, name))._id, qty);
  await setSession(page, user);
  await page.goto('/checkout');
  await expect(page.getByTestId('place-order')).toBeVisible();
}
const stockOf = async (request, name) => (await getProduct(request, name)).stock;

test('TC-E2E-01: full purchase journey - register, search, add to cart, pay by card, view order', async ({ page, request }) => {
  // register through the UI
  await page.goto('/register');
  await page.getByTestId('reg-name').fill('Journey Jane');
  await page.getByTestId('reg-email').fill(uniqueEmail('jane'));
  await page.getByTestId('reg-password').fill('Passw0rd1');
  await page.getByTestId('reg-confirm').fill('Passw0rd1');
  await page.getByTestId('reg-submit').click();
  await expect(page.getByTestId('nav-user')).toHaveText('Journey Jane');
  // find the product
  await page.getByTestId('search').fill('Headphones');
  await page.getByTestId('product-card').first().click();
  await page.getByTestId('qty').fill('2');
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-count')).toHaveText('2');
  // checkout
  await page.getByTestId('nav-cart').click();
  await page.getByTestId('checkout-btn').click();
  await expect(page.getByTestId('sum-subtotal')).toHaveText('$159.98');
  await expect(page.getByTestId('sum-shipping')).toHaveText('$0.00'); // free shipping >= $100
  await expect(page.getByTestId('sum-tax')).toHaveText('$8.00');
  await expect(page.getByTestId('sum-total')).toHaveText('$167.98');
  await fillCheckout(page);
  await page.getByTestId('place-order').click();
  // order confirmation
  await expect(page).toHaveURL(/\/orders\/[a-f0-9]{24}\?placed=1/);
  await expect(page.getByTestId('order-success')).toBeVisible();
  await expect(page.getByTestId('order-total')).toHaveText('$167.98');
  await expect(page.getByTestId('order-status')).toHaveText('placed');
  // side effects: cart emptied, order listed, stock decremented
  await expect(page.getByTestId('cart-count')).toHaveText('0');
  await page.getByTestId('nav-orders').click();
  await expect(page.getByTestId('order-row')).toHaveCount(1);
  expect(await stockOf(request, 'Wireless Headphones')).toBe(23);
});

test('TC-E2E-02: cash on delivery order needs no card details', async ({ page, request }) => {
  const u = await apiRegister(request);
  await checkoutWith(page, request, u, [['Clean Code', 1]]);
  await fillCheckout(page, { method: 'cod' });
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('order-success')).toBeVisible();
  await expect(page.getByText('Payment: Cash on delivery')).toBeVisible();
});

test('TC-E2E-03: coupon SAVE10 reduces the total correctly', async ({ page, request }) => {
  const u = await apiRegister(request);
  await checkoutWith(page, request, u, [['Wireless Headphones', 2]]);
  await page.getByTestId('coupon-input').fill('save10'); // case-insensitive
  await page.getByTestId('coupon-apply').click();
  await expect(page.getByTestId('coupon-msg')).toHaveText('Coupon applied');
  await expect(page.getByTestId('sum-discount')).toHaveText('-$16.00');
  await expect(page.getByTestId('sum-tax')).toHaveText('$7.20');
  await expect(page.getByTestId('sum-total')).toHaveText('$151.18');
  await fillCheckout(page);
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('order-total')).toHaveText('$151.18');
});

test('TC-E2E-04: invalid coupon is rejected and totals are unchanged', async ({ page, request }) => {
  const u = await apiRegister(request);
  await checkoutWith(page, request, u, [['Wireless Headphones', 2]]);
  await page.getByTestId('coupon-input').fill('BOGUS');
  await page.getByTestId('coupon-apply').click();
  await expect(page.getByTestId('coupon-msg')).toHaveText('Invalid coupon code');
  await expect(page.getByTestId('sum-total')).toHaveText('$167.98');
});

test('TC-E2E-05: FLAT50 is rejected below its $200 minimum and accepted above it', async ({ page, request }) => {
  const u = await apiRegister(request);
  await checkoutWith(page, request, u, [['Wireless Headphones', 2]]); // $159.98 < 200
  await page.getByTestId('coupon-input').fill('FLAT50');
  await page.getByTestId('coupon-apply').click();
  await expect(page.getByTestId('coupon-msg')).toContainText('minimum subtotal');
  // add a Smart Watch (149) -> subtotal 308.98
  await apiAddToCart(request, u, (await getProduct(request, 'Smart Watch'))._id, 1);
  await page.reload();
  await page.getByTestId('coupon-input').fill('FLAT50');
  await page.getByTestId('coupon-apply').click();
  await expect(page.getByTestId('coupon-msg')).toHaveText('Coupon applied');
  await expect(page.getByTestId('sum-discount')).toHaveText('-$50.00');
  // (308.98 - 50) = 258.98; tax 12.95 (12.949 -> 12.95); total 271.93
  await expect(page.getByTestId('sum-total')).toHaveText('$271.93');
});

test('TC-E2E-06: shipping fee of $10 applies below the free-shipping threshold', async ({ page, request }) => {
  const u = await apiRegister(request);
  await checkoutWith(page, request, u, [['Cotton T-Shirt', 1]]); // 14.99
  await expect(page.getByTestId('sum-shipping')).toHaveText('$10.00');
  await expect(page.getByTestId('sum-tax')).toHaveText('$0.75');
  await expect(page.getByTestId('sum-total')).toHaveText('$25.74');
});

test('TC-E2E-07: boundary - shipping flips from $10 to free as the subtotal crosses $100', async ({ request }) => {
  const u = await apiRegister(request);
  // 10 x Ceramic Coffee Mug = 99.90 (just below), then + 1 T-Shirt = 114.89 (above); checked via the pricing preview API
  await apiAddToCart(request, u, (await getProduct(request, 'Ceramic Coffee Mug'))._id, 10); // 99.90 -> just below 100
  let r = await request.post(`${API}/cart/preview`, { headers: auth(u), data: {} });
  expect((await r.json()).shipping).toBe(10);
  await apiAddToCart(request, u, (await getProduct(request, 'Cotton T-Shirt'))._id, 1); // 114.89 -> above
  r = await request.post(`${API}/cart/preview`, { headers: auth(u), data: {} });
  expect((await r.json()).shipping).toBe(0);
});

test('TC-E2E-08: checkout form validation - empty form shows every field error', async ({ page, request }) => {
  const u = await apiRegister(request);
  await checkoutWith(page, request, u, [['Clean Code', 1]]);
  await page.getByTestId('co-fullName').fill('');
  await page.getByTestId('place-order').click();
  for (const f of ['fullName', 'street', 'city', 'zip', 'phone', 'number', 'expiry', 'cvv'])
    await expect(page.getByTestId(`co-${f}-error`)).toBeVisible();
  await expect(page).toHaveURL(/\/checkout/);
});

const badFields = [
  ['TC-E2E-09', 'ZIP with 4 digits (boundary below 5)', { zip: '4110' }, 'co-zip-error'],
  ['TC-E2E-10', 'phone with 9 digits', { phone: '987654321' }, 'co-phone-error'],
  ['TC-E2E-11', 'street shorter than 5 chars', { street: 'abcd' }, 'co-street-error'],
];
for (const [id, title, patch, errId] of badFields) {
  test(`${id}: checkout validation - ${title}`, async ({ page, request }) => {
    const u = await apiRegister(request);
    await checkoutWith(page, request, u, [['Clean Code', 1]]);
    await fillCheckout(page, { address: { ...ADDRESS, ...patch } });
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId(errId)).toBeVisible();
  });
}

const badCards = [
  ['TC-E2E-12', 'card number with 15 digits', { number: '424242424242424' }, 'co-number-error'],
  ['TC-E2E-13', 'expiry month 13', { expiry: '13/30' }, 'co-expiry-error'],
  ['TC-E2E-14', 'CVV with 2 digits', { cvv: '12' }, 'co-cvv-error'],
];
for (const [id, title, patch, errId] of badCards) {
  test(`${id}: checkout validation - ${title}`, async ({ page, request }) => {
    const u = await apiRegister(request);
    await checkoutWith(page, request, u, [['Clean Code', 1]]);
    await fillCheckout(page, { card: { ...VALID_CARD, ...patch } });
    await page.getByTestId('place-order').click();
    await expect(page.getByTestId(errId)).toBeVisible();
  });
}

test('TC-E2E-15: an expired card passes the UI format check but is rejected by the server', async ({ page, request }) => {
  const u = await apiRegister(request);
  await checkoutWith(page, request, u, [['Clean Code', 1]]);
  await fillCheckout(page, { card: { ...VALID_CARD, expiry: '01/20' } });
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('checkout-error')).toHaveText('Card has expired');
});

test('TC-E2E-16: declined card - error shown, cart kept, stock and orders unchanged', async ({ page, request }) => {
  const u = await apiRegister(request);
  await checkoutWith(page, request, u, [['Wireless Headphones', 1]]);
  await fillCheckout(page, { card: DECLINED_CARD });
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('checkout-error')).toContainText('Payment declined');
  expect(await stockOf(request, 'Wireless Headphones')).toBe(25);
  const orders = await (await request.get(`${API}/orders`, { headers: auth(u) })).json();
  expect(orders.orders).toHaveLength(0);
  const cart = await (await request.get(`${API}/cart`, { headers: auth(u) })).json();
  expect(cart.count).toBe(1);
});

test('TC-E2E-17: empty cart cannot be checked out', async ({ page, request }) => {
  const u = await apiRegister(request);
  await setSession(page, u);
  await page.goto('/checkout');
  await expect(page.getByTestId('cart-empty')).toBeVisible();
});

test('TC-E2E-18: stock conflict - last units bought by someone else while in my cart', async ({ page, request }) => {
  const a = await apiRegister(request);
  const b = await apiRegister(request);
  const p = await getProduct(request, 'Software Testing Basics'); // stock 3
  await apiAddToCart(request, a, p._id, 3);
  await apiAddToCart(request, b, p._id, 2);
  expect((await apiPlaceOrder(request, b)).status()).toBe(201); // stock -> 1
  await setSession(page, a);
  await page.goto('/checkout');
  await fillCheckout(page);
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('checkout-error')).toContainText('Insufficient stock');
  expect(await stockOf(request, 'Software Testing Basics')).toBe(1);
});

test('TC-E2E-19: order list and detail show the placed order with line items', async ({ page, request }) => {
  const u = await apiRegister(request);
  const order = await buy(request, u, 'Clean Code', 2);
  await setSession(page, u);
  await page.goto('/orders');
  await expect(page.getByTestId('order-row')).toHaveCount(1);
  await page.getByTestId('order-link').click();
  await expect(page).toHaveURL(new RegExp(order._id));
  await expect(page.getByTestId('order-item')).toHaveCount(1);
  await expect(page.getByTestId('order-total')).toHaveText(`$${order.total.toFixed(2)}`);
});

test('TC-E2E-20: order history is empty for a new customer', async ({ page, request }) => {
  const u = await apiRegister(request);
  await setSession(page, u);
  await page.goto('/orders');
  await expect(page.getByTestId('no-orders')).toBeVisible();
});

test('TC-E2E-21: cancelling a placed order restores stock', async ({ page, request }) => {
  const u = await apiRegister(request);
  const order = await buy(request, u, 'Wireless Headphones', 2);
  expect(await stockOf(request, 'Wireless Headphones')).toBe(23);
  await setSession(page, u);
  await page.goto(`/orders/${order._id}`);
  acceptNextDialog(page);
  await page.getByTestId('cancel-order').click();
  await expect(page.getByTestId('order-status')).toHaveText('cancelled');
  await expect(page.getByTestId('cancel-order')).toHaveCount(0);
  expect(await stockOf(request, 'Wireless Headphones')).toBe(25);
});

test('TC-E2E-22: dismissing the cancel confirmation keeps the order', async ({ page, request }) => {
  const u = await apiRegister(request);
  const order = await buy(request, u, 'Clean Code', 1);
  await setSession(page, u);
  await page.goto(`/orders/${order._id}`);
  page.once('dialog', (d) => d.dismiss());
  await page.getByTestId('cancel-order').click();
  await expect(page.getByTestId('order-status')).toHaveText('placed');
});

test('TC-E2E-23: a cancelled order cannot be cancelled again (API state rule)', async ({ request }) => {
  const u = await apiRegister(request);
  const order = await buy(request, u, 'Clean Code', 1);
  expect((await request.post(`${API}/orders/${order._id}/cancel`, { headers: auth(u) })).status()).toBe(200);
  const again = await request.post(`${API}/orders/${order._id}/cancel`, { headers: auth(u) });
  expect(again.status()).toBe(409);
});

test('TC-E2E-24: double-clicking "Place order" creates only one order', async ({ page, request }) => {
  const u = await apiRegister(request);
  await checkoutWith(page, request, u, [['Clean Code', 1]]);
  await fillCheckout(page);
  await page.getByTestId('place-order').dblclick();
  await expect(page.getByTestId('order-success')).toBeVisible();
  const orders = await (await request.get(`${API}/orders`, { headers: auth(u) })).json();
  expect(orders.orders).toHaveLength(1);
  expect(await stockOf(request, 'Clean Code')).toBe(49);
});

// ---- added after mutation analysis (mutants M01, M02, M17 survived the first round) ----
/** An admin-created product with a round price, so carts can hit a pricing boundary exactly. */
async function boundaryProduct(request, price) {
  const admin = await apiLogin(request, ADMIN);
  const r = await request.post(`${API}/products`, { headers: auth(admin), data: { name: `Boundary Item ${price}`, price, stock: 50, category: 'Home' } });
  expect(r.status()).toBe(201);
  return (await r.json()).product;
}
const previewOf = async (request, u, coupon) => (await request.post(`${API}/cart/preview`, { headers: auth(u), data: coupon ? { coupon } : {} })).json();

test('TC-E2E-25: boundary - an order of exactly $100.00 ships free; shipping is decided after the discount', async ({ page, request }) => {
  const p = await boundaryProduct(request, 25);
  const u = await apiRegister(request);
  await apiAddToCart(request, u, p._id, 3); // $75.00 - below
  expect((await previewOf(request, u)).shipping).toBe(10);
  await apiAddToCart(request, u, p._id, 1); // exactly $100.00 - on the boundary
  expect((await previewOf(request, u)).shipping).toBe(0);
  expect((await previewOf(request, u, 'SAVE10')).shipping).toBe(10); // $100 - 10% = $90 -> below again
  await setSession(page, u);
  await page.goto('/checkout');
  await expect(page.getByTestId('sum-subtotal')).toHaveText('$100.00');
  await expect(page.getByTestId('sum-shipping')).toHaveText('$0.00');
  await expect(page.getByTestId('sum-total')).toHaveText('$105.00');
});

test('TC-E2E-26: boundary - FLAT50 is accepted at exactly its $200.00 minimum', async ({ page, request }) => {
  const p = await boundaryProduct(request, 25);
  const u = await apiRegister(request);
  await apiAddToCart(request, u, p._id, 8); // exactly $200.00
  await setSession(page, u);
  await page.goto('/checkout');
  await page.getByTestId('coupon-input').fill('FLAT50');
  await page.getByTestId('coupon-apply').click();
  await expect(page.getByTestId('coupon-msg')).toHaveText('Coupon applied');
  await expect(page.getByTestId('sum-discount')).toHaveText('-$50.00');
  await expect(page.getByTestId('sum-total')).toHaveText('$157.50'); // 150 + free shipping + 7.50 tax
});

test('TC-E2E-27: stock conflict at checkout tells the customer how many units are left', async ({ request }) => {
  const a = await apiRegister(request);
  const b = await apiRegister(request);
  const p = await getProduct(request, 'Software Testing Basics'); // stock 3
  await apiAddToCart(request, a, p._id, 2);
  await apiAddToCart(request, b, p._id, 2);
  expect((await apiPlaceOrder(request, b)).status()).toBe(201); // stock -> 1
  const r = await apiPlaceOrder(request, a);
  expect(r.status()).toBe(409);
  expect((await r.json()).error).toBe('Insufficient stock for "Software Testing Basics" (only 1 left)');
  expect(await stockOf(request, 'Software Testing Basics')).toBe(1);
});

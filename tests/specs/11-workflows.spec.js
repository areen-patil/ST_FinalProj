// Requirement area: critical business workflows that involve more than one actor at the same time.
// Technique: WORKFLOW / SCENARIO TESTING with two independent browser sessions (customer and admin),
// each driven through the UI, interleaving their steps the way they happen in production.
// Every step checks both what the user sees and what was stored in the database.
import { test, expect, trackPage, saveFlow } from '../fixtures.js';
import {
  resetDb, apiRegister, apiLogin, setSession, getProduct, apiAddToCart, fillCheckout, forgeToken, loginViaUI,
  acceptNextDialog, ADMIN, API, auth,
} from '../helpers.js';

test.beforeEach(async ({ request }) => { await resetDb(request); });

/** Open a second, independent browser session logged in as the admin (its navigations are recorded too). */
async function adminSession(browser, request, testInfo) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const steps = trackPage(page);
  await setSession(page, await apiLogin(request, ADMIN));
  return { page, close: async () => { saveFlow(testInfo, steps, 'admin'); await ctx.close(); } };
}
const productRow = (page, name) => page.getByTestId('admin-product-row').filter({ hasText: name });
async function adminEditProduct(page, name, fields) {
  await page.goto('/admin');
  await page.getByTestId('tab-products').click();
  await productRow(page, name).getByTestId('ap-edit').click();
  for (const [k, v] of Object.entries(fields)) await page.getByTestId(`ap-${k}`).fill(String(v));
  await page.getByTestId('ap-submit').click();
}
async function buyThroughUI(page, productName, qty = 1) {
  await page.goto('/');
  await page.getByTestId('search').fill(productName);
  await page.getByTestId('product-card').filter({ hasText: productName }).click();
  await page.getByTestId('qty').fill(String(qty));
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-msg')).toBeVisible();
  await page.getByTestId('nav-cart').click();
  await page.getByTestId('checkout-btn').click();
  await fillCheckout(page);
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('order-success')).toBeVisible();
}

test('TC-WF-01: order lifecycle across customer and admin - order, ship, deliver, then review', async ({ page, browser, request }, testInfo) => {
  const customer = await apiRegister(request, { name: 'Lifecycle Lee' });
  await setSession(page, customer);
  await buyThroughUI(page, 'Smart Watch');
  const orderUrl = page.url();
  await expect(page.getByTestId('order-status')).toHaveText('placed');
  await expect(page.getByTestId('cancel-order')).toBeVisible();

  const admin = await adminSession(browser, request, testInfo);
  await admin.page.goto('/admin');
  await admin.page.getByTestId('tab-orders').click();
  await expect(admin.page.getByTestId('admin-order-row')).toContainText(customer.email);
  await admin.page.getByTestId('mark-shipped').click();
  await expect(admin.page.getByTestId('admin-order-status')).toHaveText('shipped');

  await page.goto(orderUrl);
  await expect(page.getByTestId('order-status')).toHaveText('shipped');
  await expect(page.getByTestId('cancel-order')).toHaveCount(0); // customer can no longer cancel

  await admin.page.getByTestId('mark-delivered').click();
  await expect(admin.page.getByTestId('admin-order-status')).toHaveText('delivered');
  await page.reload();
  await expect(page.getByTestId('order-status')).toHaveText('delivered');

  // the customer now reviews the delivered product; the admin sees the new rating
  const watch = await getProduct(request, 'Smart Watch');
  await page.goto(`/products/${watch._id}`);
  await page.getByTestId('review-rating').selectOption('5');
  await page.getByTestId('review-comment').fill('Arrived quickly');
  await page.getByTestId('review-submit').click();
  await expect(page.getByTestId('review-item')).toHaveCount(1);
  expect((await getProduct(request, 'Smart Watch')).rating).toBe(5);
  expect((await getProduct(request, 'Smart Watch')).stock).toBe(7);
  await admin.close();
});

test('TC-WF-02: restock workflow - out of stock, admin restocks, customer buys', async ({ page, browser, request }, testInfo) => {
  const customer = await apiRegister(request);
  const lamp = await getProduct(request, 'LED Desk Lamp');
  await setSession(page, customer);
  await page.goto(`/products/${lamp._id}`);
  await expect(page.getByTestId('add-to-cart')).toBeDisabled();

  const admin = await adminSession(browser, request, testInfo);
  await adminEditProduct(admin.page, 'LED Desk Lamp', { stock: 5 });
  await expect(productRow(admin.page, 'LED Desk Lamp').getByTestId('ap-row-stock')).toHaveText('5');

  await page.reload();
  await expect(page.getByTestId('add-to-cart')).toBeEnabled();
  await page.getByTestId('qty').fill('2');
  await page.getByTestId('add-to-cart').click();
  await expect(page.getByTestId('cart-count')).toHaveText('2');
  await page.getByTestId('nav-cart').click();
  await page.getByTestId('checkout-btn').click();
  await fillCheckout(page, { method: 'cod' });
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('order-success')).toBeVisible();
  expect((await getProduct(request, 'LED Desk Lamp')).stock).toBe(3);

  await admin.page.reload();
  await admin.page.getByTestId('tab-products').click();
  await expect(productRow(admin.page, 'LED Desk Lamp').getByTestId('ap-row-stock')).toHaveText('3');
  await admin.close();
});

test('TC-WF-03: admin changes the price while the item is in a customer cart - customer pays the current price', async ({ page, browser, request }, testInfo) => {
  const customer = await apiRegister(request);
  await apiAddToCart(request, customer, (await getProduct(request, 'Clean Code'))._id, 2);
  await setSession(page, customer);
  await page.goto('/cart');
  await expect(page.getByTestId('cart-subtotal')).toContainText('$69.98');

  const admin = await adminSession(browser, request, testInfo);
  await adminEditProduct(admin.page, 'Clean Code', { price: 30 });
  await expect(productRow(admin.page, 'Clean Code')).toContainText('30.00');

  await page.reload();
  await expect(page.getByTestId('cart-subtotal')).toContainText('$60.00');
  await page.getByTestId('checkout-btn').click();
  await expect(page.getByTestId('sum-subtotal')).toHaveText('$60.00');
  await fillCheckout(page);
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('order-success')).toBeVisible();
  const order = (await (await request.get(`${API}/orders`, { headers: auth(customer) })).json()).orders[0];
  expect(order.subtotal).toBe(60);
  expect(order.items[0].price).toBe(30);
  await admin.close();
});

test('TC-WF-04: admin deletes a product while the customer is on the checkout page - no order is created', async ({ page, browser, request }, testInfo) => {
  const customer = await apiRegister(request);
  await apiAddToCart(request, customer, (await getProduct(request, 'Denim Jacket'))._id, 1);
  await setSession(page, customer);
  await page.goto('/checkout');
  await fillCheckout(page);

  const admin = await adminSession(browser, request, testInfo);
  await admin.page.goto('/admin');
  await admin.page.getByTestId('tab-products').click();
  acceptNextDialog(admin.page);
  await productRow(admin.page, 'Denim Jacket').getByTestId('ap-delete').click();
  await expect(productRow(admin.page, 'Denim Jacket')).toHaveCount(0);

  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('checkout-error')).toContainText('cart is empty');
  expect((await (await request.get(`${API}/orders`, { headers: auth(customer) })).json()).orders).toHaveLength(0);
  await admin.close();
});

test('TC-WF-05: customer cancels while the admin has the order open - the admin cannot ship a cancelled order', async ({ page, browser, request }, testInfo) => {
  const customer = await apiRegister(request);
  await apiAddToCart(request, customer, (await getProduct(request, 'Running Shoes'))._id, 2);
  const order = (await (await request.post(`${API}/orders`, { headers: auth(customer), data: { shippingAddress: { fullName: 'C D', street: '12 Main Street', city: 'Pune', zip: '411001', phone: '9876543210' }, paymentMethod: 'cod' } })).json()).order;

  const admin = await adminSession(browser, request, testInfo);
  await admin.page.goto('/admin');
  await admin.page.getByTestId('tab-orders').click();
  await expect(admin.page.getByTestId('mark-shipped')).toBeVisible(); // admin's screen still shows "placed"

  await setSession(page, customer);
  await page.goto(`/orders/${order._id}`);
  acceptNextDialog(page);
  await page.getByTestId('cancel-order').click();
  await expect(page.getByTestId('order-status')).toHaveText('cancelled');

  await admin.page.getByTestId('mark-shipped').click(); // stale screen
  await expect(admin.page.getByTestId('admin-error')).toContainText('Cannot move order from cancelled to shipped');
  const adm = await apiLogin(request, ADMIN);
  expect((await (await request.get(`${API}/orders/${order._id}`, { headers: auth(adm) })).json()).order.status).toBe('cancelled');
  expect((await getProduct(request, 'Running Shoes')).stock).toBe(20); // restored exactly once
  await admin.close();
});

test('TC-WF-06: session expires in the middle of checkout - user logs in again and completes the order with the cart intact', async ({ page, request }) => {
  const customer = await apiRegister(request);
  await apiAddToCart(request, customer, (await getProduct(request, 'Mechanical Keyboard'))._id, 1);
  const shortLived = forgeToken({ id: customer.user.id, expiresInSeconds: 4 }); // signed like a real token, 4 s life
  await setSession(page, { token: shortLived, user: customer.user });
  await page.goto('/checkout');
  await expect(page.getByTestId('summary-item')).toHaveCount(1);
  await fillCheckout(page);
  await page.waitForTimeout(5000); // the user is distracted; the token expires
  await page.getByTestId('place-order').click();
  await expect(page).toHaveURL(/\/login\?expired=1/);
  expect((await (await request.get(`${API}/orders`, { headers: auth(customer) })).json()).orders).toHaveLength(0);

  await loginViaUI(page, customer);
  await expect(page.getByTestId('cart-count')).toHaveText('1'); // cart survived on the server
  await page.getByTestId('nav-cart').click();
  await page.getByTestId('checkout-btn').click();
  await fillCheckout(page);
  await page.getByTestId('place-order').click();
  await expect(page.getByTestId('order-success')).toBeVisible();
  expect((await (await request.get(`${API}/orders`, { headers: auth(customer) })).json()).orders).toHaveLength(1);
});

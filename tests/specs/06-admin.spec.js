// Requirement area: admin workflows - add / edit / delete records (products) and order state transitions.
// Techniques: state transition testing (placed -> shipped -> delivered | cancelled), boundary values on forms.
import { test, expect } from '../fixtures.js';
import { resetDb, apiRegister, apiLogin, setSession, buy, getProduct, acceptNextDialog, ADMIN, API, auth } from '../helpers.js';

let admin;
test.beforeEach(async ({ request, page }) => {
  await resetDb(request);
  admin = await apiLogin(request, ADMIN);
  await setSession(page, admin);
});

const row = (page, name) => page.getByTestId('admin-product-row').filter({ hasText: name });

async function openProductsTab(page) {
  await page.goto('/admin');
  await page.getByTestId('tab-products').click();
  await expect(page.getByTestId('admin-product-row').first()).toBeVisible();
}
async function fillProduct(page, { name, price, stock, category = 'Electronics', description = '' }) {
  await page.getByTestId('ap-name').fill(name);
  await page.getByTestId('ap-desc').fill(description);
  await page.getByTestId('ap-price').fill(String(price));
  await page.getByTestId('ap-stock').fill(String(stock));
  await page.getByTestId('ap-category').selectOption(category);
}

test('TC-ADM-01: dashboard shows platform statistics', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByTestId('stat-products')).toHaveText('12');
  await expect(page.getByTestId('stat-orders')).toHaveText('0');
  await expect(page.getByTestId('stat-revenue')).toHaveText('$0.00');
  await expect(page.getByTestId('stat-lowstock')).toHaveText('2'); // Lamp (0) + Testing Basics (3); Smart Watch (8) is above 5
});

test('TC-ADM-02: admin can add a product, and it appears in the shop', async ({ page }) => {
  await openProductsTab(page);
  await fillProduct(page, { name: 'Test Gadget', price: '19.99', stock: '5', category: 'Home', description: 'A gadget' });
  await page.getByTestId('ap-submit').click();
  await expect(row(page, 'Test Gadget')).toBeVisible();
  await page.goto('/');
  await page.getByTestId('search').fill('Test Gadget');
  await expect(page.getByTestId('product-card')).toHaveCount(1);
  await expect(page.getByTestId('product-price')).toHaveText('$19.99');
});

test('TC-ADM-03: admin can edit price and stock; the database is updated', async ({ page, request }) => {
  await openProductsTab(page);
  await row(page, 'Clean Code').getByTestId('ap-edit').click();
  await page.getByTestId('ap-price').fill('44.5');
  await page.getByTestId('ap-stock').fill('7');
  await page.getByTestId('ap-submit').click();
  await expect(row(page, 'Clean Code').getByTestId('ap-row-stock')).toHaveText('7');
  const p = await getProduct(request, 'Clean Code');
  expect(p.price).toBe(44.5);
  expect(p.stock).toBe(7);
});

test('TC-ADM-04: admin can delete a product after confirming', async ({ page, request }) => {
  await openProductsTab(page);
  acceptNextDialog(page);
  await row(page, 'Cotton T-Shirt').getByTestId('ap-delete').click();
  await expect(row(page, 'Cotton T-Shirt')).toHaveCount(0);
  const r = await request.get(`${API}/products?search=Cotton`);
  expect((await r.json()).total).toBe(0);
});

test('TC-ADM-05: dismissing the delete confirmation keeps the product', async ({ page }) => {
  await openProductsTab(page);
  page.once('dialog', (d) => d.dismiss());
  await row(page, 'Cotton T-Shirt').getByTestId('ap-delete').click();
  await expect(row(page, 'Cotton T-Shirt')).toHaveCount(1);
});

const invalid = [
  ['TC-ADM-06', 'name shorter than 3 chars', { name: 'ab', price: '10', stock: '1' }, 'at least 3'],
  ['TC-ADM-07', 'price of 0 (boundary)', { name: 'Valid Name', price: '0', stock: '1' }, 'greater than 0'],
  ['TC-ADM-08', 'negative stock', { name: 'Valid Name', price: '10', stock: '-1' }, 'whole number'],
  ['TC-ADM-09', 'fractional stock', { name: 'Valid Name', price: '10', stock: '1.5' }, 'whole number'],
];
for (const [id, title, data, text] of invalid) {
  test(`${id}: product form validation - ${title}`, async ({ page }) => {
    await openProductsTab(page);
    await fillProduct(page, data);
    await page.getByTestId('ap-submit').click();
    await expect(page.getByTestId('product-form-error')).toContainText(text);
    await expect(row(page, 'Valid Name')).toHaveCount(0);
  });
}

test('TC-ADM-10: boundary - stock of 0 and the smallest price 0.01 are accepted', async ({ page }) => {
  await openProductsTab(page);
  await fillProduct(page, { name: 'Edge Item', price: '0.01', stock: '0' });
  await page.getByTestId('ap-submit').click();
  await expect(row(page, 'Edge Item').getByTestId('ap-row-stock')).toHaveText('0');
});

test.describe('Order management (state transitions)', () => {
  let order;
  let customer;
  test.beforeEach(async ({ request, page }) => {
    customer = await apiRegister(request);
    order = await buy(request, customer, 'Wireless Headphones', 2);
    await page.goto('/admin');
    await page.getByTestId('tab-orders').click();
    await expect(page.getByTestId('admin-order-row')).toHaveCount(1);
  });

  test('TC-ADM-11: admin moves an order placed -> shipped -> delivered', async ({ page }) => {
    await expect(page.getByTestId('admin-order-status')).toHaveText('placed');
    await page.getByTestId('mark-shipped').click();
    await expect(page.getByTestId('admin-order-status')).toHaveText('shipped');
    await page.getByTestId('mark-delivered').click();
    await expect(page.getByTestId('admin-order-status')).toHaveText('delivered');
    await expect(page.getByRole('button', { name: /^Mark / })).toHaveCount(0); // terminal state
  });

  test('TC-ADM-12: admin cancelling a placed order restores stock', async ({ page, request }) => {
    expect((await getProduct(request, 'Wireless Headphones')).stock).toBe(23);
    await page.getByTestId('mark-cancelled').click();
    await expect(page.getByTestId('admin-order-status')).toHaveText('cancelled');
    expect((await getProduct(request, 'Wireless Headphones')).stock).toBe(25);
  });

  test('TC-ADM-13: illegal transition placed -> delivered is rejected by the API', async ({ request }) => {
    const r = await request.put(`${API}/admin/orders/${order._id}/status`, { headers: auth(admin), data: { status: 'delivered' } });
    expect(r.status()).toBe(409);
  });

  test('TC-ADM-14: unknown status value is rejected', async ({ request }) => {
    const r = await request.put(`${API}/admin/orders/${order._id}/status`, { headers: auth(admin), data: { status: 'teleported' } });
    expect(r.status()).toBe(400);
  });

  test('TC-ADM-15: customer can no longer cancel once the order is shipped', async ({ request }) => {
    await request.put(`${API}/admin/orders/${order._id}/status`, { headers: auth(admin), data: { status: 'shipped' } });
    const r = await request.post(`${API}/orders/${order._id}/cancel`, { headers: auth(customer) });
    expect(r.status()).toBe(409);
    expect((await r.json()).error).toContain('shipped');
  });

  test('TC-ADM-16: revenue on the dashboard counts the order; cancelled orders are excluded', async ({ page, request }) => {
    await page.goto('/admin');
    await expect(page.getByTestId('stat-orders')).toHaveText('1');
    await expect(page.getByTestId('stat-revenue')).toHaveText('$167.98');
    await request.put(`${API}/admin/orders/${order._id}/status`, { headers: auth(admin), data: { status: 'cancelled' } });
    await page.reload();
    await expect(page.getByTestId('stat-revenue')).toHaveText('$0.00');
  });
});

test('TC-ADM-17: user list shows registered customers', async ({ page, request }) => {
  const u = await apiRegister(request, { name: 'Listed Larry' });
  await page.goto('/admin');
  await page.getByTestId('tab-users').click();
  await expect(page.getByTestId('user-row').filter({ hasText: u.email })).toBeVisible();
});

// ---- added after mutation analysis (mutant M21 survived: no test tried to cancel a shipped order as admin) ----
test('TC-ADM-18: a shipped order cannot be cancelled by the admin (UI offers only "Mark delivered", API refuses)', async ({ page, request }) => {
  const customer = await apiRegister(request);
  const order = await buy(request, customer, 'Wireless Headphones', 1);
  expect((await request.put(`${API}/admin/orders/${order._id}/status`, { headers: auth(admin), data: { status: 'shipped' } })).status()).toBe(200);
  await page.goto('/admin');
  await page.getByTestId('tab-orders').click();
  await expect(page.getByTestId('admin-order-status')).toHaveText('shipped');
  await expect(page.getByTestId('mark-cancelled')).toHaveCount(0);
  const r = await request.put(`${API}/admin/orders/${order._id}/status`, { headers: auth(admin), data: { status: 'cancelled' } });
  expect(r.status()).toBe(409);
  expect((await getProduct(request, 'Wireless Headphones')).stock).toBe(24); // stock not restored
});

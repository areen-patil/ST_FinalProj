// Requirement area: catalogue search / filter / sort / pagination and cart / checkout pricing.
// Technique: METAMORPHIC TESTING. Instead of hard-coding the expected output of one input, each test
// runs a source input and one or more follow-up inputs derived from it and checks a relation that must
// hold between the outputs (e.g. "sorting ascending is the reverse of sorting descending").
// This finds faults even where no exact oracle exists, and keeps working if the seed data changes.
import { test, expect } from '../fixtures.js';
import { resetDb, apiRegister, getProduct, apiAddToCart, apiPlaceOrder, apiLogin, ADMIN, API, auth } from '../helpers.js';

test.beforeEach(async ({ request }) => { await resetDb(request); });

/** Product list for a query (all pages merged when limit is not given). */
async function list(request, params = {}) {
  const qs = new URLSearchParams({ limit: '50', ...params }).toString();
  const r = await request.get(`${API}/products?${qs}`);
  expect(r.status()).toBe(200);
  return (await r.json()).products;
}
const ids = (ps) => ps.map((p) => p._id);
const idSet = (ps) => new Set(ids(ps));
const sortedIds = (ps) => ids(ps).sort();
const near = (a, b) => Math.abs(a - b) <= 0.011; // one cent of rounding

async function preview(request, u, coupon) {
  const r = await request.post(`${API}/cart/preview`, { headers: auth(u), data: coupon ? { coupon } : {} });
  expect(r.status()).toBe(200);
  return r.json();
}

test.describe('A. Catalogue relations', () => {
  test('TC-MET-01: changing the letter case of a search term does not change the result set', async ({ request }) => {
    for (const term of ['watch', 'code', 'shirt', 'e', 'lamp']) {
      const base = sortedIds(await list(request, { search: term }));
      for (const variant of [term.toUpperCase(), term[0].toUpperCase() + term.slice(1)]) {
        expect(sortedIds(await list(request, { search: variant })), `${term} vs ${variant}`).toEqual(base);
      }
    }
  });

  test('TC-MET-02: making a search term longer can only shrink the result set (subset relation)', async ({ request }) => {
    for (const chain of [['c', 'co', 'cod', 'code'], ['s', 'sm', 'smart'], ['e', 'er', 'ere']]) {
      let prev = null;
      for (const term of chain) {
        const cur = idSet(await list(request, { search: term }));
        if (prev) for (const id of cur) expect(prev.has(id), `"${term}" result must also match its prefix`).toBe(true);
        prev = cur;
      }
    }
  });

  test('TC-MET-03: sorting by price ascending is the reverse of sorting descending', async ({ request }) => {
    for (const filter of [{}, { category: 'Books' }, { inStock: 'true' }]) {
      const asc = (await list(request, { ...filter, sort: 'price-asc' })).map((p) => p.price);
      const desc = (await list(request, { ...filter, sort: 'price-desc' })).map((p) => p.price);
      expect(asc).toEqual([...desc].reverse());
      expect(asc).toEqual([...asc].sort((a, b) => a - b)); // and it is really sorted
    }
  });

  test('TC-MET-04: concatenating all pages gives the full list for every page size', async ({ request }) => {
    const full = ids(await list(request));
    for (const limit of [1, 3, 5, 7, 8, 12]) {
      const merged = [];
      for (let page = 1; page <= Math.ceil(full.length / limit); page++) {
        merged.push(...ids(await list(request, { limit: String(limit), page: String(page) })));
      }
      expect(merged, `page size ${limit}`).toEqual(full);
    }
  });

  test('TC-MET-05: the categories partition the catalogue (disjoint, union = all)', async ({ request }) => {
    const all = sortedIds(await list(request));
    const parts = [];
    for (const category of ['Electronics', 'Books', 'Clothing', 'Home']) parts.push(...ids(await list(request, { category })));
    expect(parts.length).toBe(new Set(parts).size); // disjoint
    expect(parts.sort()).toEqual(all); // union
  });

  test('TC-MET-06: splitting a price range in two gives the same products as the whole range', async ({ request }) => {
    for (const [min, mid, max] of [[0, 30, 200], [10, 34.99, 90], [20, 64, 64]]) {
      const whole = sortedIds(await list(request, { minPrice: String(min), maxPrice: String(max) }));
      const low = ids(await list(request, { minPrice: String(min), maxPrice: String(mid) }));
      const high = ids(await list(request, { minPrice: String(Math.round((mid + 0.01) * 100) / 100), maxPrice: String(max) }));
      expect([...low, ...high].sort(), `[${min},${max}] split at ${mid}`).toEqual(whole);
      // widening the range never removes a product
      const wider = idSet(await list(request, { minPrice: String(Math.max(min - 5, 0)), maxPrice: String(max + 5) }));
      for (const id of whole) expect(wider.has(id)).toBe(true);
    }
  });

  test('TC-MET-07: the in-stock filter equals the full list minus out-of-stock products, for every category', async ({ request }) => {
    for (const category of ['', 'Electronics', 'Books', 'Clothing', 'Home']) {
      const q = category ? { category } : {};
      const expected = sortedIds((await list(request, q)).filter((p) => p.stock > 0));
      expect(sortedIds(await list(request, { ...q, inStock: 'true' })), `category "${category}"`).toEqual(expected);
    }
  });

  test('TC-MET-08: the UI shows the same products as the API for the same query, and the case relation holds in the UI', async ({ page, request }) => {
    await page.goto('/');
    const names = () => page.getByTestId('product-name').allTextContents();
    await page.getByTestId('filter-category').selectOption('Electronics');
    await page.getByTestId('sort').selectOption('price-asc');
    await expect(page.getByTestId('product-card')).toHaveCount(4);
    const uiAsc = await names();
    expect(uiAsc).toEqual((await list(request, { category: 'Electronics', sort: 'price-asc' })).map((p) => p.name));
    await page.getByTestId('sort').selectOption('price-desc');
    await expect(page.getByTestId('product-name').first()).toHaveText(uiAsc[uiAsc.length - 1]);
    expect(await names()).toEqual([...uiAsc].reverse());
    await page.getByTestId('filter-category').selectOption('');
    await page.getByTestId('search').fill('WATCH');
    await expect(page.getByTestId('product-card')).toHaveCount(1);
    const upper = await names();
    await page.getByTestId('search').fill('watch');
    await expect(page.getByTestId('product-name')).toHaveText(upper);
  });
});

test.describe('B. Cart and pricing relations', () => {
  test('TC-MET-09: adding 2 units at once gives the same cart as adding 1 unit twice', async ({ request }) => {
    const p = await getProduct(request, 'Denim Jacket');
    const a = await apiRegister(request);
    const b = await apiRegister(request);
    await apiAddToCart(request, a, p._id, 2);
    await apiAddToCart(request, b, p._id, 1);
    await apiAddToCart(request, b, p._id, 1);
    expect(await preview(request, b)).toEqual(await preview(request, a));
    expect(await preview(request, b, 'SAVE10')).toEqual(await preview(request, a, 'SAVE10'));
  });

  test('TC-MET-10: the order in which items are added does not change any total', async ({ request }) => {
    const x = await getProduct(request, 'Running Shoes');
    const y = await getProduct(request, 'Ceramic Coffee Mug');
    const z = await getProduct(request, 'Clean Code');
    const a = await apiRegister(request);
    const b = await apiRegister(request);
    for (const p of [x, y, z]) await apiAddToCart(request, a, p._id, 1);
    for (const p of [z, y, x]) await apiAddToCart(request, b, p._id, 1);
    for (const coupon of [undefined, 'SAVE10', 'FLAT50']) {
      const ra = await request.post(`${API}/cart/preview`, { headers: auth(a), data: coupon ? { coupon } : {} });
      const rb = await request.post(`${API}/cart/preview`, { headers: auth(b), data: coupon ? { coupon } : {} });
      expect(rb.status()).toBe(ra.status());
      expect(await rb.json(), `coupon ${coupon}`).toEqual(await ra.json());
    }
  });

  test('TC-MET-11: doubling every quantity doubles the subtotal and the percentage discount', async ({ request }) => {
    const items = [['Cotton T-Shirt', 1], ['Ceramic Coffee Mug', 2]];
    const one = await apiRegister(request);
    const two = await apiRegister(request);
    for (const [name, qty] of items) {
      const p = await getProduct(request, name);
      await apiAddToCart(request, one, p._id, qty);
      await apiAddToCart(request, two, p._id, qty * 2);
    }
    const p1 = await preview(request, one, 'SAVE10');
    const p2 = await preview(request, two, 'SAVE10');
    expect(near(p2.subtotal, 2 * p1.subtotal)).toBe(true);
    expect(near(p2.discount, 2 * p1.discount)).toBe(true);
    // tax is proportional to the discounted amount in both carts
    expect(near(p1.tax / (p1.subtotal - p1.discount), p2.tax / (p2.subtotal - p2.discount))).toBe(true);
  });

  test('TC-MET-12: adding an item and removing it again restores the original cart (inverse operations)', async ({ request }) => {
    const u = await apiRegister(request);
    await apiAddToCart(request, u, (await getProduct(request, 'Clean Code'))._id, 2);
    const before = await preview(request, u, 'SAVE10');
    const extra = await getProduct(request, 'Smart Watch');
    await apiAddToCart(request, u, extra._id, 1);
    expect((await preview(request, u, 'SAVE10')).subtotal).not.toBe(before.subtotal);
    await request.delete(`${API}/cart/items/${extra._id}`, { headers: auth(u) });
    expect(await preview(request, u, 'SAVE10')).toEqual(before);
  });

  test('TC-MET-13: placing an order and cancelling it restores stock and revenue (inverse operations)', async ({ request }) => {
    const admin = await apiLogin(request, ADMIN);
    const stats = async () => (await (await request.get(`${API}/admin/stats`, { headers: auth(admin) })).json()).revenue;
    const names = ['Smart Watch', 'Denim Jacket'];
    const stockBefore = await Promise.all(names.map(async (n) => (await getProduct(request, n)).stock));
    const revenueBefore = await stats();
    const u = await apiRegister(request);
    for (const n of names) await apiAddToCart(request, u, (await getProduct(request, n))._id, 2);
    const order = (await (await apiPlaceOrder(request, u)).json()).order;
    expect(await stats()).toBeGreaterThan(revenueBefore);
    expect((await request.post(`${API}/orders/${order._id}/cancel`, { headers: auth(u) })).status()).toBe(200);
    expect(await Promise.all(names.map(async (n) => (await getProduct(request, n)).stock))).toEqual(stockBefore);
    expect(await stats()).toBe(revenueBefore);
  });

  test('TC-MET-14: the same cart priced three ways (checkout page, preview API, placed order) gives the same totals', async ({ page, request }) => {
    const u = await apiRegister(request);
    await apiAddToCart(request, u, (await getProduct(request, 'Mechanical Keyboard'))._id, 1);
    await apiAddToCart(request, u, (await getProduct(request, 'Cotton T-Shirt'))._id, 3);
    const api = await preview(request, u, 'SAVE10');
    await page.goto('/login');
    await page.evaluate(([t, usr]) => { localStorage.setItem('token', t); localStorage.setItem('user', JSON.stringify(usr)); }, [u.token, u.user]);
    await page.goto('/checkout');
    await page.getByTestId('coupon-input').fill('SAVE10');
    await page.getByTestId('coupon-apply').click();
    await expect(page.getByTestId('sum-total')).toHaveText(`$${api.total.toFixed(2)}`);
    await expect(page.getByTestId('sum-tax')).toHaveText(`$${api.tax.toFixed(2)}`);
    const order = (await (await apiPlaceOrder(request, u, { coupon: 'SAVE10' })).json()).order;
    for (const k of ['subtotal', 'discount', 'shipping', 'tax', 'total']) expect(order[k], k).toBe(api[k]);
  });
});

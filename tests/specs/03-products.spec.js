// Requirement area: product catalogue (search, filter, sort, pagination, stock display) and reviews.
// Seed data: 12 products (see server/src/seed.js). Page size = 8.
import { test, expect } from '@playwright/test';
import { resetDb, apiRegister, setSession, buy } from '../helpers.js';

test.beforeEach(async ({ request, page }) => {
  await resetDb(request);
  await page.goto('/');
  await expect(page.getByTestId('product-card').first()).toBeVisible();
});

const cards = (page) => page.getByTestId('product-card');
const names = (page) => page.getByTestId('product-name');

test.describe('Catalogue', () => {
  test('TC-PROD-01: first page shows 8 of 12 products with pager', async ({ page }) => {
    await expect(cards(page)).toHaveCount(8);
    await expect(page.getByTestId('page-info')).toHaveText('Page 1 of 2');
    await expect(page.getByTestId('prev-page')).toBeDisabled();
  });

  test('TC-PROD-02: pagination - next page shows the remaining 4 products', async ({ page }) => {
    await page.getByTestId('next-page').click();
    await expect(cards(page)).toHaveCount(4);
    await expect(page.getByTestId('page-info')).toHaveText('Page 2 of 2');
    await expect(page.getByTestId('next-page')).toBeDisabled();
    await page.getByTestId('prev-page').click();
    await expect(cards(page)).toHaveCount(8);
  });

  test('TC-PROD-03: search by name (case-insensitive, partial)', async ({ page }) => {
    await page.getByTestId('search').fill('keyBOARD');
    await expect(cards(page)).toHaveCount(1);
    await expect(names(page)).toHaveText('Mechanical Keyboard');
  });

  test('TC-PROD-04: search with no match shows empty state', async ({ page }) => {
    await page.getByTestId('search').fill('zzzzzz');
    await expect(page.getByTestId('empty-state')).toBeVisible();
  });

  test('TC-PROD-05: search treats regex characters literally (no crash)', async ({ page }) => {
    await page.getByTestId('search').fill('.*(');
    await expect(page.getByTestId('empty-state')).toBeVisible();
    await expect(page.getByTestId('list-error')).toHaveCount(0);
  });

  test('TC-PROD-06: filter by category', async ({ page }) => {
    await page.getByTestId('filter-category').selectOption('Books');
    await expect(cards(page)).toHaveCount(3);
  });

  test('TC-PROD-07: filter by price range (inclusive bounds)', async ({ page }) => {
    await page.getByTestId('filter-min').fill('59.5'); // Mechanical Keyboard costs exactly 59.50
    await page.getByTestId('filter-max').fill('89.9'); // Running Shoes cost exactly 89.90
    // 59.5 Keyboard, 64 Denim, 79.99 Headphones, 89.9 Shoes
    await expect(cards(page)).toHaveCount(4);
  });

  test('TC-PROD-08: sort by price ascending and descending', async ({ page }) => {
    await page.getByTestId('sort').selectOption('price-asc');
    await expect(names(page).first()).toHaveText('Ceramic Coffee Mug');
    await page.getByTestId('sort').selectOption('price-desc');
    await expect(names(page).first()).toHaveText('Smart Watch');
  });

  test('TC-PROD-09: "In stock" filter hides out-of-stock products', async ({ page }) => {
    await page.getByTestId('search').fill('Lamp');
    await expect(cards(page)).toHaveCount(1);
    await page.getByTestId('filter-instock').check();
    await expect(page.getByTestId('empty-state')).toBeVisible();
  });

  test('TC-PROD-10: stock badges - out of stock and low stock', async ({ page }) => {
    await page.getByTestId('search').fill('Lamp');
    await expect(page.getByTestId('product-stock')).toHaveText('Out of stock');
    await page.getByTestId('search').fill('Testing Basics');
    await expect(page.getByTestId('product-stock')).toHaveText('Only 3 left');
  });

  test('TC-PROD-11: combined filters (category + search)', async ({ page }) => {
    await page.getByTestId('filter-category').selectOption('Electronics');
    await page.getByTestId('search').fill('USB');
    await expect(cards(page)).toHaveCount(1);
    await expect(names(page)).toHaveText('USB-C Charger 65W');
  });

  test('TC-PROD-12: product card opens the detail page', async ({ page }) => {
    await page.getByTestId('search').fill('Clean Code');
    await cards(page).first().click();
    await expect(page.getByTestId('detail-name')).toHaveText('Clean Code');
    await expect(page.getByTestId('detail-price')).toHaveText('$34.99');
    await expect(page.getByTestId('detail-stock')).toHaveText('50 in stock');
  });

  test('TC-PROD-13: out-of-stock product cannot be added (button disabled)', async ({ page }) => {
    await page.getByTestId('search').fill('Lamp');
    await cards(page).first().click();
    await expect(page.getByTestId('detail-stock')).toHaveText('Out of stock');
    await expect(page.getByTestId('add-to-cart')).toBeDisabled();
  });

  test('TC-PROD-14: unknown product id shows an error on the detail page', async ({ page }) => {
    await page.goto('/products/000000000000000000000000');
    await expect(page.getByTestId('detail-error')).toContainText('not found');
  });
});

test.describe('Reviews', () => {
  test('TC-REV-01: a customer who bought a product can review it and the rating updates', async ({ page, request }) => {
    const u = await apiRegister(request);
    const order = await buy(request, u, 'Clean Code');
    expect(order.status).toBe('placed');
    await setSession(page, u);
    await page.goto('/');
    await page.getByTestId('search').fill('Clean Code');
    await cards(page).first().click();
    await page.getByTestId('review-rating').selectOption('4');
    await page.getByTestId('review-comment').fill('Great read');
    await page.getByTestId('review-submit').click();
    await expect(page.getByTestId('review-msg')).toHaveText('Review submitted');
    await expect(page.getByTestId('review-item')).toHaveCount(1);
    await expect(page.getByText('★ 4 (1 reviews)')).toBeVisible();
  });

  test('TC-REV-02: a customer who did not buy the product cannot review it', async ({ page, request }) => {
    const u = await apiRegister(request);
    await setSession(page, u);
    await page.goto('/');
    await page.getByTestId('search').fill('Clean Code');
    await cards(page).first().click();
    await page.getByTestId('review-submit').click();
    await expect(page.getByTestId('review-msg')).toContainText('Only customers who ordered');
  });

  test('TC-REV-03: guests do not see the review form', async ({ page }) => {
    await page.getByTestId('search').fill('Clean Code');
    await cards(page).first().click();
    await expect(page.getByTestId('review-submit')).toHaveCount(0);
    await expect(page.getByTestId('no-reviews')).toBeVisible();
  });

  test('TC-REV-04: a second review of the same product is rejected', async ({ page, request }) => {
    const u = await apiRegister(request);
    await buy(request, u, 'Clean Code');
    await setSession(page, u);
    await page.goto('/');
    await page.getByTestId('search').fill('Clean Code');
    await cards(page).first().click();
    await page.getByTestId('review-submit').click();
    await expect(page.getByTestId('review-msg')).toHaveText('Review submitted');
    await page.getByTestId('review-submit').click();
    await expect(page.getByTestId('review-msg')).toContainText('already reviewed');
  });
});

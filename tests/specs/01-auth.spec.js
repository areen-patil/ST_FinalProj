// Requirement area: user registration and authentication.
// Techniques: equivalence partitioning + boundary value analysis (form fields), error guessing.
import { test, expect } from '@playwright/test';
import { resetDb, apiRegister, loginViaUI, uniqueEmail, API } from '../helpers.js';

test.beforeEach(async ({ request }) => { await resetDb(request); });

async function register(page, { name = 'Alice Tester', email = uniqueEmail(), password = 'Passw0rd1', confirm } = {}) {
  await page.goto('/register');
  await page.getByTestId('reg-name').fill(name);
  await page.getByTestId('reg-email').fill(email);
  await page.getByTestId('reg-password').fill(password);
  await page.getByTestId('reg-confirm').fill(confirm ?? password);
  await page.getByTestId('reg-submit').click();
}

test.describe('Registration', () => {
  test('TC-AUTH-01: new user can register and is logged in', async ({ page }) => {
    await register(page, { name: 'Alice Tester' });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('nav-user')).toHaveText('Alice Tester');
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeTruthy();
  });

  test('TC-AUTH-02: registering an existing email shows an error', async ({ page, request }) => {
    const u = await apiRegister(request);
    await register(page, { email: u.email });
    await expect(page.getByTestId('form-error')).toContainText('already registered');
    await expect(page).toHaveURL(/\/register/);
  });

  test('TC-AUTH-03: email is case-insensitive for duplicates and login', async ({ page, request }) => {
    const email = uniqueEmail('Mixed');
    await apiRegister(request, { email });
    await register(page, { email: email.toUpperCase() });
    await expect(page.getByTestId('form-error')).toContainText('already registered');
  });

  // Equivalence classes of invalid input, one test per class (data-driven)
  const invalid = [
    ['TC-AUTH-04', 'name too short (1 char)', { name: 'A' }, 'reg-name-error', 'at least 2'],
    ['TC-AUTH-05', 'email without @', { email: 'not-an-email' }, 'reg-email-error', 'valid email'],
    ['TC-AUTH-06', 'email without domain dot', { email: 'a@b' }, 'reg-email-error', 'valid email'],
    ['TC-AUTH-07', 'password without a digit', { password: 'abcdefgh', confirm: 'abcdefgh' }, 'reg-password-error', '8+ characters'],
    ['TC-AUTH-08', 'password without a letter', { password: '12345678', confirm: '12345678' }, 'reg-password-error', '8+ characters'],
    ['TC-AUTH-09', 'password boundary: 7 chars (invalid)', { password: 'Abcdef1', confirm: 'Abcdef1' }, 'reg-password-error', '8+ characters'],
    ['TC-AUTH-10', 'confirm password mismatch', { confirm: 'Different1' }, 'reg-confirm-error', 'do not match'],
  ];
  for (const [id, title, data, errorId, text] of invalid) {
    test(`${id}: validation - ${title}`, async ({ page }) => {
      await register(page, data);
      await expect(page.getByTestId(errorId)).toContainText(text);
      await expect(page).toHaveURL(/\/register/);
    });
  }

  test('TC-AUTH-11: validation - all fields empty shows every error', async ({ page }) => {
    await page.goto('/register');
    await page.getByTestId('reg-submit').click();
    for (const f of ['name', 'email', 'password']) await expect(page.getByTestId(`reg-${f}-error`)).toBeVisible();
  });

  test('TC-AUTH-12: boundary - password of exactly 8 chars is accepted', async ({ page }) => {
    await register(page, { password: 'Abcdefg1', confirm: 'Abcdefg1' });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('nav-user')).toBeVisible();
  });

  test('TC-AUTH-13: boundary - name of exactly 2 chars is accepted', async ({ page }) => {
    await register(page, { name: 'Al' });
    await expect(page.getByTestId('nav-user')).toHaveText('Al');
  });
});

test.describe('Login / logout', () => {
  test('TC-AUTH-14: registered user can log in', async ({ page, request }) => {
    const u = await apiRegister(request, { name: 'Bob Buyer' });
    await loginViaUI(page, u);
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('nav-user')).toHaveText('Bob Buyer');
  });

  test('TC-AUTH-15: wrong password is rejected with a generic message', async ({ page, request }) => {
    const u = await apiRegister(request);
    await loginViaUI(page, { email: u.email, password: 'WrongPass1' });
    await expect(page.getByTestId('form-error')).toHaveText('Invalid email or password');
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });

  test('TC-AUTH-16: unknown email gives the same generic message (no user enumeration)', async ({ page }) => {
    await loginViaUI(page, { email: 'nobody@test.com', password: 'Passw0rd1' });
    await expect(page.getByTestId('form-error')).toHaveText('Invalid email or password');
  });

  test('TC-AUTH-17: empty login form shows required message', async ({ page }) => {
    await page.goto('/login');
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('form-error')).toContainText('required');
  });

  test('TC-AUTH-18: login is case-insensitive on email', async ({ page, request }) => {
    const u = await apiRegister(request);
    await loginViaUI(page, { email: u.email.toUpperCase(), password: u.password });
    await expect(page.getByTestId('nav-user')).toBeVisible();
  });

  test('TC-AUTH-19: logout clears the session and protected pages redirect to login', async ({ page, request }) => {
    const u = await apiRegister(request);
    await loginViaUI(page, u);
    await page.getByTestId('logout-btn').click();
    await expect(page).toHaveURL(/\/login/);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/login/);
  });

  test('TC-AUTH-20: session survives a page reload', async ({ page, request }) => {
    const u = await apiRegister(request, { name: 'Reload Rita' });
    await loginViaUI(page, u);
    await expect(page.getByTestId('nav-user')).toHaveText('Reload Rita'); // wait for login to finish
    await page.reload();
    await expect(page.getByTestId('nav-user')).toHaveText('Reload Rita');
  });

  test('TC-AUTH-21: login redirects back to the page the user originally wanted', async ({ page, request }) => {
    const u = await apiRegister(request);
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/login\?next=%2Forders/);
    await page.getByTestId('login-email').fill(u.email);
    await page.getByTestId('login-password').fill(u.password);
    await page.getByTestId('login-submit').click();
    await expect(page).toHaveURL(/\/orders$/);
  });

  test('TC-AUTH-22: unknown route shows 404 page', async ({ page }) => {
    await page.goto('/this-does-not-exist');
    await expect(page.getByTestId('not-found')).toBeVisible();
  });

  test('TC-AUTH-23: API health endpoint is reachable', async ({ request }) => {
    expect((await request.get(`${API}/health`)).ok()).toBeTruthy();
  });
});

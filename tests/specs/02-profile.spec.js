// Requirement area: editing an existing record (user profile) -> database update.
import { test, expect } from '@playwright/test';
import { resetDb, apiRegister, setSession, loginViaUI, API, auth } from '../helpers.js';

let user;
test.beforeEach(async ({ request, page }) => {
  await resetDb(request);
  user = await apiRegister(request, { name: 'Profile Pat' });
  await setSession(page, user);
  await page.goto('/profile');
});

test('TC-PROF-01: user can update name, phone and address; change persists in the database', async ({ page, request }) => {
  await page.getByTestId('profile-name').fill('Pat Updated');
  await page.getByTestId('profile-phone').fill('9876543210');
  await page.getByTestId('profile-address').fill('42 Lake Road, Pune');
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-msg')).toHaveText('Profile updated');
  await expect(page.getByTestId('nav-user')).toHaveText('Pat Updated');
  const me = await (await request.get(`${API}/auth/me`, { headers: auth(user) })).json();
  expect(me.user).toMatchObject({ name: 'Pat Updated', phone: '9876543210', address: '42 Lake Road, Pune' });
});

test('TC-PROF-02: validation - name too short', async ({ page }) => {
  await page.getByTestId('profile-name').fill('P');
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-msg')).toContainText('at least 2');
});

test('TC-PROF-03: validation - phone must be 10 digits', async ({ page }) => {
  await page.getByTestId('profile-phone').fill('12345');
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-msg')).toContainText('10 digits');
});

test('TC-PROF-04: password can be changed and the new password works for login', async ({ page }) => {
  await page.getByTestId('profile-currentPassword').fill(user.password);
  await page.getByTestId('profile-newPassword').fill('NewPassw0rd9');
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-msg')).toHaveText('Profile updated');
  await page.getByTestId('logout-btn').click();
  await loginViaUI(page, { email: user.email, password: 'NewPassw0rd9' });
  await expect(page.getByTestId('nav-user')).toBeVisible();
});

test('TC-PROF-05: wrong current password blocks the password change', async ({ page }) => {
  await page.getByTestId('profile-currentPassword').fill('WrongPass1');
  await page.getByTestId('profile-newPassword').fill('NewPassw0rd9');
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-msg')).toContainText('Current password is incorrect');
});

test('TC-PROF-06: weak new password is rejected', async ({ page }) => {
  await page.getByTestId('profile-currentPassword').fill(user.password);
  await page.getByTestId('profile-newPassword').fill('short');
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-msg')).toContainText('8+ characters');
});

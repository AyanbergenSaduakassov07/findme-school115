import { expect, test } from './fixtures';

test('admin shows the login form when signed out', async ({ page }) => {
  await page.goto('/admin');

  await expect(page.getByRole('heading', { name: 'Вход', level: 1, exact: true })).toBeVisible();
  await expect(page.getByLabel('Логин', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Пароль', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Войти', exact: true })).toBeVisible();
});

test('admin can sign in, see the dashboard, and sign out', async ({ page }) => {
  const username = process.env.E2E_ADMIN_USER ?? '';
  const password = process.env.E2E_ADMIN_PASS ?? '';
  test.skip(!username || !password, 'Set E2E_ADMIN_USER and E2E_ADMIN_PASS for an existing local admin.');

  await page.goto('/admin');
  await page.getByLabel('Логин', { exact: true }).fill(username);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Сводка', level: 1, exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Выйти(?:\s|$)/ }).click();

  await expect(page.getByRole('heading', { name: 'Вход', level: 1, exact: true })).toBeVisible();
});

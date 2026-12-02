import { expect, test } from './fixtures';

test('submitting a lost report reveals a code that finds the report on the tracking page', async ({ page }) => {
  const title = `Тестовый рюкзак ${crypto.randomUUID()}`;
  const [config] = await Promise.all([
    page.waitForResponse('**/api/public/config'),
    page.goto('/report/lost'),
  ]);
  expect(config.ok()).toBe(true);

  await page.getByLabel('Категория', { exact: true }).selectOption({ label: 'Рюкзаки и сумки' });
  await page.getByLabel('Наименование вещи', { exact: true }).fill(title);

  const { turnstileSiteKey } = await config.json() as { turnstileSiteKey: string };
  if (turnstileSiteKey) {
    await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/\S+/, { timeout: 15_000 });
  }
  await page.getByRole('button', { name: 'Отправить', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Заявка отправлена', exact: true })).toBeVisible();
  const code = page.getByText(/^[0-9A-HJKMNP-TV-Z]{5}(?:-[0-9A-HJKMNP-TV-Z]{5}){3}$/);
  await expect(code).toBeVisible();
  const token = await code.innerText();

  await page.goto('/track');
  await page.getByLabel('Код отслеживания', { exact: true }).fill(token);
  await page.getByRole('button', { name: 'Проверить', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Заявка о потере', level: 2, exact: true })).toBeVisible();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
});

import { expect, test } from './fixtures';

test('home opens the catalog and a nonsense search returns no results', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Бюро находок школы № 115', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Весь каталог', exact: true }).click();
  await expect(page).toHaveURL('/catalog');
  await expect(page.getByRole('heading', { name: 'Найденные вещи', level: 1 })).toBeVisible();

  const query = 'zzqvxxnonexistentfindmeitemzzqvxx';
  const search = page.getByRole('searchbox', { name: 'Поиск', exact: true });
  await search.fill(query);
  await search.press('Enter');
  await expect(page).toHaveURL(`/catalog?q=${query}`);
  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await expect(page.getByText('Измените запрос или сбросьте фильтры. Вы также можете оставить заявку о потере.', { exact: true })).toBeVisible();
});

test('switching from Russian to Kazakh updates the document language and navigation', async ({ page }) => {
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'ru');
  await expect(page.getByRole('navigation', { name: 'Меню' }).getByRole('link', { name: 'Находки', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'ҚАЗ', exact: true }).click();

  await expect(html).toHaveAttribute('lang', 'kk');
  await expect(page.getByRole('navigation', { name: 'Мәзір' }).getByRole('link', { name: 'Табылған заттар', exact: true })).toBeVisible();
});

test.describe('mobile layout', () => {
  const viewport = { width: 360, height: 740 };
  test.use({ viewport });

  const pages = [
    ['/', 'Бюро находок школы № 115'],
    ['/catalog', 'Найденные вещи'],
    // The short URLs currently render the router's fallback.
    ['/report/lost', 'Заявка о потере'],
    ['/report/found', 'Сообщение о находке'],
    ['/track', 'Статус заявки'],
    ['/point', 'Пункт выдачи'],
  ] as const;

  for (const [path, heading] of pages) {
    test(`${path} has no horizontal overflow at 360×740`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: heading, level: 1, exact: true })).toBeVisible();

      // String form: the worker tsconfig has no DOM lib.
      const scrollWidth = await page.evaluate<number>('document.fonts.ready.then(() => document.documentElement.scrollWidth)');
      expect(scrollWidth).toBeLessThanOrEqual(viewport.width);
    });
  }
});

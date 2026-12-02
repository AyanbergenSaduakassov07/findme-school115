import { expect, test as base } from '@playwright/test';

export { expect };

export const test = base.extend<{ checkConsole: void }>({
  checkConsole: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        const source = message.location().url || page.url();
        // A signed-out /admin asks /api/auth/me and gets the expected 401; Chromium logs that as an error.
        if (source.endsWith('/api/auth/me') && message.text().includes('401')) return;
        errors.push(`${source}: ${message.text()}`);
      }
    });

    await use();

    expect(errors, 'Browser console errors').toEqual([]);
  }, { auto: true }],
});

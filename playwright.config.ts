import { defineConfig } from '@playwright/test';

const baseURL = 'http://localhost:8787';

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results/e2e',
  use: {
    baseURL,
    locale: 'ru-RU',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: 'pnpm build && npx wrangler dev --port 8787',
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});

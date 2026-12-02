import { defineConfig } from 'vitest/config';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-pool-workers';
import path from 'node:path';

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(import.meta.dirname, 'migrations'));
  const mediaMigrations = await readD1Migrations(path.join(import.meta.dirname, 'migrations-media'));
  return {
    resolve: { alias: { '@shared': path.join(import.meta.dirname, 'shared') } },
    test: {
      projects: [
        {
          resolve: { alias: { '@shared': path.join(import.meta.dirname, 'shared') } },
          test: { name: 'unit', include: ['tests/unit/**/*.test.ts'], environment: 'node' },
        },
        {
          resolve: { alias: { '@shared': path.join(import.meta.dirname, 'shared') } },
          plugins: [
            cloudflareTest({
              main: './worker/index.ts',
              wrangler: { configPath: './wrangler.jsonc' },
              miniflare: {
                bindings: {
                  TEST_MIGRATIONS: migrations,
                  TEST_MEDIA_MIGRATIONS: mediaMigrations,
                  ADMIN_BOOTSTRAP_TOKEN: 'test-bootstrap-token-0123456789',
                  IP_HASH_SALT: 'test-salt',
                  GROQ_API_KEY: '',
                  OPENROUTER_API_KEY: '',
                  TURNSTILE_SECRET: '', // .dev.vars may hold a real/test secret; tests exercise the no-captcha path
                },
              },
            }),
          ],
          test: { name: 'integration', include: ['tests/integration/**/*.test.ts'], setupFiles: ['tests/integration/setup.ts'] },
        },
      ],
    },
  };
});

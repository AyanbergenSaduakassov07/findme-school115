# FindMe production deployment

**Never reset or re-create either production database. Never seed demo data into production.**

## Prerequisites and Cloudflare resources

- Use Node.js 22.12 or newer and pnpm. Run `pnpm install --frozen-lockfile` from the project root.
- Authenticate Wrangler to the Cloudflare account that owns the production Worker and both D1 databases.
- In `wrangler.jsonc`, use the `production` environment for the `findme` Worker. Verify the existing D1 bindings and IDs against the account.

| Binding | D1 database | Migration directory |
| --- | --- | --- |
| `DB` | `findme-prod` | `migrations/` |
| `MEDIA_DB` | `findme-prod-media` | `migrations-media/` |

- Use a Turnstile widget authorized for the production hostname. Set its public site key in `TURNSTILE_SITE_KEY` and confirm `PUBLIC_URL` matches the production origin. Keep `DEMO_MODE` at `0`.
- The configured cron `0 21 * * *` runs daily at 21:00 UTC. It releases expired pickup reservations and cleans up old counters, sessions, and AI usage records. It deletes resolved or closed lost reports and rejected found reports, along with their photos, after the configured report retention period of 180 days by default.

## Production secrets

Enter each value at the Wrangler prompt. Set `ADMIN_BOOTSTRAP_TOKEN` for first-time setup only.

```sh
npx wrangler secret put ADMIN_BOOTSTRAP_TOKEN --env production
npx wrangler secret put IP_HASH_SALT --env production
npx wrangler secret put TURNSTILE_SECRET --env production
```

Set `GROQ_API_KEY` only if you want to enable the configured Groq integration.

```sh
npx wrangler secret put GROQ_API_KEY --env production
```

## Migrate and deploy

Apply pending migrations to both databases before deploying.

```sh
npx wrangler d1 migrations apply findme-prod --remote --env production
npx wrangler d1 migrations apply findme-prod-media --remote --env production
pnpm deploy:production
```

The deploy script builds the frontend, checks for pending migrations on `DB`, and deploys the Worker. Apply `MEDIA_DB` migrations explicitly. [Cloudflare D1 migration commands](https://developers.cloudflare.com/d1/wrangler-commands/#d1-migrations-apply)

## Post-deploy checklist

- On first setup, open `/admin`. On **Первый администратор**, enter the bootstrap code in **Код настройки** and select **Создать администратора** after filling in the login and password fields. Confirm that the admin panel opens.
- Remove the bootstrap secret immediately after the account is created.

  ```sh
  npx wrangler secret delete ADMIN_BOOTSTRAP_TOKEN --env production
  ```

- In **Настройки → Данные школы**, enter the verified school name, city, address, desk location, and hours in the applicable fields. Add the actual storage slots in **Настройки → Места хранения** and confirm they appear under **Хранение**.
- Check that the public catalog and **Пункт выдачи** load, that Turnstile appears on a public form, and that the daily cron is listed for `findme`.

## Rollback

Choose a known-good Worker version that supports the current D1 schemas. Substitute its version ID below.

```sh
npx wrangler rollback VERSION_ID --env production
```

Verify the catalog and admin sign-in after rollback. Address schema issues through forward migrations. [Cloudflare Worker rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

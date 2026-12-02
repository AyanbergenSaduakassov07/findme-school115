import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import type { AppEnv, Env } from './env';
import { HttpError } from './lib/http';
import { clientHash, onError, requireAdmin, securityHeaders } from './middleware';
import adminItems from './routes/admin-items';
import adminSystem from './routes/admin-system';
import adminWorkflow from './routes/admin-workflow';
import auth from './routes/auth';
import media from './routes/media';
import pub from './routes/public';
import { runMaintenance } from './services/maintenance';

const app = new Hono<AppEnv>();

app.use('*', securityHeaders);
// Rejects cross-origin form posts; JSON posts from other origins already fail CORS preflight,
// and the session cookie is SameSite=Strict.
app.use('/api/*', csrf());
app.use('/api/*', clientHash);

app.get('/api/health', (c) => c.json({ ok: true, env: c.env.APP_ENV }));
app.route('/api/public', pub);
app.route('/api/auth', auth);
app.use('/api/admin/*', requireAdmin);
app.route('/api/admin/items', adminItems);
app.route('/api/admin', adminWorkflow);
app.route('/api/admin', adminSystem);
app.route('/media', media);

app.all('/api/*', () => {
  throw new HttpError(404, 'not_found');
});
app.onError(onError);

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runMaintenance(env));
  },
} satisfies ExportedHandler<Env>;

export { app };

import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { bootstrapSchema, changePasswordSchema, loginSchema } from '@shared/schemas';
import { sha256Hex } from '@shared/tokens';
import { SESSION_TTL_HOURS } from '@shared/constants';
import type { AppEnv } from '../env';
import { HttpError, nowIso, readJson } from '../lib/http';
import { SESSION_COOKIE, requireAdmin } from '../middleware';
import { DUMMY_HASH, createSession, hashPassword, revokeAllSessions, revokeSession, verifyPassword } from '../services/auth';
import { LIMITS, assertUnderLimit, auditStmt, hit } from '../services/guards';

const auth = new Hono<AppEnv>();

const cookieOpts = { prefix: 'host', path: '/', secure: true, httpOnly: true, sameSite: 'Strict', maxAge: SESSION_TTL_HOURS * 3600 } as const;

auth.get('/bootstrap', async (c) => {
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM admin_users').first<{ n: number }>();
  return c.json({ available: Boolean(c.env.ADMIN_BOOTSTRAP_TOKEN) && (n?.n ?? 0) === 0 });
});

/** One-time creation of the first admin. Needs the ADMIN_BOOTSTRAP_TOKEN secret and an empty admin table. */
auth.post('/bootstrap', async (c) => {
  await hit(c.env.DB, LIMITS.bootstrap, c.get('clientHash'));
  const input = await readJson(c, bootstrapSchema);
  const secret = c.env.ADMIN_BOOTSTRAP_TOKEN;
  if (!secret) throw new HttpError(403, 'bootstrap_disabled');
  if ((await sha256Hex(input.bootstrapToken)) !== (await sha256Hex(secret))) throw new HttpError(403, 'bootstrap_denied');
  const hash = await hashPassword(input.password);
  // Conditional insert: succeeds only while no admin exists (race-safe).
  const r = await c.env.DB.prepare(
    'INSERT INTO admin_users (username, password_hash) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM admin_users)',
  ).bind(input.username, hash).run();
  if (r.meta.changes === 0) throw new HttpError(409, 'already_bootstrapped');
  await auditStmt(c.env.DB, null, 'admin.bootstrap', 'admin_user', input.username).run();
  return c.json({ ok: true }, 201);
});

auth.post('/login', async (c) => {
  const input = await readJson(c, loginSchema);
  const clientHash = c.get('clientHash');
  await assertUnderLimit(c.env.DB, LIMITS.login, clientHash);
  const usernameHash = await sha256Hex(input.username.toLowerCase());
  await assertUnderLimit(c.env.DB, LIMITS.loginUser, usernameHash);
  const user = await c.env.DB.prepare('SELECT id, username, password_hash FROM admin_users WHERE username = ?')
    .bind(input.username).first<{ id: number; username: string; password_hash: string }>();
  const ok = await verifyPassword(input.password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) {
    await Promise.all([
      hit(c.env.DB, LIMITS.login, clientHash),
      hit(c.env.DB, LIMITS.loginUser, usernameHash),
    ]);
    await auditStmt(c.env.DB, null, 'admin.login_failed', 'admin_user', null).run();
    throw new HttpError(401, 'invalid_credentials');
  }
  const { token } = await createSession(c.env.DB, user.id);
  setCookie(c, SESSION_COOKIE, token, cookieOpts);
  await auditStmt(c.env.DB, user.id, 'admin.login', 'admin_user', user.id).run();
  return c.json({ admin: { id: user.id, username: user.username } });
});

auth.post('/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE, 'host');
  if (token) await revokeSession(c.env.DB, token);
  deleteCookie(c, SESSION_COOKIE, { prefix: 'host', path: '/', secure: true });
  return c.json({ ok: true });
});

auth.get('/me', requireAdmin, (c) => c.json({ admin: c.get('admin') }));

auth.post('/password', requireAdmin, async (c) => {
  const admin = c.get('admin');
  const input = await readJson(c, changePasswordSchema);
  await hit(c.env.DB, LIMITS.passwordChange, c.get('clientHash'));
  const row = await c.env.DB.prepare('SELECT password_hash FROM admin_users WHERE id = ?').bind(admin.id).first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(input.currentPassword, row.password_hash))) throw new HttpError(403, 'invalid_credentials');
  await c.env.DB.prepare('UPDATE admin_users SET password_hash = ?, password_changed_at = ? WHERE id = ?')
    .bind(await hashPassword(input.newPassword), nowIso(), admin.id).run();
  await revokeAllSessions(c.env.DB, admin.id);
  const { token } = await createSession(c.env.DB, admin.id);
  setCookie(c, SESSION_COOKIE, token, cookieOpts);
  await auditStmt(c.env.DB, admin.id, 'admin.password_changed', 'admin_user', admin.id).run();
  return c.json({ ok: true });
});

export default auth;

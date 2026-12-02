import type { Context, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { sha256Hex } from '@shared/tokens';
import type { AppEnv } from './env';
import { HttpError } from './lib/http';
import { getSessionAdmin } from './services/auth';

export const SESSION_COOKIE = 'fm_session'; // sent as __Host-fm_session (prefix: 'host')

export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('X-Frame-Options', 'DENY');
  if (c.req.path.startsWith('/api/')) c.header('Cache-Control', 'no-store');
};

/** Salted hash of the client IP: used for rate limits and AI quotas; the raw IP is never stored. */
export const clientHash: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.env.IP_HASH_SALT && c.env.APP_ENV === 'production') throw new HttpError(503, 'not_configured');
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  c.set('clientHash', (await sha256Hex(`${c.env.IP_HASH_SALT ?? 'dev-salt'}:${ip}`)).slice(0, 32));
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE, 'host');
  const admin = token ? await getSessionAdmin(c.env.DB, token) : null;
  if (!admin) throw new HttpError(401, 'unauthorized');
  c.set('admin', admin);
  await next();
};

export function onError(err: Error, c: Context<AppEnv>): Response {
  if (err instanceof HttpError) {
    return c.json({ error: { code: err.code, message: err.message } }, err.status);
  }
  if (err instanceof HTTPException) {
    // Raised by hono middleware (e.g. csrf -> 403).
    return c.json({ error: { code: err.status === 403 ? 'forbidden' : 'http_error', message: err.message } }, err.status);
  }
  // Log only the error type/message: request bodies may hold private claim evidence.
  console.error('unhandled', err.name, err.message);
  return c.json({ error: { code: 'internal', message: 'Internal error' } }, 500);
}

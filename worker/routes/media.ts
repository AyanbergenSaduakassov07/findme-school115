import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv } from '../env';
import { HttpError } from '../lib/http';
import { SESSION_COOKIE } from '../middleware';
import { getSessionAdmin } from '../services/auth';
import { getStorage } from '../services/storage';

const media = new Hono<AppEnv>();

/** Item photos of published items are public; report photos and unpublished items need an admin session. */
media.get('/:prefix{item|report}/:id{[0-9A-Z]{16}}', async (c) => {
  const key = `${c.req.param('prefix')}/${c.req.param('id')}`;
  let isPublic = false;
  if (key.startsWith('item/')) {
    const row = await c.env.DB.prepare(
      "SELECT 1 FROM item_images im JOIN items i ON i.id = im.item_id WHERE im.media_key = ? AND i.is_published = 1 AND i.status IN ('in_storage','reserved')",
    ).bind(key).first();
    isPublic = Boolean(row);
  }
  if (!isPublic) {
    const token = getCookie(c, SESSION_COOKIE, 'host');
    if (!token || !(await getSessionAdmin(c.env.DB, token))) throw new HttpError(404, 'not_found');
  }
  const obj = await getStorage(c.env).get(key);
  if (!obj) throw new HttpError(404, 'not_found');
  return new Response(obj.bytes, {
    headers: {
      'Content-Type': obj.contentType,
      'Cache-Control': isPublic ? 'public, max-age=86400' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  });
});

export default media;

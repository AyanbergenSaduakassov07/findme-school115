import { Hono, type Context } from 'hono';
import { MEDIA_LIMITS } from '@shared/constants';
import {
  catalogQuerySchema, chatSchema, claimSchema, foundReportSchema, lostReportSchema, tagCreateSchema, trackSchema,
} from '@shared/schemas';
import { newTagId, newTrackingToken } from '@shared/tokens';
import type { AppEnv } from '../env';
import { HttpError, parse, readForm, readJson } from '../lib/http';
import { claimantCancel, createClaim, track } from '../services/claims';
import { LIMITS, hit, verifyTurnstile } from '../services/guards';
import { getPublicItemRow, imagesFor, listPublicItems, toPublicItem, type ItemRow } from '../services/items';
import { createFoundReport, createLostReport, tokenHash } from '../services/reports';
import { getSettings, listCategories, listLocations } from '../services/settings';
import { publicStats } from '../services/stats';
import { runAssistant } from '../services/ai/assistant';
import { aiConfigured } from '../services/ai/provider';
import { runVisualSearch } from '../services/ai/vision';
import { getStorage, storeImage, validateImage } from '../services/storage';

const pub = new Hono<AppEnv>();

const isDemo = (c: Context<AppEnv>) => c.env.DEMO_MODE === '1';
const ip = (c: Context<AppEnv>) => c.req.header('cf-connecting-ip');

const PUBLIC_SETTINGS = [
  'school_name_ru', 'school_name_kk', 'city_ru', 'city_kk', 'address',
  'point_location_ru', 'point_location_kk', 'point_hours_ru', 'point_hours_kk', 'pickup_ttl_hours', 'retention_days_reports',
];

pub.get('/config', async (c) => {
  const [settings, categories, locations] = await Promise.all([getSettings(c.env.DB), listCategories(c.env.DB), listLocations(c.env.DB)]);
  return c.json({
    school: Object.fromEntries(PUBLIC_SETTINGS.map((k) => [k, settings[k] ?? ''])),
    categories: categories.map(({ aliases: _a, ...rest }) => rest),
    locations,
    turnstileSiteKey: c.env.TURNSTILE_SECRET ? c.env.TURNSTILE_SITE_KEY : '',
    demo: isDemo(c),
    ai: { enabled: aiConfigured(c.env) },
  });
});

pub.get('/items', async (c) => {
  const q = parse(catalogQuerySchema, c.req.query());
  return c.json(await listPublicItems(c.env.DB, q));
});

pub.get('/items/:code', async (c) => {
  const row = await getPublicItemRow(c.env.DB, c.req.param('code').toUpperCase());
  if (!row) throw new HttpError(404, 'not_found');
  const imgs = await imagesFor(c.env.DB, [row.id]);
  return c.json({ item: toPublicItem(row, imgs.get(row.id) ?? []) });
});

pub.get('/items/:code/similar', async (c) => {
  const row = await getPublicItemRow(c.env.DB, c.req.param('code').toUpperCase());
  if (!row) throw new HttpError(404, 'not_found');
  const { results } = await c.env.DB.prepare(
    `SELECT * FROM items WHERE is_published = 1 AND status IN ('in_storage','reserved') AND id != ? AND category = ?
     ORDER BY (primary_color = ?) DESC, abs(julianday(found_on) - julianday(?)) ASC LIMIT 4`,
  ).bind(row.id, row.category, row.primary_color, row.found_on).all<ItemRow>();
  const imgs = await imagesFor(c.env.DB, results.map((r) => r.id));
  return c.json({ items: results.map((r) => toPublicItem(r, imgs.get(r.id) ?? [])) });
});

pub.get('/stats', async (c) => c.json(await publicStats(c.env.DB, isDemo(c))));

/** Optional photo: validated, EXIF-free, ≤ maxStoredBytes (the client resizes before upload). */
async function optionalPhoto(c: Context<AppEnv>, file: File | null): Promise<string | null> {
  if (!file) return null;
  return storeImage(c.env, await validateImage(file, MEDIA_LIMITS.maxStoredBytes), 'report');
}

/** Stores the photo, runs the insert, and deletes the photo again if the insert fails (no orphans). */
async function withPhoto<T>(c: Context<AppEnv>, file: File | null, run: (key: string | null) => Promise<T>): Promise<T> {
  const key = await optionalPhoto(c, file);
  try {
    return await run(key);
  } catch (e) {
    if (key) await getStorage(c.env).delete(key).catch(() => undefined);
    throw e;
  }
}

pub.post('/lost-reports', async (c) => {
  await hit(c.env.DB, LIMITS.report, c.get('clientHash'));
  const { fields, file } = await readForm(c);
  const input = parse(lostReportSchema, fields);
  await verifyTurnstile(c.env, input.turnstileToken, ip(c));
  const issued = await withPhoto(c, file, (key) => createLostReport(c.env.DB, input, key));
  return c.json({ token: issued.token }, 201);
});

pub.post('/found-reports', async (c) => {
  await hit(c.env.DB, LIMITS.report, c.get('clientHash'));
  const { fields, file } = await readForm(c);
  const input = parse(foundReportSchema, fields);
  await verifyTurnstile(c.env, input.turnstileToken, ip(c));
  const issued = await withPhoto(c, file, (key) => createFoundReport(c.env.DB, input, key));
  return c.json({ token: issued.token }, 201);
});

pub.post('/claims', async (c) => {
  await hit(c.env.DB, LIMITS.claim, c.get('clientHash'));
  const input = await readJson(c, claimSchema);
  await verifyTurnstile(c.env, input.turnstileToken, ip(c));
  return c.json(await createClaim(c.env.DB, input.itemCode, input.evidence), 201);
});

// Tokens travel only in POST bodies so they never land in URLs, logs or history.
pub.post('/track', async (c) => {
  await hit(c.env.DB, LIMITS.track, c.get('clientHash'));
  const { token } = await readJson(c, trackSchema);
  return c.json(await track(c.env.DB, token));
});

pub.post('/track/cancel', async (c) => {
  await hit(c.env.DB, LIMITS.track, c.get('clientHash'));
  const { token } = await readJson(c, trackSchema);
  await claimantCancel(c.env.DB, token);
  return c.json({ ok: true });
});

pub.post('/tags', async (c) => {
  await hit(c.env.DB, LIMITS.tag, c.get('clientHash'));
  const input = await readJson(c, tagCreateSchema);
  await verifyTurnstile(c.env, input.turnstileToken, ip(c));
  const id = newTagId();
  const token = newTrackingToken();
  await c.env.DB.prepare('INSERT INTO qr_tags (id, owner_token_hash, label) VALUES (?, ?, ?)').bind(id, await tokenHash(token), input.label).run();
  return c.json({ tagId: id, token }, 201);
});

/** Finder scanned a personal tag: confirms it is active. Reveals nothing about the owner. */
pub.get('/tags/:id', async (c) => {
  const tag = await c.env.DB.prepare('SELECT id FROM qr_tags WHERE id = ? AND revoked_at IS NULL').bind(c.req.param('id').toUpperCase()).first();
  if (!tag) throw new HttpError(404, 'tag_not_found');
  return c.json({ active: true });
});

pub.post('/assistant', async (c) => {
  await hit(c.env.DB, LIMITS.assistant, c.get('clientHash'));
  return c.json(await runAssistant(c.env, await readJson(c, chatSchema), c.get('clientHash')));
});

pub.post('/visual-search', async (c) => {
  await hit(c.env.DB, LIMITS.vision, c.get('clientHash'));
  if (!aiConfigured(c.env)) throw new HttpError(503, 'ai_unavailable');
  const { file } = await readForm(c);
  if (!file) throw new HttpError(422, 'validation', 'photo: required');
  return c.json(await runVisualSearch(c.env, await validateImage(file, MEDIA_LIMITS.maxAnalyzeBytes), c.get('clientHash')));
});

export default pub;

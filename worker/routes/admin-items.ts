import { Hono } from 'hono';
import { z } from 'zod';
import { ITEM_STATUSES, MEDIA_LIMITS } from '@shared/constants';
import { itemInputSchema, itemTransitionSchema, publishSchema } from '@shared/schemas';
import { MANUAL_ITEM_TARGETS } from '@shared/states';
import type { AppEnv } from '../env';
import { HttpError, jsonParse, parse, readForm, readJson } from '../lib/http';
import { auditStmt, guardedAuditStmt, guardedBatch } from '../services/guards';
import { createItem, ftsQuery, getItemById, imagesFor, transitionStmt, updateItem, type ItemRow } from '../services/items';
import { matchItem } from '../services/matches';
import { getStorage, storeImage, validateImage } from '../services/storage';

const items = new Hono<AppEnv>();

const listQuery = z.object({
  status: z.enum(ITEM_STATUSES).optional().or(z.literal('').transform(() => undefined)),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
const ADMIN_PAGE = 50;

function toAdminItem(r: ItemRow, images: { url: string; width: number; height: number }[]) {
  return {
    id: r.id, code: r.code, titleRu: r.title_ru, titleKk: r.title_kk, descriptionPublic: r.description_public, category: r.category,
    primaryColor: r.primary_color, secondaryColors: jsonParse<string[]>(r.secondary_colors, []), attributes: jsonParse(r.attributes, {}),
    vision: jsonParse(r.vision, null), location: r.location, foundOn: r.found_on, storageSlot: r.storage_slot, status: r.status,
    isPublished: r.is_published === 1, privateNotes: r.private_notes, searchKeywords: r.search_keywords, isDemo: r.is_demo === 1, createdAt: r.created_at,
    updatedAt: r.updated_at, returnedAt: r.returned_at, images,
  };
}

const idParam = (raw: string) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(404, 'not_found');
  return id;
};

items.get('/', async (c) => {
  const q = parse(listQuery, c.req.query());
  const where: string[] = [];
  const binds: (string | number)[] = [];
  if (q.status) { where.push('status = ?'); binds.push(q.status); }
  const fts = q.q ? ftsQuery(q.q, 'or') : null;
  if (fts) { where.push('id IN (SELECT rowid FROM items_fts WHERE items_fts MATCH ?)'); binds.push(fts); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = (await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM items ${w}`).bind(...binds).first<{ n: number }>())?.n ?? 0;
  const { results } = await c.env.DB.prepare(`SELECT * FROM items ${w} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .bind(...binds, ADMIN_PAGE, (q.page - 1) * ADMIN_PAGE).all<ItemRow>();
  const imgs = await imagesFor(c.env.DB, results.map((r) => r.id));
  return c.json({ items: results.map((r) => toAdminItem(r, imgs.get(r.id) ?? [])), total, page: q.page, pageSize: ADMIN_PAGE });
});

items.get('/:id', async (c) => {
  const row = await getItemById(c.env.DB, idParam(c.req.param('id')));
  if (!row) throw new HttpError(404, 'not_found');
  const imgs = await imagesFor(c.env.DB, [row.id]);
  return c.json({ item: toAdminItem(row, imgs.get(row.id) ?? []) });
});

items.post('/', async (c) => {
  const admin = c.get('admin');
  const input = await readJson(c, itemInputSchema);
  const row = await createItem(c.env.DB, input);
  await auditStmt(c.env.DB, admin.id, 'item.create', 'item', row.id, { code: row.code }).run();
  return c.json({ item: toAdminItem(row, []) }, 201);
});

items.put('/:id', async (c) => {
  const admin = c.get('admin');
  const id = idParam(c.req.param('id'));
  const row = await updateItem(c.env.DB, id, await readJson(c, itemInputSchema));
  await auditStmt(c.env.DB, admin.id, 'item.update', 'item', id).run();
  if (row.status === 'in_storage' || row.status === 'draft') await matchItem(c.env.DB, id);
  const imgs = await imagesFor(c.env.DB, [id]);
  return c.json({ item: toAdminItem(row, imgs.get(id) ?? []) });
});

items.post('/:id/transition', async (c) => {
  const admin = c.get('admin');
  const id = idParam(c.req.param('id'));
  const { to, reason } = await readJson(c, itemTransitionSchema);
  const row = await getItemById(c.env.DB, id);
  if (!row) throw new HttpError(404, 'not_found');
  if (!MANUAL_ITEM_TARGETS[row.status].includes(to)) throw new HttpError(409, 'invalid_transition');
  await guardedBatch(c.env.DB, [
    transitionStmt(c.env.DB, id, row.status, to),
    guardedAuditStmt(c.env.DB, admin.id, `item.${to}`, 'item', id, 'EXISTS (SELECT 1 FROM items WHERE id = ? AND status = ?)', [id, to]),
  ]);
  if (reason) await auditStmt(c.env.DB, admin.id, 'item.note', 'item', id, { reason }).run();
  if (to === 'in_storage') await matchItem(c.env.DB, id);
  return c.json({ item: toAdminItem((await getItemById(c.env.DB, id))!, (await imagesFor(c.env.DB, [id])).get(id) ?? []) });
});

items.post('/:id/publish', async (c) => {
  const admin = c.get('admin');
  const id = idParam(c.req.param('id'));
  const { published } = await readJson(c, publishSchema);
  // Only stored/reserved items can be public.
  const r = await c.env.DB.prepare(
    "UPDATE items SET is_published = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND (? = 0 OR status IN ('in_storage','reserved'))",
  ).bind(published ? 1 : 0, id, published ? 1 : 0).run();
  if (r.meta.changes === 0) throw new HttpError(409, 'not_publishable');
  await auditStmt(c.env.DB, admin.id, published ? 'item.publish' : 'item.unpublish', 'item', id).run();
  return c.json({ ok: true });
});

items.post('/:id/images', async (c) => {
  const admin = c.get('admin');
  const id = idParam(c.req.param('id'));
  if (!(await getItemById(c.env.DB, id))) throw new HttpError(404, 'not_found');
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM item_images WHERE item_id = ?').bind(id).first<{ n: number }>();
  if ((count?.n ?? 0) >= MEDIA_LIMITS.maxImagesPerItem) throw new HttpError(409, 'too_many_images');
  const { fields, file } = await readForm(c);
  if (!file) throw new HttpError(422, 'photo_required');
  const key = await storeImage(c.env, await validateImage(file, MEDIA_LIMITS.maxStoredBytes), 'item');
  const dim = (v: string | undefined) => Math.max(0, Math.min(10_000, Math.round(Number(v) || 0)));
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO item_images (item_id, media_key, width, height, sort) VALUES (?, ?, ?, ?, ?)')
      .bind(id, key, dim(fields.width), dim(fields.height), count?.n ?? 0),
    auditStmt(c.env.DB, admin.id, 'item.image_add', 'item', id),
  ]);
  return c.json({ url: `/media/${key}` }, 201);
});

items.delete('/:id/images/:key{item/[0-9A-Z]{16}}', async (c) => {
  const admin = c.get('admin');
  const id = idParam(c.req.param('id'));
  const key = c.req.param('key');
  const r = await c.env.DB.prepare('DELETE FROM item_images WHERE item_id = ? AND media_key = ?').bind(id, key).run();
  if (r.meta.changes === 0) throw new HttpError(404, 'not_found');
  await getStorage(c.env).delete(key);
  await auditStmt(c.env.DB, admin.id, 'item.image_delete', 'item', id).run();
  return c.json({ ok: true });
});

export default items;

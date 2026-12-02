import { Hono } from 'hono';
import { z } from 'zod';
import { categoryInputSchema, locationInputSchema, settingsSchema, storageSlotInputSchema } from '@shared/schemas';
import type { AppEnv } from '../env';
import { HttpError, parse, readJson } from '../lib/http';
import { auditStmt } from '../services/guards';
import { getSettings, listCategories, listLocations } from '../services/settings';
import { publicStats } from '../services/stats';
import { getStorage } from '../services/storage';

const sys = new Hono<AppEnv>();

sys.get('/dashboard', async (c) => {
  const db = c.env.DB;
  const [counts] = await db.batch([
    db.prepare(`SELECT
      (SELECT COUNT(*) FROM items WHERE status = 'draft') AS drafts,
      (SELECT COUNT(*) FROM items WHERE status = 'in_storage') AS in_storage,
      (SELECT COUNT(*) FROM items WHERE status = 'reserved') AS reserved,
      (SELECT COUNT(*) FROM items WHERE status = 'in_storage' AND is_published = 0) AS unpublished,
      (SELECT COUNT(*) FROM claims WHERE status = 'pending') AS pending_claims,
      (SELECT COUNT(*) FROM found_reports WHERE status = 'pending') AS pending_found,
      (SELECT COUNT(*) FROM lost_reports WHERE status = 'open') AS open_lost,
      (SELECT COUNT(*) FROM matches WHERE status = 'suggested') AS suggested_matches,
      (SELECT COUNT(*) FROM items WHERE status = 'in_storage' AND found_on < date('now','-60 days')) AS stale_items`),
  ]);
  const stats = await publicStats(db, true);
  const storageBytes = await getStorage(c.env).usageBytes();
  return c.json({ counts: counts!.results[0], stats, storageBytes });
});

sys.get('/settings', async (c) => c.json({ settings: await getSettings(c.env.DB) }));

sys.put('/settings', async (c) => {
  const input = await readJson(c, settingsSchema);
  const entries = Object.entries(input);
  if (entries.length === 0) throw new HttpError(422, 'validation');
  await c.env.DB.batch([
    ...entries.map(([k, v]) => c.env.DB.prepare('INSERT INTO school_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(k, v)),
    auditStmt(c.env.DB, c.get('admin').id, 'settings.update', 'settings', null, { keys: entries.map(([k]) => k).join(',') }),
  ]);
  return c.json({ settings: await getSettings(c.env.DB) });
});

sys.get('/reference', async (c) => {
  const { results: slots } = await c.env.DB.prepare('SELECT code, zone, note, active FROM storage_slots ORDER BY code').all();
  return c.json({ categories: await listCategories(c.env.DB, false), locations: await listLocations(c.env.DB, false), slots });
});

sys.put('/categories', async (c) => {
  const v = await readJson(c, categoryInputSchema);
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO categories (slug, name_ru, name_kk, aliases, sort, active) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (slug) DO UPDATE SET name_ru = excluded.name_ru, name_kk = excluded.name_kk, aliases = excluded.aliases, sort = excluded.sort, active = excluded.active`)
      .bind(v.slug, v.nameRu, v.nameKk, JSON.stringify(v.aliases), v.sort, v.active ? 1 : 0),
    auditStmt(c.env.DB, c.get('admin').id, 'category.upsert', 'category', v.slug),
  ]);
  return c.json({ ok: true });
});

sys.put('/locations', async (c) => {
  const v = await readJson(c, locationInputSchema);
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO locations (slug, name_ru, name_kk, zone, sort, active) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (slug) DO UPDATE SET name_ru = excluded.name_ru, name_kk = excluded.name_kk, zone = excluded.zone, sort = excluded.sort, active = excluded.active`)
      .bind(v.slug, v.nameRu, v.nameKk, v.zone, v.sort, v.active ? 1 : 0),
    auditStmt(c.env.DB, c.get('admin').id, 'location.upsert', 'location', v.slug),
  ]);
  return c.json({ ok: true });
});

sys.put('/slots', async (c) => {
  const v = await readJson(c, storageSlotInputSchema);
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO storage_slots (code, zone, note, active) VALUES (?, ?, ?, ?)
      ON CONFLICT (code) DO UPDATE SET zone = excluded.zone, note = excluded.note, active = excluded.active`)
      .bind(v.code, v.zone, v.note, v.active ? 1 : 0),
    auditStmt(c.env.DB, c.get('admin').id, 'slot.upsert', 'storage_slot', v.code),
  ]);
  return c.json({ ok: true });
});

sys.get('/storage', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT s.code, s.zone, s.note, s.active, COUNT(i.id) AS items FROM storage_slots s
     LEFT JOIN items i ON i.storage_slot = s.code AND i.status IN ('in_storage','reserved','draft') GROUP BY s.code ORDER BY s.code`,
  ).all();
  const { results: unslotted } = await c.env.DB.prepare(
    "SELECT id, code, title_ru, status FROM items WHERE storage_slot IS NULL AND status IN ('in_storage','reserved','draft') ORDER BY id DESC LIMIT 100",
  ).all();
  return c.json({ slots: results, unslotted });
});

const auditQuery = z.object({ before: z.coerce.number().int().positive().optional() });

sys.get('/audit', async (c) => {
  const { before } = parse(auditQuery, c.req.query());
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.ts, a.action, a.entity, a.entity_id, a.meta, u.username FROM audit_logs a LEFT JOIN admin_users u ON u.id = a.admin_id
     ${before ? 'WHERE a.id < ?' : ''} ORDER BY a.id DESC LIMIT 100`,
  ).bind(...(before ? [before] : [])).all();
  return c.json({ entries: results });
});

/** Tables included in the JSON export. Admin password hashes and session tokens are never exported. */
const EXPORT_TABLES = [
  'categories', 'locations', 'storage_slots', 'items', 'item_images', 'lost_reports', 'qr_tags', 'found_reports',
  'claims', 'matches', 'school_settings', 'audit_logs',
] as const;

sys.get('/export.json', async (c) => {
  const data: Record<string, unknown[]> = {};
  for (const t of EXPORT_TABLES) data[t] = (await c.env.DB.prepare(`SELECT * FROM ${t}`).all()).results;
  await auditStmt(c.env.DB, c.get('admin').id, 'export.json', 'system', null).run();
  return c.body(JSON.stringify({ exportedAt: new Date().toISOString(), version: 1, data }), 200, {
    'Content-Type': 'application/json',
    'Content-Disposition': `attachment; filename="findme-export-${new Date().toISOString().slice(0, 10)}.json"`,
  });
});

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // Prefix formula-leading characters so spreadsheets do not execute them.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

sys.get('/export/items.csv', async (c) => {
  const cols = ['code', 'title_ru', 'title_kk', 'category', 'primary_color', 'location', 'found_on', 'storage_slot', 'status', 'is_published', 'is_demo', 'returned_at'];
  const { results } = await c.env.DB.prepare(`SELECT ${cols.join(', ')} FROM items ORDER BY id`).all<Record<string, unknown>>();
  const csv = [cols.join(','), ...results.map((r) => cols.map((k) => csvCell(r[k])).join(','))].join('\r\n');
  await auditStmt(c.env.DB, c.get('admin').id, 'export.csv', 'system', null).run();
  return c.body(`﻿${csv}`, 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="findme-items-${new Date().toISOString().slice(0, 10)}.csv"`,
  });
});

export default sys;

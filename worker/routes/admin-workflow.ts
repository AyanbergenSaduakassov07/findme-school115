import { Hono } from 'hono';
import { z } from 'zod';
import { CLAIM_STATUSES, FOUND_STATUSES, LOST_STATUSES, MATCH_STATUSES } from '@shared/constants';
import { decisionSchema, itemInputSchema, pickupCodeSchema, rejectSchema } from '@shared/schemas';
import { randomBase32 } from '@shared/tokens';
import type { AppEnv } from '../env';
import { HttpError, jsonParse, parse, readJson } from '../lib/http';
import { adminCancelClaim, approveClaim, completePickup, rejectClaim, verifyPickup } from '../services/claims';
import { LIMITS, auditStmt, guardedAuditStmt, guardedBatch, hit } from '../services/guards';
import { createItem, imagesFor, mediaUrl } from '../services/items';
import { matchItem, recomputeAll } from '../services/matches';
import { getStorage } from '../services/storage';

const wf = new Hono<AppEnv>();

const idParam = (raw: string) => {
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) throw new HttpError(404, 'not_found');
  return id;
};
const statusQuery = <T extends readonly [string, ...string[]]>(values: T) =>
  z.object({ status: z.enum(values).optional().or(z.literal('').transform(() => undefined)) });
const LIST_LIMIT = 200;

// ---------- lost reports ----------

wf.get('/lost-reports', async (c) => {
  const { status } = parse(statusQuery(LOST_STATUSES), c.req.query());
  const { results } = await c.env.DB.prepare(
    `SELECT l.id, l.category, l.title, l.description, l.color, l.lost_on, l.location, l.private_details, l.media_key, l.status, l.is_demo, l.created_at,
       (SELECT COUNT(*) FROM matches m WHERE m.lost_report_id = l.id AND m.status = 'suggested') AS suggestions
     FROM lost_reports l ${status ? 'WHERE l.status = ?' : ''} ORDER BY l.id DESC LIMIT ${LIST_LIMIT}`,
  ).bind(...(status ? [status] : [])).all<Record<string, unknown> & { media_key: string | null }>();
  return c.json({ reports: results.map(({ media_key, ...r }) => ({ ...r, photo: media_key ? mediaUrl(media_key) : null })) });
});

wf.post('/lost-reports/:id/status', async (c) => {
  const id = idParam(c.req.param('id'));
  const { status } = await readJson(c, z.object({ status: z.enum(['resolved', 'closed', 'open']) }));
  const r = await c.env.DB.prepare("UPDATE lost_reports SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?").bind(status, id).run();
  if (r.meta.changes === 0) throw new HttpError(404, 'not_found');
  await auditStmt(c.env.DB, c.get('admin').id, `lost.${status}`, 'lost_report', id).run();
  return c.json({ ok: true });
});

// ---------- found reports ----------

wf.get('/found-reports', async (c) => {
  const { status } = parse(statusQuery(FOUND_STATUSES), c.req.query());
  const { results } = await c.env.DB.prepare(
    `SELECT f.id, f.category, f.description, f.color, f.found_on, f.location, f.media_key, f.tag_id, f.status, f.decision_reason,
       f.is_demo, f.created_at, i.code AS item_code FROM found_reports f LEFT JOIN items i ON i.id = f.item_id
     ${status ? 'WHERE f.status = ?' : ''} ORDER BY f.id DESC LIMIT ${LIST_LIMIT}`,
  ).bind(...(status ? [status] : [])).all<Record<string, unknown> & { media_key: string | null }>();
  return c.json({ reports: results.map(({ media_key, ...r }) => ({ ...r, photo: media_key ? mediaUrl(media_key) : null })) });
});

/** Approve = the item physically arrived: create an inventory item (draft) from the admin-checked fields. */
wf.post('/found-reports/:id/approve', async (c) => {
  const admin = c.get('admin');
  const id = idParam(c.req.param('id'));
  const report = await c.env.DB.prepare("SELECT media_key FROM found_reports WHERE id = ? AND status = 'pending'").bind(id)
    .first<{ media_key: string | null }>();
  if (!report) throw new HttpError(409, 'not_pending');
  const item = await createItem(c.env.DB, await readJson(c, itemInputSchema));
  const stmts = [
    c.env.DB.prepare("UPDATE found_reports SET status = 'approved', item_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND status = 'pending'")
      .bind(item.id, id),
    guardedAuditStmt(c.env.DB, admin.id, 'found.approve', 'found_report', id, "EXISTS (SELECT 1 FROM found_reports WHERE id = ? AND item_id = ?)", [id, item.id]),
  ];
  try {
    await guardedBatch(c.env.DB, stmts);
  } catch (e) {
    await c.env.DB.prepare('DELETE FROM items WHERE id = ?').bind(item.id).run(); // undo orphan item on a lost race
    throw e;
  }
  if (report.media_key) {
    // Copy the report photo into the item so it can become public; the report original stays private.
    const storage = getStorage(c.env);
    const obj = await storage.get(report.media_key);
    if (obj) {
      const key = `item/${randomBase32(16)}`;
      await storage.put(key, obj.bytes, obj.contentType);
      await c.env.DB.prepare('INSERT INTO item_images (item_id, media_key) VALUES (?, ?)').bind(item.id, key).run();
    }
  }
  return c.json({ itemId: item.id, code: item.code }, 201);
});

wf.post('/found-reports/:id/reject', async (c) => {
  const { reason } = await readJson(c, rejectSchema);
  const id = idParam(c.req.param('id'));
  const r = await c.env.DB.prepare("UPDATE found_reports SET status = 'rejected', decision_reason = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND status = 'pending'")
    .bind(reason, id).run();
  if (r.meta.changes === 0) throw new HttpError(409, 'not_pending');
  await auditStmt(c.env.DB, c.get('admin').id, 'found.reject', 'found_report', id).run();
  return c.json({ ok: true });
});

// ---------- claims ----------

wf.get('/claims', async (c) => {
  const { status } = parse(statusQuery(CLAIM_STATUSES), c.req.query());
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.status, c.evidence, c.decision_reason, c.created_at, c.decided_at, c.completed_at, c.is_demo,
       i.id AS item_id, i.code AS item_code, i.title_ru AS item_title, i.private_notes AS item_private_notes, i.status AS item_status,
       (SELECT COUNT(*) FROM claims c2 WHERE c2.item_id = c.item_id AND c2.status = 'pending') AS competing
     FROM claims c JOIN items i ON i.id = c.item_id ${status ? 'WHERE c.status = ?' : ''} ORDER BY c.id DESC LIMIT ${LIST_LIMIT}`,
  ).bind(...(status ? [status] : [])).all();
  return c.json({ claims: results });
});

wf.post('/claims/:id/approve', async (c) => {
  const { reason } = await readJson(c, decisionSchema);
  await approveClaim(c.env.DB, c.get('admin').id, idParam(c.req.param('id')), reason);
  return c.json({ ok: true });
});

wf.post('/claims/:id/reject', async (c) => {
  const { reason } = await readJson(c, rejectSchema);
  await rejectClaim(c.env.DB, c.get('admin').id, idParam(c.req.param('id')), reason);
  return c.json({ ok: true });
});

wf.post('/claims/:id/cancel', async (c) => {
  await adminCancelClaim(c.env.DB, c.get('admin').id, idParam(c.req.param('id')));
  return c.json({ ok: true });
});

// ---------- pickup (admin only) ----------

wf.post('/pickup/verify', async (c) => {
  await hit(c.env.DB, LIMITS.pickup, c.get('clientHash'));
  const { code } = await readJson(c, pickupCodeSchema);
  return c.json(await verifyPickup(c.env.DB, code));
});

wf.post('/pickup/complete', async (c) => {
  await hit(c.env.DB, LIMITS.pickup, c.get('clientHash'));
  const { code } = await readJson(c, pickupCodeSchema);
  return c.json(await completePickup(c.env.DB, c.get('admin').id, code));
});

// ---------- smart matches ----------

wf.get('/matches', async (c) => {
  const { status } = parse(statusQuery(MATCH_STATUSES), c.req.query());
  const { results } = await c.env.DB.prepare(
    `SELECT m.id, m.score, m.features, m.algo_version, m.status, m.created_at,
       l.id AS lost_id, l.title AS lost_title, l.description AS lost_description, l.color AS lost_color, l.lost_on, l.location AS lost_location, l.status AS lost_status,
       i.id AS item_id, i.code AS item_code, i.title_ru AS item_title, i.primary_color AS item_color, i.found_on, i.location AS item_location, i.status AS item_status
     FROM matches m JOIN lost_reports l ON l.id = m.lost_report_id JOIN items i ON i.id = m.item_id
     WHERE m.status = ? ORDER BY m.score DESC LIMIT ${LIST_LIMIT}`,
  ).bind(status ?? 'suggested').all<Record<string, unknown> & { features: string; item_id: number }>();
  const imgs = await imagesFor(c.env.DB, [...new Set(results.map((r) => r.item_id))]);
  return c.json({ matches: results.map((r) => ({ ...r, features: jsonParse(r.features, {}), itemImage: imgs.get(r.item_id)?.[0]?.url ?? null })) });
});

wf.post('/matches/:id/:decision{confirm|dismiss}', async (c) => {
  const admin = c.get('admin');
  const id = idParam(c.req.param('id'));
  const to = c.req.param('decision') === 'confirm' ? 'confirmed' : 'dismissed';
  const stmts = [
    c.env.DB.prepare("UPDATE matches SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND status = 'suggested'").bind(to, id),
  ];
  if (to === 'confirmed') {
    stmts.push(c.env.DB.prepare("UPDATE lost_reports SET status = 'matched' WHERE id = (SELECT lost_report_id FROM matches WHERE id = ?) AND status = 'open'").bind(id));
  }
  stmts.push(guardedAuditStmt(c.env.DB, admin.id, `match.${to}`, 'match', id, 'EXISTS (SELECT 1 FROM matches WHERE id = ? AND status = ?)', [id, to]));
  await guardedBatch(c.env.DB, stmts);
  return c.json({ ok: true });
});

wf.post('/matches/recompute', async (c) => {
  const n = await recomputeAll(c.env.DB);
  await auditStmt(c.env.DB, c.get('admin').id, 'match.recompute', 'match', null, { suggestions: n }).run();
  return c.json({ suggestions: n });
});

wf.post('/items/:id/rematch', async (c) => c.json({ suggestions: await matchItem(c.env.DB, idParam(c.req.param('id'))) }));

export default wf;

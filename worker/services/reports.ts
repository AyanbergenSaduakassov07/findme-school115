import { newTrackingToken, normalizeToken, sha256Hex } from '@shared/tokens';
import type { FoundReportInput, LostReportInput } from '@shared/schemas';
import { HttpError } from '../lib/http';
import { matchLostReport } from './matches';

export interface Issued { token: string; id: number }

/** Tracking tokens are stored only as SHA-256 of their normalized form. */
export async function tokenHash(token: string): Promise<string> {
  const n = normalizeToken(token);
  if (!n) throw new HttpError(422, 'invalid_token');
  return sha256Hex(n);
}

export async function createLostReport(db: D1Database, input: LostReportInput, mediaKey: string | null, isDemo = false): Promise<Issued> {
  const token = newTrackingToken();
  const row = await db.prepare(
    `INSERT INTO lost_reports (token_hash, category, title, description, color, lost_on, location, private_details, media_key, is_demo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(
    await tokenHash(token), input.category, input.title, input.description, input.color, input.lostOn ?? null,
    input.location ?? null, input.privateDetails, mediaKey, isDemo ? 1 : 0,
  ).first<{ id: number }>();
  await matchLostReport(db, row!.id);
  return { token, id: row!.id };
}

export async function createFoundReport(db: D1Database, input: FoundReportInput, mediaKey: string | null): Promise<Issued> {
  if (input.tagId) {
    const tag = await db.prepare('SELECT id FROM qr_tags WHERE id = ? AND revoked_at IS NULL').bind(input.tagId).first();
    if (!tag) throw new HttpError(404, 'tag_not_found');
  }
  const token = newTrackingToken();
  const row = await db.prepare(
    `INSERT INTO found_reports (token_hash, category, description, color, found_on, location, media_key, tag_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(
    await tokenHash(token), input.category ?? null, input.description, input.color, input.foundOn ?? null,
    input.location ?? null, mediaKey, input.tagId ?? null,
  ).first<{ id: number }>();
  return { token, id: row!.id };
}

/** Owner of a personal QR tag sees found reports filed against it (status only, never the finder). */
export async function tagReports(db: D1Database, ownerTokenHash: string) {
  const tag = await db.prepare('SELECT id, label, created_at FROM qr_tags WHERE owner_token_hash = ? AND revoked_at IS NULL')
    .bind(ownerTokenHash).first<{ id: string; label: string; created_at: string }>();
  if (!tag) return null;
  const { results } = await db.prepare(
    `SELECT f.status, f.created_at, i.code AS item_code FROM found_reports f LEFT JOIN items i ON i.id = f.item_id AND i.is_published = 1
     WHERE f.tag_id = ? ORDER BY f.created_at DESC LIMIT 20`,
  ).bind(tag.id).all<{ status: string; created_at: string; item_code: string | null }>();
  return { tagId: tag.id, label: tag.label, createdAt: tag.created_at, reports: results };
}

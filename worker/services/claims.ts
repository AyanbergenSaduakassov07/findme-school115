import { DEFAULT_PICKUP_TTL_HOURS, type ClaimStatus } from '@shared/constants';
import { PICKUP_QR_PREFIX, derivePickupCode, newTrackingToken, normalizeToken, randomBase32, sha256Hex } from '@shared/tokens';
import { HttpError, addHours, nowIso } from '../lib/http';
import { guardedAuditStmt, guardedBatch } from './guards';
import { tagReports, tokenHash } from './reports';

const PICKUP_CODE_LEN = 10;

export async function createClaim(db: D1Database, itemCode: string, evidence: string): Promise<{ token: string }> {
  const item = await db.prepare("SELECT id FROM items WHERE code = ? AND is_published = 1 AND status = 'in_storage'")
    .bind(itemCode).first<{ id: number }>();
  if (!item) throw new HttpError(409, 'item_not_claimable');
  const token = newTrackingToken();
  await db.prepare('INSERT INTO claims (item_id, token_hash, evidence) VALUES (?, ?, ?)')
    .bind(item.id, await tokenHash(token), evidence).run();
  return { token };
}

async function pickupTtlHours(db: D1Database): Promise<number> {
  const r = await db.prepare("SELECT value FROM school_settings WHERE key = 'pickup_ttl_hours'").first<{ value: string }>();
  const n = Number(r?.value);
  return Number.isFinite(n) && n >= 1 && n <= 720 ? n : DEFAULT_PICKUP_TTL_HOURS;
}

/** pending → approved, item in_storage → reserved, pickup credential issued; atomic. */
export async function approveClaim(db: D1Database, adminId: number, claimId: number, reason: string): Promise<void> {
  const claim = await db.prepare('SELECT item_id FROM claims WHERE id = ?').bind(claimId).first<{ item_id: number }>();
  if (!claim) throw new HttpError(404, 'not_found');
  const ts = nowIso();
  await guardedBatch(db, [
    db.prepare("UPDATE claims SET status = 'approved', decision_reason = ?, decided_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'")
      .bind(reason, ts, ts, claimId),
    db.prepare("UPDATE items SET status = 'reserved', updated_at = ? WHERE id = ? AND status = 'in_storage'").bind(ts, claim.item_id),
    db.prepare(`INSERT INTO pickup_credentials (claim_id, nonce, expires_at) VALUES (?, ?, ?)`)
      .bind(claimId, randomBase32(16), addHours(await pickupTtlHours(db))),
    guardedAuditStmt(db, adminId, 'claim.approve', 'claim', claimId,
      "EXISTS (SELECT 1 FROM claims WHERE id = ? AND status = 'approved' AND decided_at = ?) AND EXISTS (SELECT 1 FROM items WHERE id = ? AND status = 'reserved')",
      [claimId, ts, claim.item_id]),
  ]);
}

export async function rejectClaim(db: D1Database, adminId: number, claimId: number, reason: string): Promise<void> {
  const ts = nowIso();
  await guardedBatch(db, [
    db.prepare("UPDATE claims SET status = 'rejected', decision_reason = ?, decided_at = ?, updated_at = ? WHERE id = ? AND status = 'pending'")
      .bind(reason, ts, ts, claimId),
    guardedAuditStmt(db, adminId, 'claim.reject', 'claim', claimId,
      "EXISTS (SELECT 1 FROM claims WHERE id = ? AND status = 'rejected' AND decided_at = ?)", [claimId, ts]),
  ]);
}

/** Cancel a pending or approved claim; an approved one releases the item back to storage. */
async function cancelClaim(db: D1Database, adminId: number | null, claimId: number, itemId: number, from: ClaimStatus): Promise<void> {
  const ts = nowIso();
  const stmts = [
    db.prepare("UPDATE claims SET status = 'cancelled', updated_at = ? WHERE id = ? AND status = ?").bind(ts, claimId, from),
  ];
  if (from === 'approved') {
    stmts.push(
      db.prepare("UPDATE items SET status = 'in_storage', updated_at = ? WHERE id = ? AND status = 'reserved'").bind(ts, itemId),
      db.prepare('UPDATE pickup_credentials SET revoked_at = ? WHERE claim_id = ? AND used_at IS NULL AND revoked_at IS NULL').bind(ts, claimId),
    );
  }
  stmts.push(guardedAuditStmt(db, adminId, 'claim.cancel', 'claim', claimId,
    "EXISTS (SELECT 1 FROM claims WHERE id = ? AND status = 'cancelled' AND updated_at = ?)", [claimId, ts]));
  await guardedBatch(db, stmts);
}

export async function adminCancelClaim(db: D1Database, adminId: number, claimId: number): Promise<void> {
  const c = await db.prepare('SELECT item_id, status FROM claims WHERE id = ?').bind(claimId).first<{ item_id: number; status: ClaimStatus }>();
  if (!c) throw new HttpError(404, 'not_found');
  if (c.status !== 'pending' && c.status !== 'approved') throw new HttpError(409, 'invalid_transition');
  await cancelClaim(db, adminId, claimId, c.item_id, c.status);
}

export async function claimantCancel(db: D1Database, token: string): Promise<void> {
  const c = await db.prepare('SELECT id, item_id, status FROM claims WHERE token_hash = ?')
    .bind(await tokenHash(token)).first<{ id: number; item_id: number; status: ClaimStatus }>();
  if (!c) throw new HttpError(404, 'not_found');
  if (c.status !== 'pending' && c.status !== 'approved') throw new HttpError(409, 'invalid_transition');
  await cancelClaim(db, null, c.id, c.item_id, c.status);
}

interface Credential { id: number; nonce: string; code_hash: string | null; expires_at: string }

async function activeCredential(db: D1Database, claimId: number): Promise<Credential | null> {
  return db.prepare(
    'SELECT id, nonce, code_hash, expires_at FROM pickup_credentials WHERE claim_id = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ? ORDER BY id DESC',
  ).bind(claimId, nowIso()).first<Credential>();
}

export type TrackResult =
  | { kind: 'lost'; status: string; title: string; createdAt: string; items: { code: string; title: string }[] }
  | { kind: 'found'; status: string; createdAt: string; itemCode: string | null }
  | { kind: 'claim'; status: string; createdAt: string; itemCode: string; itemTitle: string; reason: string;
      pickup: { code: string; qr: string; expiresAt: string } | null }
  | { kind: 'tag'; tagId: string; label: string; createdAt: string; reports: { status: string; created_at: string; item_code: string | null }[] };

/** One lookup for every token type. Only the token holder learns the pickup code; it is derived, never stored. */
export async function track(db: D1Database, token: string): Promise<TrackResult> {
  const normalized = normalizeToken(token);
  if (!normalized) throw new HttpError(422, 'invalid_token');
  const hash = await sha256Hex(normalized);

  const claim = await db.prepare(
    `SELECT c.id, c.status, c.created_at, c.decision_reason, i.code, i.title_ru FROM claims c JOIN items i ON i.id = c.item_id WHERE c.token_hash = ?`,
  ).bind(hash).first<{ id: number; status: string; created_at: string; decision_reason: string; code: string; title_ru: string }>();
  if (claim) {
    let pickup = null;
    if (claim.status === 'approved') {
      const cred = await activeCredential(db, claim.id);
      if (cred) {
        const code = await derivePickupCode(normalized, cred.nonce);
        if (!cred.code_hash) {
          await db.prepare('UPDATE pickup_credentials SET code_hash = ? WHERE id = ? AND code_hash IS NULL').bind(await sha256Hex(code), cred.id).run();
        }
        pickup = { code: code.match(/.{5}/g)!.join('-'), qr: `${PICKUP_QR_PREFIX}${code}`, expiresAt: cred.expires_at };
      }
    }
    return { kind: 'claim', status: claim.status, createdAt: claim.created_at, itemCode: claim.code, itemTitle: claim.title_ru,
      reason: claim.status === 'rejected' ? claim.decision_reason : '', pickup };
  }

  const lost = await db.prepare('SELECT id, status, title, created_at FROM lost_reports WHERE token_hash = ?')
    .bind(hash).first<{ id: number; status: string; title: string; created_at: string }>();
  if (lost) {
    // Only admin-confirmed matches to items that are public and still in storage.
    const { results } = await db.prepare(
      `SELECT i.code, i.title_ru AS title FROM matches m JOIN items i ON i.id = m.item_id
       WHERE m.lost_report_id = ? AND m.status = 'confirmed' AND i.is_published = 1 AND i.status = 'in_storage'`,
    ).bind(lost.id).all<{ code: string; title: string }>();
    return { kind: 'lost', status: lost.status, title: lost.title, createdAt: lost.created_at, items: results };
  }

  const found = await db.prepare(
    'SELECT f.status, f.created_at, i.code FROM found_reports f LEFT JOIN items i ON i.id = f.item_id AND i.is_published = 1 WHERE f.token_hash = ?',
  ).bind(hash).first<{ status: string; created_at: string; code: string | null }>();
  if (found) return { kind: 'found', status: found.status, createdAt: found.created_at, itemCode: found.code };

  const tag = await tagReports(db, hash);
  if (tag) return { kind: 'tag', ...tag };

  throw new HttpError(404, 'not_found');
}

/** Accepts "FINDME-PICKUP:CODE", "ABCDE-FGHJK" or raw code. */
export function parsePickupCode(input: string): string {
  const raw = input.trim().toUpperCase().startsWith(PICKUP_QR_PREFIX) ? input.trim().slice(PICKUP_QR_PREFIX.length) : input;
  const code = normalizeToken(raw, PICKUP_CODE_LEN);
  if (!code) throw new HttpError(422, 'invalid_code');
  return code;
}

export interface PickupInfo { claimId: number; itemId: number; itemCode: string; itemTitle: string; storageSlot: string | null; expiresAt: string }

/** Admin-only check. Does not consume the code. */
export async function verifyPickup(db: D1Database, input: string): Promise<PickupInfo> {
  const hash = await sha256Hex(parsePickupCode(input));
  const row = await db.prepare(
    `SELECT p.claim_id, p.expires_at, i.id AS item_id, i.code, i.title_ru, i.storage_slot FROM pickup_credentials p
     JOIN claims c ON c.id = p.claim_id JOIN items i ON i.id = c.item_id
     WHERE p.code_hash = ? AND p.used_at IS NULL AND p.revoked_at IS NULL AND p.expires_at > ? AND c.status = 'approved'`,
  ).bind(hash, nowIso()).first<{ claim_id: number; expires_at: string; item_id: number; code: string; title_ru: string; storage_slot: string | null }>();
  if (!row) throw new HttpError(404, 'code_not_valid');
  return { claimId: row.claim_id, itemId: row.item_id, itemCode: row.code, itemTitle: row.title_ru, storageSlot: row.storage_slot, expiresAt: row.expires_at };
}

/** Consumes the code: credential used, claim completed, item returned. Single-use by construction. */
export async function completePickup(db: D1Database, adminId: number, input: string): Promise<PickupInfo> {
  const info = await verifyPickup(db, input);
  const hash = await sha256Hex(parsePickupCode(input));
  const ts = nowIso();
  await guardedBatch(db, [
    db.prepare('UPDATE pickup_credentials SET used_at = ? WHERE code_hash = ? AND used_at IS NULL AND revoked_at IS NULL AND expires_at > ?')
      .bind(ts, hash, ts),
    db.prepare("UPDATE claims SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ? AND status = 'approved'")
      .bind(ts, ts, info.claimId),
    db.prepare("UPDATE items SET status = 'returned', returned_at = ?, is_published = 0, updated_at = ? WHERE id = ? AND status = 'reserved'")
      .bind(ts, ts, info.itemId),
    db.prepare(`UPDATE lost_reports SET status = 'resolved', updated_at = ? WHERE status IN ('open','matched')
       AND id IN (SELECT lost_report_id FROM matches WHERE item_id = ? AND status = 'confirmed')
       AND EXISTS (SELECT 1 FROM items WHERE id = ? AND status = 'returned' AND returned_at = ?)`)
      .bind(ts, info.itemId, info.itemId, ts),
    db.prepare("UPDATE claims SET status = 'rejected', decision_reason = 'item_returned', decided_at = ?, updated_at = ? WHERE item_id = ? AND status = 'pending'")
      .bind(ts, ts, info.itemId),
    guardedAuditStmt(db, adminId, 'pickup.complete', 'claim', info.claimId,
      "EXISTS (SELECT 1 FROM pickup_credentials WHERE code_hash = ? AND used_at = ?) AND EXISTS (SELECT 1 FROM items WHERE id = ? AND status = 'returned')",
      [hash, ts, info.itemId]),
  ]);
  return info;
}

/** Cron: approved claims whose pickup window lapsed release the item back to storage. */
export async function expirePickups(db: D1Database): Promise<number> {
  const { results } = await db.prepare(
    `SELECT c.id, c.item_id FROM claims c WHERE c.status = 'approved' AND NOT EXISTS (
       SELECT 1 FROM pickup_credentials p WHERE p.claim_id = c.id AND p.used_at IS NULL AND p.revoked_at IS NULL AND p.expires_at > ?)`,
  ).bind(nowIso()).all<{ id: number; item_id: number }>();
  for (const r of results) await cancelClaim(db, null, r.id, r.item_id, 'approved');
  return results.length;
}

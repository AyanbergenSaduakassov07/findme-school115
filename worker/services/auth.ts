import { sha256Hex, randomBase32 } from '@shared/tokens';
import { SESSION_TTL_HOURS } from '@shared/constants';
import type { AdminCtx } from '../env';
import { addHours, nowIso } from '../lib/http';

// Workers WebCrypto caps PBKDF2 at 100k iterations (see docs/SECURITY_MODEL.md).
const ITERATIONS = 100_000;
const enc = new TextEncoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${ITERATIONS}$${b64(salt)}$${b64(await pbkdf2(password, salt, ITERATIONS))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, iter, salt, hash] = stored.split('$');
  if (alg !== 'pbkdf2-sha256' || !iter || !salt || !hash) return false;
  const actual = await pbkdf2(password, unb64(salt), Math.min(Number(iter), ITERATIONS));
  const expected = unb64(hash);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i]! ^ expected[i]!;
  return diff === 0;
}

/** Verified against when the username does not exist, so timing does not reveal valid usernames. */
export const DUMMY_HASH = 'pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';

export async function createSession(db: D1Database, adminId: number): Promise<{ token: string; expiresAt: string }> {
  const token = randomBase32(52); // 260 bits
  const expiresAt = addHours(SESSION_TTL_HOURS);
  await db.prepare('INSERT INTO admin_sessions (token_hash, admin_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256Hex(token), adminId, expiresAt).run();
  return { token, expiresAt };
}

export async function getSessionAdmin(db: D1Database, token: string): Promise<AdminCtx | null> {
  const row = await db.prepare(
    `SELECT u.id, u.username FROM admin_sessions s JOIN admin_users u ON u.id = s.admin_id
     WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?`,
  ).bind(await sha256Hex(token), nowIso()).first<AdminCtx>();
  return row ?? null;
}

export async function revokeSession(db: D1Database, token: string): Promise<void> {
  await db.prepare('UPDATE admin_sessions SET revoked_at = ? WHERE token_hash = ?').bind(nowIso(), await sha256Hex(token)).run();
}

export async function revokeAllSessions(db: D1Database, adminId: number): Promise<void> {
  await db.prepare('UPDATE admin_sessions SET revoked_at = ? WHERE admin_id = ? AND revoked_at IS NULL').bind(nowIso(), adminId).run();
}

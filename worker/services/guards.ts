import type { Env } from '../env';
import { HttpError } from '../lib/http';

export interface Limit { bucket: string; max: number; windowSec: number }

export const LIMITS = {
  login: { bucket: 'login', max: 5, windowSec: 900 },
  loginUser: { bucket: 'login_user', max: 20, windowSec: 900 },
  bootstrap: { bucket: 'bootstrap', max: 5, windowSec: 900 },
  passwordChange: { bucket: 'password_change', max: 5, windowSec: 900 },
  report: { bucket: 'report', max: 6, windowSec: 3600 },
  claim: { bucket: 'claim', max: 6, windowSec: 3600 },
  track: { bucket: 'track', max: 30, windowSec: 600 },
  tag: { bucket: 'tag', max: 10, windowSec: 3600 },
  assistant: { bucket: 'assistant', max: 20, windowSec: 600 },
  vision: { bucket: 'vision', max: 6, windowSec: 600 },
  pickup: { bucket: 'pickup', max: 30, windowSec: 600 },
} satisfies Record<string, Limit>;

const currentWindowStart = (windowSec: number): number => Math.floor(Date.now() / 1000 / windowSec) * windowSec;

export async function assertUnderLimit(db: D1Database, limit: Limit, key: string): Promise<void> {
  const row = await db.prepare('SELECT count FROM rate_limit_counters WHERE bucket = ? AND key_hash = ? AND window_start = ?')
    .bind(limit.bucket, key, currentWindowStart(limit.windowSec)).first<{ count: number }>();
  if ((row?.count ?? 0) >= limit.max) throw new HttpError(429, 'rate_limited');
}

/** Fixed-window counter in D1; UPSERT … RETURNING is atomic. */
export async function hit(db: D1Database, limit: Limit, key: string): Promise<void> {
  const windowStart = currentWindowStart(limit.windowSec);
  const row = await db.prepare(
    `INSERT INTO rate_limit_counters (bucket, key_hash, window_start, count) VALUES (?, ?, ?, 1)
     ON CONFLICT (bucket, key_hash, window_start) DO UPDATE SET count = count + 1 RETURNING count`,
  ).bind(limit.bucket, key, windowStart).first<{ count: number }>();
  if ((row?.count ?? 0) > limit.max) throw new HttpError(429, 'rate_limited');
}

export async function verifyTurnstile(env: Env, token: string, ip: string | undefined): Promise<void> {
  if (!env.TURNSTILE_SECRET) {
    if (env.APP_ENV === 'production') throw new HttpError(503, 'turnstile_not_configured');
    return; // local/demo without a secret configured
  }
  if (!token) throw new HttpError(403, 'turnstile_required');
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    const data = (await res.json()) as { success?: boolean; hostname?: string };
    if (!data.success || (env.TURNSTILE_HOSTNAME && data.hostname !== env.TURNSTILE_HOSTNAME)) {
      throw new HttpError(403, 'turnstile_failed');
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(503, 'turnstile_unavailable');
  }
}

/**
 * Audit row that is only written when `condition` holds. When it does not, `action` evaluates to NULL and
 * the NOT NULL constraint aborts the whole D1 batch (batches are transactions), so a multi-row state change
 * either fully applies or not at all. Callers map the failure via `isGuardFailure`.
 */
export function guardedAuditStmt(
  db: D1Database, adminId: number | null, action: string, entity: string, entityId: string | number,
  condition: string, conditionBinds: (string | number)[],
): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO audit_logs (admin_id, action, entity, entity_id, meta) VALUES (?, (SELECT ? WHERE ${condition}), ?, ?, '{}')`,
  ).bind(adminId, action, ...conditionBinds, entity, String(entityId));
}

export const isGuardFailure = (e: unknown): boolean =>
  e instanceof Error && /NOT NULL constraint failed: audit_logs\.action|UNIQUE constraint failed: claims\.item_id/.test(e.message);

/** Run a guarded batch; a failed guard becomes 409 conflict. */
export async function guardedBatch(db: D1Database, stmts: D1PreparedStatement[]): Promise<void> {
  try {
    await db.batch(stmts);
  } catch (e) {
    if (isGuardFailure(e)) throw new HttpError(409, 'conflict');
    throw e;
  }
}

/** Never pass secrets, tokens, passwords or claim evidence in meta. */
export function auditStmt(
  db: D1Database, adminId: number | null, action: string, entity: string, entityId: string | number | null,
  meta: Record<string, string | number | boolean | null> = {},
): D1PreparedStatement {
  return db.prepare('INSERT INTO audit_logs (admin_id, action, entity, entity_id, meta) VALUES (?, ?, ?, ?, ?)')
    .bind(adminId, action, entity, entityId === null ? null : String(entityId), JSON.stringify(meta));
}

import type { Env } from '../../env';
import { today } from '../../lib/http';

export type AiKind = 'assistant' | 'vision';

const bump = (db: D1Database, kind: AiKind, client: string) => db.prepare(
  `INSERT INTO ai_usage (day, kind, client_hash, count) VALUES (?, ?, ?, 1)
   ON CONFLICT (day, kind, client_hash) DO UPDATE SET count = count + 1 RETURNING count`,
).bind(today(), kind, client).first<{ count: number }>();

/** Reserves one AI call against the global and per-client daily budgets. false = over budget, use fallback. */
export async function reserveAi(env: Env, kind: AiKind, clientHash: string): Promise<boolean> {
  const [global, client] = await Promise.all([bump(env.DB, kind, '*'), bump(env.DB, kind, clientHash)]);
  return (global?.count ?? 0) <= Number(env.AI_DAILY_LIMIT || 0) && (client?.count ?? 0) <= Number(env.AI_PER_CLIENT_DAILY_LIMIT || 0);
}

export async function recordAiFailure(db: D1Database, kind: AiKind): Promise<void> {
  await db.prepare('UPDATE ai_usage SET failures = failures + 1 WHERE day = ? AND kind = ? AND client_hash = ?').bind(today(), kind, '*').run();
}

import type { Env } from '../env';
import { expirePickups } from './claims';
import { getSettings } from './settings';
import { getStorage } from './storage';

const daysAgoIso = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 30 ? n : fallback;
};

/** Nightly cron: pickup expiry, counter/session cleanup, and retention of closed reports (with their photos). */
export async function runMaintenance(env: Env): Promise<Record<string, number>> {
  const db = env.DB;
  const settings = await getSettings(db);
  const reportCutoff = daysAgoIso(num(settings.retention_days_reports, 180));
  const expired = await expirePickups(db);

  const { results: oldMedia } = await db.prepare(
    `SELECT media_key FROM lost_reports WHERE status IN ('resolved','closed') AND updated_at < ?1 AND media_key IS NOT NULL
     UNION ALL SELECT media_key FROM found_reports WHERE status = 'rejected' AND updated_at < ?1 AND media_key IS NOT NULL`,
  ).bind(reportCutoff).all<{ media_key: string }>();
  const storage = getStorage(env);
  for (const m of oldMedia) await storage.delete(m.media_key);

  const nowSec = Math.floor(Date.now() / 1000);
  const res = await db.batch([
    db.prepare('DELETE FROM rate_limit_counters WHERE window_start < ?').bind(nowSec - 86_400),
    db.prepare('DELETE FROM admin_sessions WHERE expires_at < ? OR revoked_at IS NOT NULL').bind(daysAgoIso(1)),
    db.prepare('DELETE FROM ai_usage WHERE day < ?').bind(daysAgoIso(90).slice(0, 10)),
    db.prepare("DELETE FROM matches WHERE lost_report_id IN (SELECT id FROM lost_reports WHERE status IN ('resolved','closed') AND updated_at < ?)").bind(reportCutoff),
    db.prepare("DELETE FROM lost_reports WHERE status IN ('resolved','closed') AND updated_at < ?").bind(reportCutoff),
    db.prepare("DELETE FROM found_reports WHERE status = 'rejected' AND updated_at < ?").bind(reportCutoff),
  ]);
  return {
    expiredPickups: expired,
    deletedReports: (res[4]?.meta.changes ?? 0) + (res[5]?.meta.changes ?? 0),
    deletedMedia: oldMedia.length,
  };
}

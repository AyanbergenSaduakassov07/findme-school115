import { MATCH_ALGO_VERSION, MATCH_THRESHOLD } from '@shared/constants';
import { scoreMatch, type MatchSubject } from '@shared/matching';

interface LostRow { id: number; category: string; title: string; description: string; color: string; lost_on: string | null; location: string | null }
interface ItemSubjectRow { id: number; category: string; title_ru: string; title_kk: string; description_public: string; search_keywords: string; primary_color: string; location: string | null; found_on: string }

const MAX_CANDIDATES = 500;

const lostSubject = (r: LostRow): MatchSubject => ({
  category: r.category, color: r.color, location: r.location, date: r.lost_on, text: `${r.title} ${r.description}`,
});
const itemSubject = (r: ItemSubjectRow): MatchSubject => ({
  category: r.category, color: r.primary_color, location: r.location, date: r.found_on,
  text: `${r.title_ru} ${r.title_kk} ${r.description_public} ${r.search_keywords}`,
});

function upsertStmt(db: D1Database, lostId: number, itemId: number, score: number, features: string): D1PreparedStatement {
  // Never resurrect a match an admin already confirmed or dismissed.
  return db.prepare(
    `INSERT INTO matches (lost_report_id, item_id, score, features, algo_version) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (lost_report_id, item_id) DO UPDATE SET score = excluded.score, features = excluded.features,
       algo_version = excluded.algo_version, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
     WHERE matches.status = 'suggested'`,
  ).bind(lostId, itemId, Math.round(score * 1000) / 1000, features, MATCH_ALGO_VERSION);
}

async function persist(db: D1Database, pairs: { lostId: number; itemId: number; subjectA: MatchSubject; subjectB: MatchSubject }[]): Promise<number> {
  const stmts: D1PreparedStatement[] = [];
  for (const p of pairs) {
    const r = scoreMatch(p.subjectA, p.subjectB);
    if (r.compatible && r.score >= MATCH_THRESHOLD) stmts.push(upsertStmt(db, p.lostId, p.itemId, r.score, JSON.stringify(r.features)));
  }
  if (stmts.length) await db.batch(stmts);
  return stmts.length;
}

/** Score one lost report against every item currently in storage. */
export async function matchLostReport(db: D1Database, lostId: number): Promise<number> {
  const lost = await db.prepare("SELECT * FROM lost_reports WHERE id = ? AND status IN ('open','matched')").bind(lostId).first<LostRow>();
  if (!lost) return 0;
  const { results } = await db.prepare(
    "SELECT * FROM items WHERE status IN ('in_storage','draft') AND category = ? ORDER BY found_on DESC LIMIT ?",
  ).bind(lost.category, MAX_CANDIDATES).all<ItemSubjectRow>();
  return persist(db, results.map((i) => ({ lostId: lost.id, itemId: i.id, subjectA: lostSubject(lost), subjectB: itemSubject(i) })));
}

/** Score one item against every open lost report. */
export async function matchItem(db: D1Database, itemId: number): Promise<number> {
  const item = await db.prepare('SELECT * FROM items WHERE id = ?').bind(itemId).first<ItemSubjectRow>();
  if (!item) return 0;
  const { results } = await db.prepare(
    "SELECT * FROM lost_reports WHERE status IN ('open','matched') AND category = ? ORDER BY created_at DESC LIMIT ?",
  ).bind(item.category, MAX_CANDIDATES).all<LostRow>();
  return persist(db, results.map((l) => ({ lostId: l.id, itemId: item.id, subjectA: lostSubject(l), subjectB: itemSubject(item) })));
}

/** Full recompute (admin action / cron). Bounded by MAX_CANDIDATES per side. */
export async function recomputeAll(db: D1Database): Promise<number> {
  const { results } = await db.prepare("SELECT id FROM lost_reports WHERE status IN ('open','matched') ORDER BY id DESC LIMIT ?")
    .bind(MAX_CANDIDATES).all<{ id: number }>();
  let n = 0;
  for (const r of results) n += await matchLostReport(db, r.id);
  return n;
}

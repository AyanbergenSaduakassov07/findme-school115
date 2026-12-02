import { PAGE_SIZE, type Color, type ItemStatus } from '@shared/constants';
import { COLOR_LABELS } from '@shared/labels';
import { normalizeText, tokenize } from '@shared/normalize';
import type { CatalogQuery, ItemInput } from '@shared/schemas';
import { canTransitionItem } from '@shared/states';
import { HttpError, jsonParse, nowIso } from '../lib/http';

export interface ItemRow {
  id: number; code: string; title_ru: string; title_kk: string; description_public: string; category: string;
  primary_color: string; secondary_colors: string; attributes: string; vision: string | null; search_keywords: string;
  location: string | null; found_on: string; storage_slot: string | null; status: ItemStatus; is_published: number;
  private_notes: string; is_demo: number; created_at: string; updated_at: string; stored_at: string | null;
  returned_at: string | null; archived_at: string | null;
}

export interface PublicImage { url: string; width: number; height: number }
export interface PublicItem {
  code: string; titleRu: string; titleKk: string; description: string; category: string; primaryColor: string;
  secondaryColors: string[]; attributes: Record<string, string>; location: string | null; foundOn: string;
  status: ItemStatus; images: PublicImage[]; isDemo: boolean;
}

export const mediaUrl = (key: string) => `/media/${key}`;

export function toPublicItem(row: ItemRow, images: PublicImage[]): PublicItem {
  return {
    code: row.code, titleRu: row.title_ru, titleKk: row.title_kk || row.title_ru, description: row.description_public,
    category: row.category, primaryColor: row.primary_color, secondaryColors: jsonParse(row.secondary_colors, []),
    attributes: jsonParse(row.attributes, {}), location: row.location, foundOn: row.found_on, status: row.status,
    images, isDemo: row.is_demo === 1,
  };
}

export async function imagesFor(db: D1Database, ids: number[]): Promise<Map<number, PublicImage[]>> {
  const map = new Map<number, PublicImage[]>();
  if (ids.length === 0) return map;
  const { results } = await db.prepare(
    `SELECT item_id, media_key, width, height FROM item_images WHERE item_id IN (${ids.map(() => '?').join(',')}) ORDER BY sort, id`,
  ).bind(...ids).all<{ item_id: number; media_key: string; width: number; height: number }>();
  for (const r of results) {
    const list = map.get(r.item_id) ?? [];
    list.push({ url: mediaUrl(r.media_key), width: r.width, height: r.height });
    map.set(r.item_id, list);
  }
  return map;
}

/** FTS5 query from free text. Stems ru/kk tokens to a prefix so inflected forms match. */
export function ftsQuery(q: string, mode: 'and' | 'or' = 'and'): string | null {
  const tokens = tokenize(q).slice(0, 8);
  if (tokens.length === 0) return null;
  const parts = tokens.map((t) => `"${(t.length > 5 ? t.slice(0, t.length - 2) : t).replace(/"/g, '')}"*`);
  return parts.join(mode === 'and' ? ' ' : ' OR ');
}

const CODE_RE = /^\s*(?:fm)?[-\s]?(\d{1,6})\s*$/i;

export interface CatalogPage { items: PublicItem[]; total: number; page: number; pageSize: number }

export async function listPublicItems(db: D1Database, q: CatalogQuery, pageSize = PAGE_SIZE): Promise<CatalogPage> {
  const where = ['i.is_published = 1', "i.status IN ('in_storage','reserved')"];
  const binds: (string | number)[] = [];
  if (q.category) { where.push('i.category = ?'); binds.push(q.category); }
  if (q.color) { where.push('(i.primary_color = ? OR i.secondary_colors LIKE ?)'); binds.push(q.color, `%"${q.color}"%`); }
  if (q.location) { where.push('i.location = ?'); binds.push(q.location); }
  if (q.status) { where.push('i.status = ?'); binds.push(q.status); }
  if (q.from) { where.push('i.found_on >= ?'); binds.push(q.from); }
  if (q.to) { where.push('i.found_on <= ?'); binds.push(q.to); }

  const run = async (extraWhere: string[], extraBinds: (string | number)[]) => {
    const w = [...where, ...extraWhere].join(' AND ');
    const b = [...binds, ...extraBinds];
    const order = q.sort === 'oldest' ? 'i.found_on ASC, i.id ASC' : 'i.found_on DESC, i.id DESC';
    const total = (await db.prepare(`SELECT COUNT(*) AS n FROM items i WHERE ${w}`).bind(...b).first<{ n: number }>())?.n ?? 0;
    const { results } = await db.prepare(`SELECT i.* FROM items i WHERE ${w} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .bind(...b, pageSize, (q.page - 1) * pageSize).all<ItemRow>();
    return { total, rows: results };
  };

  let res: { total: number; rows: ItemRow[] };
  const codeMatch = q.q ? CODE_RE.exec(q.q) : null;
  if (codeMatch) {
    res = await run(['i.code = ?'], [`FM-${codeMatch[1]!.padStart(4, '0')}`]);
  } else if (q.q && ftsQuery(q.q)) {
    const fts = 'i.id IN (SELECT rowid FROM items_fts WHERE items_fts MATCH ?)';
    res = await run([fts], [ftsQuery(q.q, 'and')!]);
    if (res.total === 0) res = await run([fts], [ftsQuery(q.q, 'or')!]);
  } else {
    res = await run([], []);
  }

  const imgs = await imagesFor(db, res.rows.map((r) => r.id));
  return { items: res.rows.map((r) => toPublicItem(r, imgs.get(r.id) ?? [])), total: res.total, page: q.page, pageSize };
}

export async function getPublicItemRow(db: D1Database, code: string): Promise<ItemRow | null> {
  return db.prepare("SELECT * FROM items WHERE code = ? AND is_published = 1 AND status IN ('in_storage','reserved')")
    .bind(code).first<ItemRow>();
}

/** Text the search index and the matcher see: titles, description, keywords, plus ru/kk colour + category names. */
export function buildSearchKeywords(input: Pick<ItemInput, 'primaryColor' | 'secondaryColors' | 'searchKeywords' | 'attributes'>, categoryNames: string[]): string {
  const colors = [input.primaryColor, ...input.secondaryColors].filter((c) => c !== 'unknown') as Color[];
  const parts = [
    input.searchKeywords,
    ...categoryNames,
    ...colors.flatMap((c) => [COLOR_LABELS[c].ru, COLOR_LABELS[c].kk]),
    ...Object.values(input.attributes),
  ];
  // Dedupe words so re-saving an item with its stored keywords does not grow the index.
  return [...new Set(normalizeText(parts.join(' ')).split(' ').filter(Boolean))].join(' ').slice(0, 1000);
}

async function categoryNames(db: D1Database, slug: string): Promise<string[]> {
  const c = await db.prepare('SELECT name_ru, name_kk FROM categories WHERE slug = ?').bind(slug).first<{ name_ru: string; name_kk: string }>();
  if (!c) throw new HttpError(422, 'unknown_category');
  return [c.name_ru, c.name_kk];
}

export async function createItem(db: D1Database, input: ItemInput, opts: { isDemo?: boolean } = {}): Promise<ItemRow> {
  const names = await categoryNames(db, input.category);
  const row = await db.prepare(
    `INSERT INTO items (title_ru, title_kk, description_public, category, primary_color, secondary_colors, attributes, vision,
       search_keywords, location, found_on, storage_slot, private_notes, is_demo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(
    input.titleRu, input.titleKk, input.descriptionPublic, input.category, input.primaryColor,
    JSON.stringify(input.secondaryColors), JSON.stringify(input.attributes), input.vision ? JSON.stringify(input.vision) : null,
    buildSearchKeywords(input, names), input.location ?? null, input.foundOn, input.storageSlot ?? null, input.privateNotes,
    opts.isDemo ? 1 : 0,
  ).first<{ id: number }>();
  const id = row!.id;
  await db.prepare('UPDATE items SET code = ? WHERE id = ?').bind(`FM-${String(id).padStart(4, '0')}`, id).run();
  return (await getItemById(db, id))!;
}

export async function updateItem(db: D1Database, id: number, input: ItemInput): Promise<ItemRow> {
  const names = await categoryNames(db, input.category);
  const r = await db.prepare(
    `UPDATE items SET title_ru=?, title_kk=?, description_public=?, category=?, primary_color=?, secondary_colors=?, attributes=?,
       vision=COALESCE(?, vision), search_keywords=?, location=?, found_on=?, storage_slot=?, private_notes=?, updated_at=? WHERE id=?`,
  ).bind(
    input.titleRu, input.titleKk, input.descriptionPublic, input.category, input.primaryColor,
    JSON.stringify(input.secondaryColors), JSON.stringify(input.attributes), input.vision ? JSON.stringify(input.vision) : null,
    buildSearchKeywords(input, names), input.location ?? null, input.foundOn, input.storageSlot ?? null, input.privateNotes, nowIso(), id,
  ).run();
  if (r.meta.changes === 0) throw new HttpError(404, 'not_found');
  return (await getItemById(db, id))!;
}

export const getItemById = (db: D1Database, id: number) => db.prepare('SELECT * FROM items WHERE id = ?').bind(id).first<ItemRow>();

/** Conditional transition; returns the statement so callers can batch it with related writes. */
export function transitionStmt(db: D1Database, id: number, from: ItemStatus, to: ItemStatus): D1PreparedStatement {
  if (!canTransitionItem(from, to)) throw new HttpError(409, 'invalid_transition');
  const ts = nowIso();
  const extra = to === 'in_storage' ? ', stored_at = COALESCE(stored_at, ?)' : to === 'returned' ? ', returned_at = ?, is_published = 0' : to === 'archived' ? ', archived_at = ?, is_published = 0' : ', updated_at = ?';
  return db.prepare(`UPDATE items SET status = ?, updated_at = ?${extra} WHERE id = ? AND status = ?`).bind(to, ts, ts, id, from);
}

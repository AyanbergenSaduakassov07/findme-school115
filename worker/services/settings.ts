import { jsonParse } from '../lib/http';

export interface Category { slug: string; nameRu: string; nameKk: string; aliases: string[]; sort: number; active: boolean }
export interface Location { slug: string; nameRu: string; nameKk: string; zone: string; sort: number; active: boolean }

export async function getSettings(db: D1Database): Promise<Record<string, string>> {
  const { results } = await db.prepare('SELECT key, value FROM school_settings').all<{ key: string; value: string }>();
  return Object.fromEntries(results.map((r) => [r.key, r.value]));
}

export async function listCategories(db: D1Database, activeOnly = true): Promise<Category[]> {
  const { results } = await db.prepare(`SELECT * FROM categories ${activeOnly ? 'WHERE active = 1' : ''} ORDER BY sort, slug`)
    .all<{ slug: string; name_ru: string; name_kk: string; aliases: string; sort: number; active: number }>();
  return results.map((r) => ({ slug: r.slug, nameRu: r.name_ru, nameKk: r.name_kk, aliases: jsonParse(r.aliases, []), sort: r.sort, active: r.active === 1 }));
}

export async function listLocations(db: D1Database, activeOnly = true): Promise<Location[]> {
  const { results } = await db.prepare(`SELECT * FROM locations ${activeOnly ? 'WHERE active = 1' : ''} ORDER BY sort, slug`)
    .all<{ slug: string; name_ru: string; name_kk: string; zone: string; sort: number; active: number }>();
  return results.map((r) => ({ slug: r.slug, nameRu: r.name_ru, nameKk: r.name_kk, zone: r.zone, sort: r.sort, active: r.active === 1 }));
}

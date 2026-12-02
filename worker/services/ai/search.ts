import { detectCategory, detectColor } from '@shared/normalize';
import type { CatalogQuery } from '@shared/schemas';
import type { PublicItem } from '../items';
import { listPublicItems } from '../items';
import { listCategories } from '../settings';

export const RESULT_LIMIT = 6;

export interface SearchIntent { category: string | null; color: string | null; q: string }

/** Deterministic intent from free text: category + colour via the shared dictionaries, rest as full-text query. */
export async function intentFromText(db: D1Database, text: string): Promise<SearchIntent> {
  const cats = await listCategories(db);
  const category = detectCategory(text, cats.map((c) => ({ slug: c.slug, aliases: c.aliases, names: [c.nameRu, c.nameKk] })));
  return { category, color: detectColor(text), q: text.slice(0, 100) };
}

/** Public catalog only (published, in storage/reserved). Relaxes filters step by step until something matches. */
export async function searchCatalog(db: D1Database, i: SearchIntent): Promise<PublicItem[]> {
  const base: CatalogQuery = { sort: 'newest', page: 1 };
  const attempts: Partial<CatalogQuery>[] = [
    { category: i.category ?? undefined, color: (i.color ?? undefined) as CatalogQuery['color'], q: i.q || undefined },
    { category: i.category ?? undefined, color: (i.color ?? undefined) as CatalogQuery['color'] },
    { category: i.category ?? undefined },
    { q: i.q || undefined },
  ];
  for (const a of attempts) {
    if (!a.category && !a.color && !a.q) continue;
    const page = await listPublicItems(db, { ...base, ...a }, RESULT_LIMIT);
    if (page.items.length) return page.items;
  }
  return [];
}

/** Deterministic public statistics. The assistant quotes these numbers; it never computes them. */
export interface PublicStats {
  inStorage: number; reserved: number; returned: number; foundTotal: number; returnRate: number | null;
  last30Found: number; last30Returned: number;
  byCategory: { category: string; count: number }[];
  byLocation: { location: string; count: number }[];
  byMonth: { month: string; found: number; returned: number }[];
  medianDaysToReturn: number | null;
  includesDemo: boolean;
}

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);

export async function publicStats(db: D1Database, includeDemo: boolean): Promise<PublicStats> {
  // Drafts are internal; everything that reached storage counts as "found".
  const base = `status != 'draft'${includeDemo ? '' : ' AND is_demo = 0'}`;
  const since30 = daysAgo(30);
  const since12m = daysAgo(365).slice(0, 7);
  const [counts, cats, locs, months, durations] = await db.batch([
    db.prepare(`SELECT
        SUM(status = 'in_storage') AS in_storage, SUM(status = 'reserved') AS reserved, SUM(status = 'returned') AS returned,
        COUNT(*) AS total, SUM(found_on >= ?1) AS last30_found, SUM(status = 'returned' AND returned_at >= ?1) AS last30_returned
      FROM items WHERE ${base}`).bind(since30),
    db.prepare(`SELECT category, COUNT(*) AS count FROM items WHERE ${base} GROUP BY category ORDER BY count DESC`),
    db.prepare(`SELECT COALESCE(location,'unknown') AS location, COUNT(*) AS count FROM items WHERE ${base} GROUP BY 1 ORDER BY count DESC`),
    db.prepare(`SELECT substr(found_on,1,7) AS month, COUNT(*) AS found, SUM(status = 'returned') AS returned
      FROM items WHERE ${base} AND substr(found_on,1,7) >= ? GROUP BY 1 ORDER BY 1`).bind(since12m),
    db.prepare(`SELECT julianday(returned_at) - julianday(found_on) AS d FROM items WHERE ${base} AND status = 'returned' AND returned_at IS NOT NULL ORDER BY d`),
  ]);
  const c = (counts!.results[0] ?? {}) as Record<string, number | null>;
  const total = c.total ?? 0;
  const returned = c.returned ?? 0;
  const ds = (durations!.results as { d: number }[]).map((r) => r.d);
  return {
    inStorage: c.in_storage ?? 0, reserved: c.reserved ?? 0, returned, foundTotal: total,
    returnRate: total > 0 ? Math.round((returned / total) * 1000) / 10 : null,
    last30Found: c.last30_found ?? 0, last30Returned: c.last30_returned ?? 0,
    byCategory: cats!.results as PublicStats['byCategory'],
    byLocation: locs!.results as PublicStats['byLocation'],
    byMonth: months!.results as PublicStats['byMonth'],
    medianDaysToReturn: ds.length ? Math.round(ds[Math.floor(ds.length / 2)]! * 10) / 10 : null,
    includesDemo: includeDemo,
  };
}

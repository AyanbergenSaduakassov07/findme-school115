import type { Color } from '@shared/constants';

export interface PublicImage { url: string; width: number | null; height: number | null }
export interface PublicItem {
  code: string; titleRu: string; titleKk: string; description: string; category: string; primaryColor: Color;
  secondaryColors: Color[]; attributes: Record<string, string>; location: string | null; foundOn: string;
  status: 'in_storage' | 'reserved'; images: PublicImage[]; isDemo: boolean;
}
export interface ItemList { items: PublicItem[]; total: number; page: number; pageSize: number }
export interface RefEntry { slug: string; nameRu: string; nameKk: string; sort: number }
export interface PublicConfig {
  school: Record<string, string>;
  categories: RefEntry[];
  locations: (RefEntry & { zone: string })[];
  turnstileSiteKey: string;
  demo: boolean;
  ai: { enabled: boolean };
}
export interface PublicStats {
  inStorage: number; reserved: number; returned: number; foundTotal: number; returnRate: number | null;
  last30Found: number; last30Returned: number; medianDaysToReturn: number | null; includesDemo: boolean;
  byCategory: { category: string; count: number }[]; byLocation: { location: string; count: number }[];
  byMonth: { month: string; found: number; returned: number }[];
}
export type TrackResult =
  | { kind: 'lost'; status: string; title: string; createdAt: string; items: { code: string; title: string }[] }
  | { kind: 'found'; status: string; createdAt: string; itemCode: string | null }
  | { kind: 'claim'; status: string; createdAt: string; itemCode: string; itemTitle: string; reason: string;
      pickup: { code: string; qr: string; expiresAt: string } | null }
  | { kind: 'tag'; tagId: string; label: string; createdAt: string; reports: { status: string; created_at: string; item_code: string | null }[] };

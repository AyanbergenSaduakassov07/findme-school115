export const COLORS = [
  'black', 'white', 'grey', 'blue', 'navy', 'light_blue', 'red', 'pink', 'purple',
  'green', 'yellow', 'orange', 'brown', 'beige', 'silver', 'gold', 'multicolor', 'transparent', 'unknown',
] as const;
export type Color = (typeof COLORS)[number];

/** Colours that a person might reasonably confuse; partial credit in matching. */
export const COLOR_NEIGHBOURS: Partial<Record<Color, Color[]>> = {
  blue: ['navy', 'light_blue'], navy: ['blue', 'black'], light_blue: ['blue', 'white'],
  black: ['navy', 'grey'], grey: ['silver', 'black', 'white'], silver: ['grey', 'white'],
  white: ['beige', 'grey', 'silver'], beige: ['white', 'brown'], brown: ['beige', 'orange'],
  red: ['pink', 'orange'], pink: ['red', 'purple'], purple: ['pink', 'navy'],
  yellow: ['gold', 'orange'], gold: ['yellow'], orange: ['red', 'yellow'], green: [],
};

export const ITEM_STATUSES = ['draft', 'in_storage', 'reserved', 'returned', 'archived'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];
export const PUBLIC_ITEM_STATUSES: ItemStatus[] = ['in_storage', 'reserved'];

export const CLAIM_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'completed'] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const LOST_STATUSES = ['open', 'matched', 'resolved', 'closed'] as const;
export type LostStatus = (typeof LOST_STATUSES)[number];

export const FOUND_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const MATCH_STATUSES = ['suggested', 'confirmed', 'dismissed'] as const;

export const MEDIA_LIMITS = {
  maxStoredBytes: 400 * 1024,
  maxAnalyzeBytes: 5 * 1024 * 1024,
  maxImagesPerItem: 4,
  types: ['image/jpeg', 'image/png', 'image/webp'] as const,
  targetEdgePx: 1280,
};

export const TEXT_LIMITS = {
  title: 80,
  description: 600,
  evidence: 1000,
  minEvidence: 20,
  chatMessage: 500,
  chatHistory: 8,
};

export const SESSION_TTL_HOURS = 12;
export const DEFAULT_PICKUP_TTL_HOURS = 72;
export const MATCH_ALGO_VERSION = 'sm-1.0';
export const MATCH_THRESHOLD = 0.45;
export const PAGE_SIZE = 24;
export const DISPLAY_TZ = 'Asia/Almaty';

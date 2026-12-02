import { COLOR_NEIGHBOURS, MATCH_ALGO_VERSION, type Color } from './constants';
import { tokenize, tokenSimilarity } from './normalize';

export const MATCH_WEIGHTS = { text: 0.35, category: 0.25, color: 0.15, location: 0.15, time: 0.1 } as const;
type Feature = keyof typeof MATCH_WEIGHTS;

export interface MatchSubject {
  category: string | null;
  color: string | null;
  location: string | null;
  /** YYYY-MM-DD */
  date: string | null;
  text: string;
}

export type FeatureStatus = 'match' | 'partial' | 'mismatch' | 'unknown';
export interface FeatureResult { score: number; status: FeatureStatus }
export interface MatchResult {
  score: number;
  compatible: boolean;
  rejectReason?: 'category' | 'time';
  features: Record<Feature, FeatureResult>;
  version: string;
}

const UNKNOWN: FeatureResult = { score: 0, status: 'unknown' };
const isKnown = (v: string | null | undefined): v is string => !!v && v !== 'unknown' && v !== 'other';
const DAY = 86_400_000;

function statusFor(score: number): FeatureStatus {
  if (score >= 0.8) return 'match';
  if (score > 0.2) return 'partial';
  return 'mismatch';
}

function colorScore(a: string | null, b: string | null): FeatureResult {
  if (!isKnown(a) || !isKnown(b)) return UNKNOWN;
  if (a === b) return { score: 1, status: 'match' };
  if (a === 'multicolor' || b === 'multicolor') return { score: 0.4, status: 'partial' };
  const near = COLOR_NEIGHBOURS[a as Color]?.includes(b as Color);
  return near ? { score: 0.5, status: 'partial' } : { score: 0, status: 'mismatch' };
}

/** lost = when the owner lost it, found = when the item was found. Found well before lost is impossible. */
function timeScore(lostOn: string | null, foundOn: string | null): FeatureResult & { impossible?: boolean } {
  if (!lostOn || !foundOn) return UNKNOWN;
  const gapDays = (Date.parse(foundOn) - Date.parse(lostOn)) / DAY;
  if (Number.isNaN(gapDays)) return UNKNOWN;
  if (gapDays < -1) return { score: 0, status: 'mismatch', impossible: true };
  const score = gapDays <= 3 ? 1 : Math.max(0, 1 - (gapDays - 3) / 27);
  return { score, status: statusFor(score) };
}

/**
 * Explainable weighted score in [0,1]. Unknown features contribute 0 but keep their weight,
 * so missing data never counts as agreement.
 */
export function scoreMatch(lost: MatchSubject, item: MatchSubject): MatchResult {
  const textSim = tokenSimilarity(tokenize(lost.text), tokenize(item.text));
  const text: FeatureResult = textSim === null ? UNKNOWN : { score: textSim, status: statusFor(textSim) };

  const category: FeatureResult = !isKnown(lost.category) || !isKnown(item.category)
    ? UNKNOWN
    : lost.category === item.category ? { score: 1, status: 'match' } : { score: 0, status: 'mismatch' };

  const color = colorScore(lost.color, item.color);

  const location: FeatureResult = !isKnown(lost.location) || !isKnown(item.location)
    ? UNKNOWN
    : lost.location === item.location ? { score: 1, status: 'match' } : { score: 0.2, status: 'mismatch' };

  const time = timeScore(lost.date, item.date);
  const features = { text, category, color, location, time: { score: time.score, status: time.status } };

  const score = (Object.keys(MATCH_WEIGHTS) as Feature[])
    .reduce((sum, f) => sum + MATCH_WEIGHTS[f] * features[f].score, 0);

  const base = { features, version: MATCH_ALGO_VERSION, score: Math.round(score * 1000) / 1000 };
  if (category.status === 'mismatch') return { ...base, compatible: false, rejectReason: 'category' };
  if (time.impossible) return { ...base, compatible: false, rejectReason: 'time' };
  return { ...base, compatible: true };
}

/** Feature names that support the suggestion, strongest first — used for "why this match". */
export function matchReasons(result: MatchResult): Feature[] {
  return (Object.keys(result.features) as Feature[])
    .filter((f) => result.features[f].status === 'match' || result.features[f].status === 'partial')
    .sort((a, b) => MATCH_WEIGHTS[b] * result.features[b].score - MATCH_WEIGHTS[a] * result.features[a].score);
}

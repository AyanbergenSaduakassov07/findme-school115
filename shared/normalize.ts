import type { Color } from './constants';

const STOPWORDS = new Set([
  // ru
  'и', 'в', 'во', 'на', 'с', 'со', 'у', 'к', 'по', 'из', 'за', 'от', 'до', 'для', 'не', 'а', 'но', 'или', 'что', 'это',
  'мой', 'моя', 'моё', 'мое', 'мои', 'я', 'он', 'она', 'они', 'был', 'была', 'было', 'есть', 'где', 'как', 'какой',
  'какая', 'какие', 'там', 'тут', 'очень', 'вещь', 'потерял', 'потеряла', 'нашел', 'нашёл', 'нашла', 'есть',
  // kk
  'және', 'мен', 'бен', 'пен', 'менің', 'бар', 'жоқ', 'бір', 'бұл', 'сол', 'деп', 'үшін', 'қайда', 'жоғалттым', 'таптым',
  // en
  'the', 'a', 'an', 'my', 'of', 'and', 'is',
]);

/** Lowercase (Unicode-aware), NFKC, ё→е, strip punctuation. */
export function normalizeText(input: string): string {
  return input
    .normalize('NFKC')
    .toLocaleLowerCase('ru')
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(input: string): string[] {
  return normalizeText(input)
    .split(/[\s-]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/** Russian/Kazakh inflect heavily; two tokens agree when they share a long enough prefix. */
export function tokensAgree(a: string, b: string): boolean {
  if (a === b) return true;
  const min = Math.min(a.length, b.length);
  if (min < 4) return false;
  // Endings are ≤3 letters for most ru/kk forms: синий/синего, котик/котиком.
  const prefix = Math.max(3, min - 3);
  return a.slice(0, prefix) === b.slice(0, prefix);
}

/** Overlap coefficient with fuzzy prefix agreement. Returns null if either side has no tokens. */
export function tokenSimilarity(a: string[], b: string[]): number | null {
  if (a.length === 0 || b.length === 0) return null;
  const [small, large] = a.length <= b.length ? [a, b] : [b, a];
  const uniqueSmall = [...new Set(small)];
  const hits = uniqueSmall.filter((t) => large.some((u) => tokensAgree(t, u))).length;
  return hits / uniqueSmall.length;
}

const COLOR_WORDS: Array<[Color, string[]]> = [
  ['light_blue', ['голуб', 'көгілдір', 'light blue']],
  ['navy', ['темно-син', 'темносин', 'navy', 'қою көк']],
  ['black', ['черн', 'чёрн', 'қара', 'black']],
  ['white', ['бел', 'ақ', 'white']],
  ['grey', ['сер', 'сұр', 'grey', 'gray']],
  ['blue', ['син', 'көк', 'blue']],
  ['red', ['красн', 'қызыл', 'red']],
  ['pink', ['розов', 'қызғылт', 'pink']],
  ['purple', ['фиолет', 'сирен', 'күлгін', 'purple']],
  ['green', ['зелен', 'зелён', 'жасыл', 'green']],
  ['yellow', ['желт', 'жёлт', 'сары', 'yellow']],
  ['orange', ['оранж', 'қызғылт сары', 'orange']],
  ['brown', ['коричн', 'қоңыр', 'brown']],
  ['beige', ['беж', 'beige']],
  ['silver', ['серебр', 'күміс', 'silver']],
  ['gold', ['золот', 'алтын', 'gold']],
  ['multicolor', ['разноцвет', 'түрлі түсті', 'multicolor']],
  ['transparent', ['прозрач', 'мөлдір', 'transparent']],
];

/** Detects a colour mentioned in free text (first match wins, multi-word phrases first). */
export function detectColor(text: string): Color | null {
  const norm = normalizeText(text);
  const words = norm.split(' ');
  for (const [color, stems] of COLOR_WORDS) {
    for (const stem of stems) {
      if (stem.includes(' ') ? norm.includes(stem) : words.some((w) => w.startsWith(stem) && (stem.length > 2 || w === stem || w.length <= 4)))
        return color;
    }
  }
  return null;
}

export interface CategoryAliases { slug: string; aliases: string[]; names: string[] }

export function detectCategory(text: string, categories: CategoryAliases[]): string | null {
  const tokens = tokenize(text);
  for (const c of categories) {
    const words = [...c.aliases, ...c.names].flatMap((a) => tokenize(a));
    if (tokens.some((t) => words.some((w) => tokensAgree(t, w)))) return c.slug;
  }
  return null;
}

import { COLORS, type Color } from '@shared/constants';
import type { Env } from '../../env';
import { HttpError } from '../../lib/http';
import type { PublicItem } from '../items';
import { listCategories } from '../settings';
import { toBase64DataUrl, type ValidImage } from '../storage';
import { chatJson } from './provider';
import { recordAiFailure, reserveAi } from './guard';
import { searchCatalog } from './search';

export interface VisualResult { detected: { category: string | null; color: string | null; keywords: string[] }; items: PublicItem[] }

const PROMPT = (cats: string[]) => `Describe the single main object in this photo of a lost school item.
Return JSON {"category": one of ${JSON.stringify(cats)} or null, "color": one of ${JSON.stringify(COLORS)} or null,
"keywords": up to 5 short Russian nouns/adjectives describing it}. Ignore people, faces and text that could identify someone.`;

/** The photo is analysed and discarded: never stored, never logged. */
export async function runVisualSearch(env: Env, img: ValidImage, clientHash: string): Promise<VisualResult> {
  if (!(await reserveAi(env, 'vision', clientHash))) throw new HttpError(503, 'ai_unavailable');
  const cats = (await listCategories(env.DB)).map((c) => c.slug);
  const out = await chatJson(env, [{ role: 'user', content: PROMPT(cats), image: toBase64DataUrl(img) }], 200);
  if (!out) {
    await recordAiFailure(env.DB, 'vision');
    throw new HttpError(503, 'ai_unavailable');
  }
  const category = typeof out.category === 'string' && cats.includes(out.category) ? out.category : null;
  const color = typeof out.color === 'string' && (COLORS as readonly string[]).includes(out.color) ? (out.color as Color) : null;
  const keywords = Array.isArray(out.keywords)
    ? out.keywords.filter((k): k is string => typeof k === 'string').map((k) => k.slice(0, 30)).slice(0, 5) : [];
  const items = await searchCatalog(env.DB, { category, color, q: keywords.join(' ') });
  return { detected: { category, color, keywords }, items };
}

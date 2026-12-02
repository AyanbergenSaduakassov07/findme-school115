import type { ChatInput } from '@shared/schemas';
import type { Env } from '../../env';
import type { PublicItem } from '../items';
import { getSettings } from '../settings';
import { chatJson } from './provider';
import { recordAiFailure, reserveAi } from './guard';
import { intentFromText, searchCatalog } from './search';

export interface AssistantReply { mode: 'ai' | 'basic'; reply: string; items: PublicItem[] }

const BASIC = {
  ru: { found: (n: number) => `Нашёл похожие вещи в каталоге: ${n}. Посмотрите карточки ниже — если вещь ваша, нажмите «Это моё».`,
    none: 'Похожих вещей в каталоге пока нет. Оставьте заявку о потере — мы сообщим, если вещь найдётся.' },
  kk: { found: (n: number) => `Каталогтан ұқсас заттар табылды: ${n}. Төмендегі карточкаларды қараңыз — зат сіздікі болса, «Бұл менікі» түймесін басыңыз.`,
    none: 'Каталогта әзірге ұқсас заттар жоқ. Жоғалту туралы өтінім қалдырыңыз — зат табылса, хабарлаймыз.' },
};

const SYSTEM = `You are the FindMe assistant of a school lost-and-found office. Help a student find a lost item.
Rules: use ONLY the catalog items given in CATALOG; never invent items, numbers, statistics, addresses, opening hours or people.
If OFFICE facts are empty, refer to the page «Пункт выдачи» (Kazakh: «Беру пункті»). If nothing in CATALOG fits, suggest filing
a lost report on the page «Сообщить о потере» (Kazakh: «Жоғалғаны туралы хабарлау»). Never ask for personal data. You cannot approve
claims: ownership is always checked by the administrator. Answer in LANGUAGE, 1-3 short sentences, polite and formal
(Russian: address the user as «вы», no greetings like «Привет»; Kazakh: «сіз»), plain words a 12-year-old understands.
Return JSON: {"reply": string, "codes": string[]} where codes are catalog codes worth showing (subset of CATALOG, best first).`;

const brief = (it: PublicItem) => ({ code: it.code, title: it.titleRu, category: it.category, color: it.primaryColor, location: it.location, foundOn: it.foundOn, status: it.status });

async function aiReply(env: Env, input: ChatInput, items: PublicItem[]): Promise<AssistantReply | null> {
  const s = await getSettings(env.DB);
  const office = { location: s[`point_location_${input.lang}`] ?? '', hours: s[`point_hours_${input.lang}`] ?? '' };
  const context = `LANGUAGE: ${input.lang === 'kk' ? 'Kazakh' : 'Russian'}\nOFFICE: ${JSON.stringify(office)}\nCATALOG: ${JSON.stringify(items.map(brief))}`;
  const out = await chatJson(env, [{ role: 'system', content: `${SYSTEM}\n\n${context}` }, ...input.messages]);
  const reply = typeof out?.reply === 'string' ? out.reply.trim().slice(0, 800) : '';
  if (!reply) return null;
  // Model may only reorder/select from what we retrieved; unknown codes are dropped.
  const codes = Array.isArray(out?.codes) ? out.codes.filter((c): c is string => typeof c === 'string') : [];
  const picked = codes.map((c) => items.find((i) => i.code === c)).filter((i): i is PublicItem => Boolean(i));
  return { mode: 'ai', reply, items: picked.length ? picked : items };
}

export async function runAssistant(env: Env, input: ChatInput, clientHash: string): Promise<AssistantReply> {
  const messages = input.messages.filter((m) => m.role === 'user');
  const userText = messages.slice(-2).map((m) => m.content).join(' ');
  const items = await searchCatalog(env.DB, await intentFromText(env.DB, userText));
  // No user text (e.g. a body of forged assistant turns only): answer in basic mode without spending AI quota.
  if (messages.length > 0 && await reserveAi(env, 'assistant', clientHash)) {
    const ai = await aiReply(env, { ...input, messages }, items);
    if (ai) return ai;
    await recordAiFailure(env.DB, 'assistant');
  }
  const t = BASIC[input.lang];
  return { mode: 'basic', reply: items.length ? t.found(items.length) : t.none, items };
}

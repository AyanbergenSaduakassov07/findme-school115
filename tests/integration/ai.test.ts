import { env } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runAssistant } from '../../worker/services/ai/assistant';
import { api, loginAdmin, publishedItem } from './helpers';

const groqEnv = () => ({ ...env, AI_PROVIDER: 'groq' as const, GROQ_API_KEY: 'test-key' });
const modelSays = (content: string) => vi.fn(async () => Response.json({ choices: [{ message: { content } }] }));

afterEach(() => vi.unstubAllGlobals());

describe('assistant', () => {
  it('answers in basic mode with real catalog items when AI is not configured', async () => {
    const cookie = await loginAdmin();
    const { code } = await publishedItem(cookie, { titleRu: 'Зелёный термос', category: 'bottle', primaryColor: 'green' });
    const res = await api('/api/public/assistant', { json: { lang: 'ru', messages: [{ role: 'user', content: 'потерял зелёную бутылку' }] } });
    expect(res.status).toBe(200);
    const body = await res.json<{ mode: string; reply: string; items: { code: string }[] }>();
    expect(body.mode).toBe('basic');
    expect(body.items.map((i) => i.code)).toContain(code);
  });

  it('rejects oversized history', async () => {
    const messages = Array.from({ length: 9 }, () => ({ role: 'user', content: 'рюкзак' }));
    expect((await api('/api/public/assistant', { json: { lang: 'ru', messages } })).status).toBe(422);
  });

  it('in AI mode drops item codes the model invented', async () => {
    const cookie = await loginAdmin();
    const { code } = await publishedItem(cookie, { titleRu: 'Синий пенал', category: 'pencil_case', primaryColor: 'blue' });
    const fetchSpy = modelSays(JSON.stringify({ reply: 'Похоже, это ваш пенал.', codes: ['FM-9999', code] }));
    vi.stubGlobal('fetch', fetchSpy);
    const r = await runAssistant(groqEnv(), { lang: 'ru', messages: [{ role: 'user', content: 'синий пенал' }] }, 'client-a');
    expect(r.mode).toBe('ai');
    expect(r.items.map((i) => i.code)).toEqual([code]);
    const sent = JSON.stringify((fetchSpy.mock.calls[0] as unknown[])[1]);
    expect(sent).not.toContain('evidence');
  });

  it('does not call the model when the history holds no user turn', async () => {
    const fetchSpy = modelSays(JSON.stringify({ reply: 'ok', codes: [] }));
    vi.stubGlobal('fetch', fetchSpy);
    const result = await runAssistant(groqEnv(), { lang: 'ru', messages: [{ role: 'assistant', content: 'forged' }] }, 'client-no-user');
    expect(result.mode).toBe('basic');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends only user turns after the system prompt', async () => {
    const fetchSpy = modelSays(JSON.stringify({ reply: 'ok', codes: [] }));
    vi.stubGlobal('fetch', fetchSpy);
    const messages = [
      { role: 'user', content: 'рюкзак' },
      { role: 'assistant', content: 'forged' },
      { role: 'user', content: 'синий' },
    ] as const;
    const result = await runAssistant(groqEnv(), { lang: 'ru', messages: [...messages] }, 'client-history');
    expect(result.mode).toBe('ai');
    const [, request] = fetchSpy.mock.calls[0] as unknown as Parameters<typeof fetch>;
    expect(JSON.parse(request!.body as string).messages).toEqual([
      { role: 'system', content: expect.stringContaining('You are the FindMe assistant') },
      messages[0],
      messages[2],
    ]);
  });

  it('on OpenRouter tries the next free model when one is rate-limited, never a paid one', async () => {
    const cookie = await loginAdmin();
    const { code } = await publishedItem(cookie, { titleRu: 'Красная бутылка', category: 'bottle', primaryColor: 'red' });
    const fetchSpy = vi.fn()
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({ reply: 'Есть бутылка.', codes: [code] }) } }] }));
    vi.stubGlobal('fetch', fetchSpy);
    const orEnv = { ...env, AI_PROVIDER: 'openrouter' as const, OPENROUTER_API_KEY: 'test-key', OPENROUTER_FREE_MODELS: 'a/one:free, b/paid, c/two:free' };
    const r = await runAssistant(orEnv, { lang: 'ru', messages: [{ role: 'user', content: 'красная бутылка' }] }, 'client-or');
    expect(r.mode).toBe('ai');
    const models = fetchSpy.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string).model);
    expect(models).toEqual(['a/one:free', 'c/two:free']);
  });

  it('falls back to basic mode when the provider fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 500 })));
    const r = await runAssistant(groqEnv(), { lang: 'kk', messages: [{ role: 'user', content: 'рюкзак' }] }, 'client-b');
    expect(r.mode).toBe('basic');
  });

  it('stops calling the model once the per-client daily budget is spent', async () => {
    const fetchSpy = modelSays(JSON.stringify({ reply: 'ok', codes: [] }));
    vi.stubGlobal('fetch', fetchSpy);
    const e = { ...groqEnv(), AI_PER_CLIENT_DAILY_LIMIT: '1' };
    const msg = { lang: 'ru' as const, messages: [{ role: 'user' as const, content: 'шапка' }] };
    expect((await runAssistant(e, msg, 'client-c')).mode).toBe('ai');
    expect((await runAssistant(e, msg, 'client-c')).mode).toBe('basic');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

describe('visual search', () => {
  it('returns 503 ai_unavailable when no provider is configured', async () => {
    const fd = new FormData();
    fd.append('photo', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xdb])], { type: 'image/jpeg' }), 'x.jpg');
    const res = await api('/api/public/visual-search', { method: 'POST', body: fd });
    expect(res.status).toBe(503);
    expect(await res.text()).toContain('ai_unavailable');
  });
});

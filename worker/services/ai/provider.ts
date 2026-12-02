import type { Env } from '../../env';

/** OpenAI-compatible chat message; `image` is a data URL sent as a vision part. */
export interface AiMessage { role: 'system' | 'user' | 'assistant'; content: string; image?: string }

const ENDPOINTS = {
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
} as const;
const TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 3;
/** Free OpenRouter models are often reasoning models; reasoning tokens count against max_tokens. */
const REASONING_BUDGET = 400;

interface Target { url: string; key: string; model: string; openrouter: boolean }

/**
 * Configured provider targets, in fallback order. OpenRouter is restricted to `:free` models so nothing
 * is billed silently; free models share rate-limited pools, so the next one is tried on failure.
 */
function targets(env: Env, vision: boolean): Target[] {
  if (env.AI_PROVIDER === 'groq' && env.GROQ_API_KEY)
    return [{ url: ENDPOINTS.groq, key: env.GROQ_API_KEY, model: vision ? env.GROQ_VISION_MODEL : env.GROQ_MODEL, openrouter: false }];
  if (env.AI_PROVIDER === 'openrouter' && env.OPENROUTER_API_KEY) {
    const key = env.OPENROUTER_API_KEY;
    return env.OPENROUTER_FREE_MODELS.split(',').map((m) => m.trim()).filter((m) => m.endsWith(':free'))
      .slice(0, MAX_ATTEMPTS).map((model) => ({ url: ENDPOINTS.openrouter, key, model, openrouter: true }));
  }
  return [];
}

export const aiConfigured = (env: Env): boolean => targets(env, false).length > 0;

const toWire = (m: AiMessage) => (m.image
  ? { role: m.role, content: [{ type: 'text', text: m.content }, { type: 'image_url', image_url: { url: m.image } }] }
  : { role: m.role, content: m.content });

/** Returns the parsed JSON object the model produced, or null on any failure (caller falls back). */
export async function chatJson(env: Env, messages: AiMessage[], maxTokens = 500): Promise<Record<string, unknown> | null> {
  for (const t of targets(env, messages.some((m) => m.image))) {
    const out = await callTarget(t, messages, maxTokens);
    if (out) return out;
  }
  return null;
}

async function callTarget(t: Target, messages: AiMessage[], maxTokens: number): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(t.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${t.key}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: t.model, messages: messages.map(toWire), temperature: 0.2,
        max_tokens: t.openrouter ? maxTokens + REASONING_BUDGET : maxTokens,
        response_format: { type: 'json_object' },
        ...(t.openrouter && { reasoning: { effort: 'low', exclude: true } }),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = await res.json<{ choices?: { message?: { content?: string } }[] }>();
    const text = body.choices?.[0]?.message?.content ?? '';
    const parsed: unknown = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch (e: unknown) {
    // Log only the error class: never prompts, keys or user content.
    console.warn('ai_call_failed', e instanceof Error ? e.name : 'unknown');
    return null;
  }
}

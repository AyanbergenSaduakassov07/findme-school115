import { env } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifyTurnstile } from '../../worker/services/guards';

const hostname = 'findme.findme115.workers.dev';
const turnstileEnv = { ...env, TURNSTILE_SECRET: 'test-secret', TURNSTILE_HOSTNAME: hostname };

afterEach(() => vi.unstubAllGlobals());

describe('Turnstile verification', () => {
  it('rejects a successful verification from a different hostname', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true, hostname: 'evil.example' })));

    await expect(verifyTurnstile(turnstileEnv, 'test-token', undefined))
      .rejects.toMatchObject({ status: 403, code: 'turnstile_failed' });
  });

  it('accepts a successful verification from the configured hostname', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true, hostname })));

    await expect(verifyTurnstile(turnstileEnv, 'test-token', undefined)).resolves.toBeUndefined();
  });
});

import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { ADMIN, api, loginAdmin } from './helpers';

describe('admin auth', () => {
  it('rejects bootstrap with a wrong token', async () => {
    const r = await api('/api/auth/bootstrap', { json: { bootstrapToken: 'wrong-token-wrong-token', ...ADMIN } });
    expect(r.status).toBe(403);
  });

  it('bootstraps once, then refuses a second admin', async () => {
    const cookie = await loginAdmin();
    expect(cookie).toMatch(/^__Host-fm_session=/);
    const again = await api('/api/auth/bootstrap', { json: { bootstrapToken: env.ADMIN_BOOTSTRAP_TOKEN, username: 'second', password: 'another-long-password' } });
    expect(again.status).toBe(409);
    const status = await (await api('/api/auth/bootstrap')).json<{ available: boolean }>();
    expect(status.available).toBe(false);
  });

  it('stores only a PBKDF2 hash', async () => {
    await loginAdmin();
    const row = await env.DB.prepare('SELECT password_hash FROM admin_users').first<{ password_hash: string }>();
    expect(row!.password_hash).toMatch(/^pbkdf2-sha256\$100000\$/);
    expect(row!.password_hash).not.toContain(ADMIN.password);
  });

  it('sets a hardened session cookie', async () => {
    await loginAdmin();
    const r = await api('/api/auth/login', { json: ADMIN });
    const c = r.headers.get('Set-Cookie')!;
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/Secure/i);
    expect(c).toMatch(/SameSite=Strict/i);
  });

  it('protects admin endpoints and accepts a valid session', async () => {
    expect((await api('/api/admin/items')).status).toBe(401);
    expect((await api('/api/admin/items', { cookie: '__Host-fm_session=FORGED' })).status).toBe(401);
    const cookie = await loginAdmin();
    expect((await api('/api/admin/items', { cookie })).status).toBe(200);
    const me = await (await api('/api/auth/me', { cookie })).json<{ admin: { username: string } }>();
    expect(me.admin.username).toBe(ADMIN.username);
  });

  it('answers 401 on every admin route without a session', async () => {
    const routes: [string, string][] = [
      ['GET', '/api/admin/items'], ['GET', '/api/admin/items/1'], ['POST', '/api/admin/items'], ['PUT', '/api/admin/items/1'],
      ['POST', '/api/admin/items/1/publish'], ['POST', '/api/admin/items/1/transition'], ['POST', '/api/admin/items/1/images'],
      ['GET', '/api/admin/claims'], ['POST', '/api/admin/claims/1/approve'], ['POST', '/api/admin/claims/1/reject'], ['POST', '/api/admin/claims/1/cancel'],
      ['GET', '/api/admin/found-reports'], ['POST', '/api/admin/found-reports/1/approve'], ['POST', '/api/admin/found-reports/1/reject'],
      ['GET', '/api/admin/lost-reports'], ['POST', '/api/admin/lost-reports/1/status'],
      ['GET', '/api/admin/matches'], ['POST', '/api/admin/matches/recompute'], ['POST', '/api/admin/matches/1/confirm'], ['POST', '/api/admin/items/1/rematch'],
      ['POST', '/api/admin/pickup/verify'], ['POST', '/api/admin/pickup/complete'],
      ['GET', '/api/admin/dashboard'], ['GET', '/api/admin/audit'], ['GET', '/api/admin/reference'], ['GET', '/api/admin/storage'],
      ['GET', '/api/admin/settings'], ['PUT', '/api/admin/settings'], ['PUT', '/api/admin/categories'], ['PUT', '/api/admin/locations'], ['PUT', '/api/admin/slots'],
      ['GET', '/api/admin/export.json'], ['GET', '/api/admin/export/items.csv'],
    ];
    for (const [method, path] of routes) {
      const r = await api(path, method === 'GET' ? {} : { method, json: {} });
      expect(r.status, `${method} ${path}`).toBe(401);
    }
  });

  it('revokes the session on logout', async () => {
    const cookie = await loginAdmin();
    await api('/api/auth/logout', { method: 'POST', cookie });
    expect((await api('/api/admin/items', { cookie })).status).toBe(401);
  });

  it('returns the same error for unknown user and wrong password', async () => {
    await loginAdmin();
    const a = await api('/api/auth/login', { json: { username: 'nobody', password: 'x' } });
    const b = await api('/api/auth/login', { json: { username: ADMIN.username, password: 'wrong' } });
    expect(a.status).toBe(401);
    expect(await a.json()).toEqual(await b.json());
  });

  it('allows six successful logins from one client', async () => {
    await loginAdmin();
    const headers = { 'cf-connecting-ip': '192.0.2.77' };
    for (let i = 0; i < 6; i++) {
      const r = await api('/api/auth/login', { json: ADMIN, headers });
      expect(r.status).toBe(200);
    }
  });

  it('rate-limits even correct credentials after five failures from one client', async () => {
    await loginAdmin();
    const headers = { 'cf-connecting-ip': '192.0.2.78' };
    for (let i = 0; i < 5; i++) {
      const r = await api('/api/auth/login', { json: { ...ADMIN, password: 'wrong' }, headers });
      expect(r.status).toBe(401);
    }
    const r = await api('/api/auth/login', { json: ADMIN, headers });
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: { code: 'rate_limited' } });
    const counter = await env.DB.prepare('SELECT MAX(count) AS count FROM rate_limit_counters WHERE bucket = ?')
      .bind('login').first<{ count: number }>();
    expect(counter?.count).toBe(5);
  });

  it('rejects cross-origin form posts (CSRF)', async () => {
    const r = await api('/api/public/lost-reports', {
      method: 'POST', body: new URLSearchParams({ title: 'x' }), headers: { Origin: 'https://evil.example', 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    expect(r.status).toBe(403);
  });
});

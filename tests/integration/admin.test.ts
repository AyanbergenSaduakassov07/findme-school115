import { env } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runVisualSearch } from '../../worker/services/ai/vision';
import { api, itemInput, loginAdmin, publishedItem } from './helpers';

afterEach(() => vi.unstubAllGlobals());

describe('found reports', () => {
  it('stay in moderation until approved, then become a draft item, never auto-published', async () => {
    const cookie = await loginAdmin();
    const form = new FormData();
    form.set('category', 'accessory'); form.set('description', 'Чёрный складной зонт у раздевалки'); form.set('color', 'black');
    const r = await api('/api/public/found-reports', { method: 'POST', body: form });
    expect(r.status).toBe(201);

    const reports = (await (await api('/api/admin/found-reports', { cookie })).json<{ reports: { id: number; description: string; status: string }[] }>()).reports;
    const report = reports.find((x) => x.description.startsWith('Чёрный складной зонт'))!;
    expect(report.status).toBe('pending');

    const approve = await api(`/api/admin/found-reports/${report.id}/approve`, { json: itemInput({ titleRu: 'Чёрный зонт', category: 'accessory', primaryColor: 'black' }), cookie });
    expect(approve.status).toBe(201);
    const items = (await (await api('/api/admin/items', { cookie })).json<{ items: { title_ru?: string; titleRu?: string; status: string; is_published?: number; isPublished?: boolean }[] }>()).items;
    const item = items.find((i) => (i.titleRu ?? i.title_ru) === 'Чёрный зонт')!;
    expect(item.status).toBe('draft');
    const pub = (await (await api('/api/public/items')).json<{ items: { title: string }[] }>()).items;
    expect(JSON.stringify(pub)).not.toContain('Чёрный зонт');
    // A second approval of the same report is refused.
    expect((await api(`/api/admin/found-reports/${report.id}/approve`, { json: itemInput(), cookie })).status).toBe(409);
  });
});

describe('export and audit', () => {
  it('exports JSON without credentials and CSV with formula cells neutralised', async () => {
    const cookie = await loginAdmin();
    await publishedItem(cookie, { titleRu: '=HYPERLINK("x")' });
    const json = await (await api('/api/admin/export.json', { cookie })).json<{ data: Record<string, unknown[]> }>();
    expect(Object.keys(json.data)).not.toEqual(expect.arrayContaining(['admin_users']));
    for (const t of ['admin_users', 'admin_sessions', 'pickup_credentials']) expect(json.data).not.toHaveProperty(t);
    expect(JSON.stringify(json)).not.toContain('pbkdf2');

    const csv = await (await api('/api/admin/export/items.csv', { cookie })).text();
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect((await api('/api/admin/export.json')).status).toBe(401);
  });

  it('records sensitive actions without claim evidence or passwords', async () => {
    const cookie = await loginAdmin();
    const { code } = await publishedItem(cookie);
    const evidence = 'Секретная примета: царапина на молнии слева';
    await api('/api/public/claims', { json: { itemCode: code, evidence } });
    const claims = (await (await api('/api/admin/claims', { cookie })).json<{ claims: { id: number; item_code: string }[] }>()).claims;
    await api(`/api/admin/claims/${claims.find((c) => c.item_code === code)!.id}/approve`, { json: {}, cookie });

    const rows = await env.DB.prepare('SELECT action, meta FROM audit_logs').all<{ action: string; meta: string }>();
    const dump = JSON.stringify(rows.results);
    expect(rows.results.map((r) => r.action)).toEqual(expect.arrayContaining(['admin.login', 'claim.approve']));
    expect(dump).not.toContain('царапина');
    expect(dump).not.toContain('correct-horse');
  });
});

describe('visual search', () => {
  it('returns only real inventory items for what the model detected', async () => {
    const cookie = await loginAdmin();
    const { code } = await publishedItem(cookie, { titleRu: 'Жёлтый пенал', category: 'pencil_case', primaryColor: 'yellow' });
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ choices: [{ message: { content: JSON.stringify({ category: 'pencil_case', color: 'yellow', keywords: ['пенал'], made_up: 'FM-9999' }) } }] })));
    const groq = { ...env, AI_PROVIDER: 'groq' as const, GROQ_API_KEY: 'test-key' };
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).buffer;
    const r = await runVisualSearch(groq, { bytes: png, contentType: 'image/png' }, 'client-vs');
    expect(r.detected).toMatchObject({ category: 'pencil_case', color: 'yellow' });
    expect(r.items.map((i) => i.code)).toContain(code);
    expect(JSON.stringify(r)).not.toContain('FM-9999');
  });
});

import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { runMaintenance } from '../../worker/services/maintenance';
import { api, itemInput, loginAdmin, publishedItem } from './helpers';

const EVIDENCE = 'Внутри лежит тетрадь по математике с моим именем на обложке';

type Claim = { id: number; item_code: string; status: string };
const claimsFor = async (cookie: string, code: string) =>
  (await (await api('/api/admin/claims', { cookie })).json<{ claims: Claim[] }>()).claims.filter((c) => c.item_code === code);

describe('public catalog', () => {
  it('shows only published, stored items and never private notes', async () => {
    const cookie = await loginAdmin();
    const draft = await (await api('/api/admin/items', { json: itemInput({ titleRu: 'Черновик зонт' }), cookie })).json<{ item: { code: string } }>();
    const pub = await publishedItem(cookie, { titleRu: 'Опубликованный рюкзак' });

    const list = await (await api('/api/public/items')).json<{ items: { code: string }[] }>();
    const codes = list.items.map((i) => i.code);
    expect(codes).toContain(pub.code);
    expect(codes).not.toContain(draft.item.code);
    expect((await api(`/api/public/items/${draft.item.code}`)).status).toBe(404);

    const detail = await (await api(`/api/public/items/${pub.code}`)).text();
    expect(detail).not.toContain('тетрадь по математике');
  });

  it('finds items by Russian word forms (FTS prefix)', async () => {
    const cookie = await loginAdmin();
    const { code } = await publishedItem(cookie, { titleRu: 'Красный калькулятор', category: 'electronics', primaryColor: 'red' });
    const res = await (await api(`/api/public/items?q=${encodeURIComponent('калькулятора')}`)).json<{ items: { code: string }[] }>();
    expect(res.items.map((i) => i.code)).toContain(code);
  });
});

describe('claim → pickup flow', () => {
  it('approves, issues a single-use pickup code, and returns the item', async () => {
    const cookie = await loginAdmin();
    const { code, id } = await publishedItem(cookie);

    const created = await api('/api/public/claims', { json: { itemCode: code, evidence: EVIDENCE } });
    expect(created.status).toBe(201);
    const { token } = await created.json<{ token: string }>();
    const rival = await (await api('/api/public/claims', { json: { itemCode: code, evidence: `${EVIDENCE} (второй)` } })).json<{ token: string }>();

    const pending = await (await api('/api/public/track', { json: { token } })).json<{ kind: string; status: string; pickup: unknown }>();
    expect(pending).toMatchObject({ kind: 'claim', status: 'pending', pickup: null });

    // Claims are never auto-approved: admin decides.
    const mine = (await claimsFor(cookie, code)).find((c) => c.status === 'pending')!;
    const all = await claimsFor(cookie, code);
    const myClaimId = Math.min(...all.map((c) => c.id));
    expect(mine).toBeTruthy();
    expect((await api(`/api/admin/claims/${myClaimId}/approve`, { json: { reason: 'описание совпало' }, cookie })).status).toBe(200);

    // A second approval for the same item must fail (one approved claim per item).
    const rivalId = Math.max(...all.map((c) => c.id));
    expect((await api(`/api/admin/claims/${rivalId}/approve`, { json: {}, cookie })).status).toBe(409);

    const approved = await (await api('/api/public/track', { json: { token } })).json<{ status: string; pickup: { code: string; qr: string } }>();
    expect(approved.status).toBe('approved');
    expect(approved.pickup.qr).toBe(`FINDME-PICKUP:${approved.pickup.code.replace(/-/g, '')}`);
    const again = await (await api('/api/public/track', { json: { token } })).json<{ pickup: { code: string } }>();
    expect(again.pickup.code).toBe(approved.pickup.code);

    // The public cannot verify pickup codes.
    expect((await api('/api/admin/pickup/verify', { json: { code: approved.pickup.code } })).status).toBe(401);

    const info = await (await api('/api/admin/pickup/verify', { json: { code: approved.pickup.code }, cookie })).json<{ itemCode: string }>();
    expect(info.itemCode).toBe(code);
    expect((await api('/api/admin/pickup/complete', { json: { code: approved.pickup.code }, cookie })).status).toBe(200);
    expect((await api('/api/admin/pickup/complete', { json: { code: approved.pickup.code }, cookie })).status).toBeGreaterThanOrEqual(400);

    const item = await env.DB.prepare('SELECT status, is_published FROM items WHERE id = ?').bind(id).first<{ status: string; is_published: number }>();
    expect(item).toEqual({ status: 'returned', is_published: 0 });
    const rivalTrack = await (await api('/api/public/track', { json: { token: rival.token } })).json<{ status: string }>();
    expect(rivalTrack.status).toBe('rejected');
    expect((await api(`/api/public/items/${code}`)).status).toBe(404);
  });

  it('rejects an expired pickup code and the nightly job returns the item to storage', async () => {
    const cookie = await loginAdmin();
    const { code, id } = await publishedItem(cookie);
    const { token } = await (await api('/api/public/claims', { json: { itemCode: code, evidence: EVIDENCE } })).json<{ token: string }>();
    const claim = (await claimsFor(cookie, code))[0]!;
    await api(`/api/admin/claims/${claim.id}/approve`, { json: {}, cookie });
    const { pickup } = await (await api('/api/public/track', { json: { token } })).json<{ pickup: { code: string } }>();

    await env.DB.prepare("UPDATE pickup_credentials SET expires_at = '2000-01-01T00:00:00.000Z' WHERE claim_id = ?").bind(claim.id).run();
    expect((await api('/api/admin/pickup/complete', { json: { code: pickup.code }, cookie })).status).toBeGreaterThanOrEqual(400);

    await runMaintenance(env);
    const item = await env.DB.prepare('SELECT status FROM items WHERE id = ?').bind(id).first<{ status: string }>();
    expect(item!.status).toBe('in_storage');
  });

  it('stores only token hashes, never raw tracking tokens', async () => {
    const cookie = await loginAdmin();
    const { code } = await publishedItem(cookie);
    const { token } = await (await api('/api/public/claims', { json: { itemCode: code, evidence: EVIDENCE } })).json<{ token: string }>();
    const raw = token.replace(/-/g, '');
    const hit = await env.DB.prepare('SELECT COUNT(*) AS n FROM claims WHERE token_hash LIKE ?').bind(`%${raw}%`).first<{ n: number }>();
    expect(hit!.n).toBe(0);
  });

  it('rejects a claim whose evidence is shorter than 20 characters', async () => {
    const cookie = await loginAdmin();
    const { code } = await publishedItem(cookie);
    expect((await api('/api/public/claims', { json: { itemCode: code, evidence: 'синий, мой' } })).status).toBe(422);
  });

  it('rejects claims on items that are not public', async () => {
    const cookie = await loginAdmin();
    const draft = await (await api('/api/admin/items', { json: itemInput(), cookie })).json<{ item: { code: string } }>();
    expect((await api('/api/public/claims', { json: { itemCode: draft.item.code, evidence: EVIDENCE } })).status).toBe(409);
  });
});

describe('public reports', () => {
  it('accepts a lost report with a tracking token and suggests a match to admins', async () => {
    const cookie = await loginAdmin();
    await publishedItem(cookie, { titleRu: 'Зелёная бутылка', category: 'bottle', primaryColor: 'green', location: 'canteen' });
    const form = new FormData();
    for (const [k, v] of Object.entries({ category: 'bottle', title: 'Зелёная бутылка для воды', description: 'Металлическая зелёная бутылка', color: 'green', lostOn: new Date().toISOString().slice(0, 10), location: 'canteen', privateDetails: 'наклейка с котом' })) form.set(k, v);
    const r = await api('/api/public/lost-reports', { method: 'POST', body: form });
    expect(r.status).toBe(201);
    const { token } = await r.json<{ token: string }>();
    const track = async () => (await api('/api/public/track', { json: { token } })).json<{ kind: string; items: { code: string }[] }>();
    const t = await track();
    expect(t.kind).toBe('lost');
    expect(t.items).toEqual([]); // suggested matches stay hidden from the public
    const m = await (await api('/api/admin/matches', { cookie })).json<{ matches: { id: number; lost_title: string; score: number }[] }>();
    const hit = m.matches.find((x) => x.lost_title.includes('бутылка') && x.score >= 0.45);
    expect(hit).toBeDefined();
    expect((await api(`/api/admin/matches/${hit!.id}/confirm`, { cookie, method: 'POST' })).status).toBe(200);
    const code = (await track()).items[0]!.code;
    // Owner claims the confirmed item, it is handed over, and the lost report closes itself.
    const claim = await (await api('/api/public/claims', { json: { itemCode: code, evidence: EVIDENCE } })).json<{ token: string }>();
    const pending = (await claimsFor(cookie, code)).find((c) => c.status === 'pending')!;
    expect((await api(`/api/admin/claims/${pending.id}/approve`, { json: {}, cookie })).status).toBe(200);
    const { pickup } = await (await api('/api/public/track', { json: { token: claim.token } })).json<{ pickup: { code: string } }>();
    expect((await api('/api/admin/pickup/complete', { json: { code: pickup.code }, cookie })).status).toBe(200);
    expect(((await track()) as unknown as { status: string }).status).toBe('resolved');
  });
});

import { env, SELF } from 'cloudflare:test';

export const ORIGIN = 'https://findme.test';
export const ADMIN = { username: 'admin', password: 'correct-horse-battery-staple' };

export async function api(path: string, init: RequestInit & { json?: unknown; cookie?: string } = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('Origin')) headers.set('Origin', ORIGIN);
  headers.set('cf-connecting-ip', headers.get('cf-connecting-ip') ?? `10.0.0.${Math.floor(Math.random() * 250) + 1}`);
  if (init.cookie) headers.set('Cookie', init.cookie);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(init.json);
  }
  return SELF.fetch(`${ORIGIN}${path}`, { ...init, headers, body, method: init.method ?? (body ? 'POST' : 'GET') });
}

export async function loginAdmin(): Promise<string> {
  const exists = await env.DB.prepare('SELECT COUNT(*) AS n FROM admin_users').first<{ n: number }>();
  if (!exists?.n) {
    const r = await api('/api/auth/bootstrap', { json: { bootstrapToken: env.ADMIN_BOOTSTRAP_TOKEN, ...ADMIN } });
    if (r.status !== 201) throw new Error(`bootstrap failed ${r.status}`);
  }
  const r = await api('/api/auth/login', { json: ADMIN });
  if (r.status !== 200) throw new Error(`login failed ${r.status}`);
  const setCookie = r.headers.get('Set-Cookie') ?? '';
  return setCookie.split(';')[0]!;
}

export const itemInput = (over: Record<string, unknown> = {}) => ({
  titleRu: 'Синий рюкзак', titleKk: 'Көк рюкзак', descriptionPublic: 'Синий школьный рюкзак с брелоком',
  category: 'backpack', primaryColor: 'blue', location: 'gym', foundOn: new Date().toISOString().slice(0, 10),
  privateNotes: 'внутри тетрадь по математике', ...over,
});

/** Admin creates, stores and publishes an item; returns {id, code}. */
export async function publishedItem(cookie: string, over: Record<string, unknown> = {}): Promise<{ id: number; code: string }> {
  const created = await (await api('/api/admin/items', { json: itemInput(over), cookie })).json<{ item: { id: number; code: string } }>();
  const id = created.item.id;
  await api(`/api/admin/items/${id}/transition`, { json: { to: 'in_storage' }, cookie });
  await api(`/api/admin/items/${id}/publish`, { json: { published: true }, cookie });
  return { id, code: created.item.code };
}

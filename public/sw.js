const CACHE_PREFIX = 'findme-pwa-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const SHELL = new URL('/', self.location.origin).href;

self.addEventListener('install', (event) => {
  const request = new Request(SHELL, { cache: 'reload', credentials: 'omit', redirect: 'error' });
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.add(request)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function navigate(request) {
  try {
    return await fetch(request);
  } catch {
    return (await caches.match(SHELL, { cacheName: CACHE_NAME })) ?? Response.error();
  }
}

async function asset(request) {
  const cache = await caches.open(CACHE_NAME).catch(() => undefined);
  const cached = await cache?.match(request).catch(() => undefined);
  if (cached) return cached;

  const response = await fetch(request);
  if (cache && response.status === 200 && !response.redirected &&
      !response.headers.get('Content-Type')?.includes('text/html') &&
      !/\b(no-store|private)\b/i.test(response.headers.get('Cache-Control') ?? '')) {
    await cache.put(request, response.clone()).catch(() => undefined);
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      /^\/(api|media)(\/|$)/.test(url.pathname)) return;

  if (request.mode === 'navigate') event.respondWith(navigate(request));
  else if (url.pathname.startsWith('/assets/') && !request.headers.has('Range')) {
    event.respondWith(asset(request));
  }
});

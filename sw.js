const CACHE_VERSION = 'v8';
const CACHE_NAME = `preneur-cache-${CACHE_VERSION}`;
const RUNTIME_CACHE = `preneur-runtime-${CACHE_VERSION}`;
const MAX_RUNTIME_ITEMS = 60;

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo-preneur.png',
  '/ai-mascot.png',
  '/icon-192.png',
  '/icon-512.png',
  '/tradingpro-logo.png',
  '/valetax-logo.png',
  '/headway-logo.png',
  '/privacy.html',
  '/download.html'
];

const BYPASS_PATHS = [
  '/api/',
  '/maintenance.json',
  '/preneur-guard.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          STATIC_ASSETS.map((asset) =>
            cache.add(new Request(asset, { cache: 'reload' }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch (_) {}
      }

      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      );

      await self.clients.claim();

      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        client.postMessage({ type: 'SW_UPDATED', version: CACHE_VERSION });
      }
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function shouldBypass(url) {
  return BYPASS_PATHS.some((prefix) =>
    prefix.endsWith('/') ? url.pathname.startsWith(prefix) : url.pathname === prefix
  );
}

function isMediaOrFont(pathname) {
  return /\.(?:png|jpe?g|webp|gif|svg|ico|woff2?|ttf)$/i.test(pathname);
}

function isCodeOrJson(pathname) {
  return /\.(?:css|js|json)$/i.test(pathname);
}

async function trimCache(cacheName, maxItems) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length > maxItems) {
      await Promise.all(keys.slice(0, keys.length - maxItems).map((k) => cache.delete(k)));
    }
  } catch (_) {}
}

async function networkFirstNavigation(event, req) {
  try {
    const preload = await event.preloadResponse;
    if (preload) {
      const copy = preload.clone();
      caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy)).catch(() => {});
      return preload;
    }

    const fresh = await fetch(new Request(req, { cache: 'no-store' }));
    if (fresh && fresh.ok) {
      const copy = fresh.clone();
      caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy)).catch(() => {});
    }
    return fresh;
  } catch (_) {
    const cachedPage = (await caches.match(req)) || (await caches.match('/index.html'));
    if (cachedPage) return cachedPage;
    return new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Preneur Offline</title><body style="background:#050b09;color:#ecfdf5;font-family:Inter,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px;text-align:center"><div><h2 style="margin:0 0 8px">Koneksi Terputus</h2><p style="margin:0 0 16px;opacity:.8">Data lokal tetap aman. Muat ulang saat jaringan kembali aktif.</p><button onclick="location.reload()" style="padding:10px 18px;border:0;border-radius:10px;background:#10b981;color:#052e16;font-weight:700;cursor:pointer">Coba Lagi</button></div></body>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

// 0ms instan untuk gambar/logo/font
async function cacheFirst(req) {
  const cached = await caches.match(req);
  if (cached) return cached;

  try {
    const res = await fetch(req);
    if (res && res.status === 200 && res.type === 'basic') {
      const cache = await caches.open(RUNTIME_CACHE);
      cache.put(req, res.clone()).then(() => trimCache(RUNTIME_CACHE, MAX_RUNTIME_ITEMS)).catch(() => {});
    }
    return res;
  } catch (_) {
    return new Response('Offline', { status: 503 });
  }
}

// Instan dari cache + update diam-diam di background untuk CSS/JS/JSON
async function staleWhileRevalidate(req) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(req);

  const networkPromise = fetch(req)
    .then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        cache.put(req, res.clone()).then(() => trimCache(RUNTIME_CACHE, MAX_RUNTIME_ITEMS)).catch(() => {});
      }
      return res;
    })
    .catch(() => null);

  if (cached) return cached;

  const fresh = await networkPromise;
  if (fresh) return fresh;

  const staticFallback = await caches.match(req);
  return staticFallback || new Response('Offline', { status: 503 });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (shouldBypass(url)) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(event, req));
    return;
  }

  if (isMediaOrFont(url.pathname)) {
    event.respondWith(cacheFirst(req));
    return;
  }

  if (isCodeOrJson(url.pathname)) {
    event.respondWith(staleWhileRevalidate(req));
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(RUNTIME_CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => (await caches.match(req)) || new Response('Offline', { status: 503 }))
  );
});

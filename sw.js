const CACHE = 'ordersabun-v21';
const CORE = [
  './',
  './index.html',
  './app.css',
  './lucide.min.js',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './icon-beranda.png',
  './apple-touch-icon.png',
  './manifest.json'
];
const OCR_FILES = [
  './ocr/tesseract.min.js',
  './ocr/worker.min.js',
  './ocr/tesseract-core-simd-lstm.wasm.js',
  './ocr/ind.traineddata.gz'
];

async function cacheFiles(cache, urls) {
  await Promise.all(urls.map(async (u) => {
    try {
      const res = await fetch(new Request(u, { cache: 'reload' }));
      if (res && res.ok) await cache.put(u, res);
    } catch (e) {}
  }));
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await cacheFiles(c, CORE);
    await cacheFiles(c, OCR_FILES);
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isHTML = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

  if (isHTML) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const fresh = await fetch(req, { cache: 'reload' });
        if (fresh && fresh.ok) c.put('./index.html', fresh.clone());
        return fresh;
      } catch (err) {
        return (await c.match('./index.html')) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok) c.put(req, res.clone());
      return res;
    } catch (err) {
      return hit || Response.error();
    }
  })());
});

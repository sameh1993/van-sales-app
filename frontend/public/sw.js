const CACHE = 'van-sales-app-v3';
// يعمل مع الجذر / محلياً ومع /app/ على Vercel دون تعديل يدوي
const BASE = self.registration.scope;
const APP_SHELL = [BASE, `${BASE}index.html`];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // لا نتخزن استجابات API — البيانات الحساسة والجلسات لازم تكون مباشرة من السيرفر
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(event.request).then((cached) => cached || caches.match(`${BASE}index.html`))
    )
  );
});

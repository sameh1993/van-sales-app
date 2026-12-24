const CACHE_STATIC = 'app-static-v1';
const CACHE_ASSETS = 'app-assets-v1';
const CACHE_API = 'api-data-v1';
const API_TTL_MS = 24 * 60 * 60 * 1000; // 24 ساعة

const APP_SHELL = [
  '/app/',
  '/app/index.html'
];

// تثبيت: تخزين قشرة التطبيق
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_STATIC).then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

// تفعيل: حذف الكاش القديم والادعاء بالسيطرة
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_STATIC && key !== CACHE_ASSETS && key !== CACHE_API)
          .map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// جلب الملفات: Cache First للملفات الثابتة، Stale While Revalidate لـ API، Fallback للأوفلاين
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // طلبات API: Stale While Revalidate
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      caches.open(CACHE_API).then((cache) => {
        return cache.match(request).then((cached) => {
          const fetchPromise = fetch(request).then((networkResponse) => {
            if (networkResponse.ok) {
              const clone = networkResponse.clone();
              cache.put(request, clone).catch(() => {});
              // تخزين وقت الاستجابة للاستعلام عن TTL
              cache.put(request + '::time', new Response(Date.now().toString())).catch(() => {});
            }
            return networkResponse;
          }).catch(() => null);

          if (cached) {
            const cachedTime = cache.match(request + '::time').then((t) => {
              if (!t) return true; // لا يوجد وقت، اعتبره ساري
              return (Date.now() - Number(t.body)) < API_TTL_MS;
            });
            return cachedTime.then((fresh) => fresh ? cached : fetchPromise);
          }
          return fetchPromise || new Response(JSON.stringify({ error: 'غير متاح أوفلاين' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        });
      })
    );
    return;
  }

  // الملفات الثابتة: Cache First
  if (request.method === 'GET' && url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).catch(() => {
          // Fallback لصفحة التطبيق عند العطل
          if (request.mode === 'navigate') {
            return caches.match('/app/index.html');
          }
          return new Response('غير متاح أوفلاين', { status: 503 });
        });
      })
    );
  }
});

// حدث المزامنة التلقائية عند عودة الشبكة
self.addEventListener('online', () => {
  self.clients.matchAll().then((clients) => {
    clients.forEach((client) => {
      client.postMessage({ type: 'SYNC_ONLINE' });
    });
  });
});

// استقبال رسائل من التطبيق
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

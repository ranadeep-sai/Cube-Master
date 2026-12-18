
const CACHE_NAME = 'cube-pilot-v2';
const CACHE_PREFIX = 'cube-pilot-';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.ico',
  '/icon.svg',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/icon-maskable-512x512.png',
  '/icons/apple-touch-icon.png'
];

// INSTALL
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // Cache available resources without failing the entire installation
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const response = await fetch(url);

          if (response.ok) {
            await cache.put(url, response);
          }
        })
      );

      await self.skipWaiting();
    })()
  );
});

// ACTIVATE
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith(CACHE_PREFIX) &&
              key !== CACHE_NAME
          )
          .map((key) => caches.delete(key))
      );

      await self.clients.claim();
    })()
  );
});

// FETCH
self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Handle only same-origin requests
  if (url.origin !== self.location.origin) return;

  // Never cache backend API responses
  if (url.pathname.startsWith('/api/')) return;

  // NETWORK FIRST FOR PAGE NAVIGATION
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);

          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }

          return response;
        } catch (error) {
          return (
            await caches.match(request) ||
            await caches.match('/index.html') ||
            Response.error()
          );
        }
      })()
    );

    return;
  }

  // CACHE FIRST + BACKGROUND UPDATE FOR STATIC ASSETS
  event.respondWith(
    (async () => {
      const cachedResponse = await caches.match(request);

      const updatePromise = (async () => {
        try {
          const response = await fetch(request);

          if (response.ok && response.type === 'basic') {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }

          return response;
        } catch (error) {
          return null;
        }
      })();

      if (cachedResponse) {
        event.waitUntil(updatePromise);
        return cachedResponse;
      }

      return (await updatePromise) || Response.error();
    })()
  );
});

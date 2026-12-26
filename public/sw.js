// RozanaPay offline helper.
// Caches ONLY the app's own files (pages, scripts, styles, icons) so the app opens without a signal.
// It never caches data from the server (Supabase), sign-in, AI or any other site, so a person's
// money data is never left on a shared phone. Logging out also clears this cache (use-auth.tsx).
const CACHE_NAME = 'rozanapay-v2';
const APP_SHELL = ['/', '/favicon.ico', '/manifest.json'];

const isPage = (res) => (res.headers.get('content-type') || '').includes('text/html');

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

// Removes every older cache, including v1, which also stored server responses.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // server data, fonts, bot check: straight to the network

  // Page loads: network first, fall back to the cached app shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/', copy));
          }
          return res;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // Built files have a content hash in their name, so a cached copy never goes stale.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          (hit && !isPage(hit) && hit) ||
          fetch(req).then((res) => {
            // After an update an old file name answers with the home page: never keep that as a script.
            if (res.ok && !isPage(res)) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Other own files (icons, manifest): network first, cached copy when offline.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

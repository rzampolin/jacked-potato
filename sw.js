/* Jacked Potato: offline support. Serves the saved copy at once and refreshes it in the background,
   so a new version shows up the second time you open the app after an update. */
const CACHE = 'ltb-shell-v5';
const SHELL = ['./', 'index.html', 'lock-config.js', 'lock.js', 'plan.js', 'logic.js', 'spud.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  // 'reload' skips the browser's own cache, so a new version is saved as one matching set of files.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(req, { ignoreSearch: true });
    // 'no-cache' makes the browser check with the server each time, so an update is never hidden by its own HTTP cache.
    const fresh = fetch(req, { cache: 'no-cache' }).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => cached);
    return cached || fresh;
  }));
});

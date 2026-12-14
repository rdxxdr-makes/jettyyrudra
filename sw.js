// Cache only the application shell. The service worker does not run a persistent timer.
const cacheName = 'jetping-1';
const shell = [
  './',
  './index.html',
  './manifest.webmanifest',
  './style.css',
  ...['jet.webp', 'motion.webp', 'jakarta.woff2', 'sky.svg', 'icon-192.png', 'icon-512.png', 'mark.svg'].map(
    (p) => './assets/' + p,
  ),
  ...['app', 'schedule', 'flight', 'icons', 'config', 'nozzles'].map((p) => './js/' + p + '.js'),
];
const staticURLs = new Set(shell.map((p) => new URL(p, self.location.href).href));
self.addEventListener('install', (e) => e.waitUntil(caches.open(cacheName).then((c) => c.addAll(shell))));
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('jetping-') && name !== cacheName) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !staticURLs.has(e.request.url)) return;
  e.respondWith(
    caches.open(cacheName).then(async (cache) => (await cache.match(e.request)) || fetch(e.request)),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const target = clients.find((c) => c.url.startsWith(self.registration.scope));
      if (target) return target.focus();
      return self.clients.openWindow('./');
    })(),
  );
});

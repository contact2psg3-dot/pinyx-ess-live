// Kill-switch: replaces the old offline worker, deletes only this app's caches, then unregisters.
function isAppCache(name) {
  return name.startsWith("pinyx-") || name.startsWith("workbox-precache-") || (/(^|-)runtime-/.test(name) && name.endsWith(self.registration.scope));
}
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      try {
        const names = await caches.keys();
        await Promise.allSettled(names.filter(isAppCache).map((n) => caches.delete(n)));
        await self.clients.claim();
        const wins = await self.clients.matchAll({ type: "window" });
        await Promise.allSettled(wins.map((c) => c.navigate(c.url)));
      } finally {
        await self.registration.unregister();
      }
    })(),
  ),
);

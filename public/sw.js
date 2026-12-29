self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Network pass-through so Vercel deploys are never served stale from a cache.
self.addEventListener("fetch", (event) => {
  event.respondWith(fetch(event.request));
});

// Minimal PWA Service Worker (network-only to avoid stale auth/API data)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Intentionally pass all requests straight through to the network
});

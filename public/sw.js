// Minimal service worker so Chrome treats yekipod as installable.
// It caches nothing. Page loads always ask the server for the latest
// index.html, so a plain reload picks up a new deploy (GitHub Pages would
// otherwise let the browser reuse the old page for up to 10 minutes).
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }))
  }
})

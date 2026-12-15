// Minimal service worker so Chrome treats yekipod as installable.
// It does not cache anything: every request goes to the network as usual.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', () => {})

/* Offline support. Bump VERSION whenever you upload changed files. */
const VERSION = 'ironlog-1.1.2';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/core.js', './js/exercises.js', './js/calc.js', './js/train.js', './js/eat.js', './js/progress.js', './js/me.js', './js/app.js',
  './vendor/html5-qrcode.min.js', './icons/apple-touch-icon.png', './icons/icon-192.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// App files: network first (so updates show up), cached copy when offline.
// Food database requests (other sites) go straight to the network.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});

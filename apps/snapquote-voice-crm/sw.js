const CACHE_NAME = 'rev-app-snapquote-voice-crm-v5';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './quote.js',
  '../../shared/money.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  '../../shared/apple-pixel-ui.css',
  '../../shared/apple-pixel-ui.js',
  '../../shared/monetization-sdk.js',
  '../../shared/qr-encoder.js'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rev-app-snapquote-voice-crm-v') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});

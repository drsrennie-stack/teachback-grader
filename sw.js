// Teach-Back Review service worker: makes the installed app open and work offline.
// It caches only the app's own files and public library/font files. It never caches or sends student media.
const VERSION = 'tbr-v10';
const SHELL = [
  './', './index.html', './css/app.css', './manifest.webmanifest',
  './js/app.js', './js/grade-ui.js', './js/grading.js', './js/audio.js', './js/models.js', './js/store.js', './js/zip.js', './js/transcriber.worker.js',
  './js/vendor/ffmpeg/index.js', './js/vendor/ffmpeg/classes.js', './js/vendor/ffmpeg/const.js', './js/vendor/ffmpeg/errors.js',
  './js/vendor/ffmpeg/types.js', './js/vendor/ffmpeg/utils.js', './js/vendor/ffmpeg/worker.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-32.png', './icons/apple-touch-icon.png',
];
const CDN = 'https://cdn.jsdelivr.net/';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tbr-') && k !== VERSION && k !== 'tbr-cdn').map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // App files: use the network when online so updates arrive, fall back to the cache offline.
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))));
    return;
  }
  if (req.url.startsWith(CDN)) {
    // Version-pinned libraries and fonts never change: cache first.
    e.respondWith(caches.open('tbr-cdn').then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
  }
  // Model files (Hugging Face) are cached by Transformers.js itself in the browser's Cache Storage.
});

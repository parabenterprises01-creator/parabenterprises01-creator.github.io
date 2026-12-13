/* Shayanam service worker: everything is saved on the phone on first visit,
 * so the app (sounds, mantras, stories) works fully offline at bedtime.
 *
 * Updates: app code (pages, scripts, styles, manifest) is "network first" — with
 * internet the phone always gets the newest version; without internet it uses the
 * saved copy. Heavy files that rarely change (sounds, fonts, icons) are "cache first".
 * Bump VERSION on every release anyway, so old saved copies are cleared.
 */
'use strict';

const VERSION = 'shayanam-v0.4.0';
const CORE = [
  './', 'index.html', 'privacy.html', 'manifest.webmanifest', 'css/app.css',
  'js/i18n.js', 'js/content.js', 'js/moon.js', 'js/audio.js', 'js/voices.js', 'js/app.js',
  'img/logo-card.jpg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'icons/apple-touch-icon.png', 'icons/favicon-48.png',
  'fonts/poppins-regular.woff', 'fonts/poppins-medium.woff', 'fonts/poppins-bold.woff',
  'audio/om-432.mp4', 'audio/om-528.mp4', 'audio/bells.mp4', 'audio/rain.mp4',
  'audio/ocean.mp4', 'audio/crickets.mp4', 'audio/wind.mp4', 'audio/deep.mp4',
];
const NETWORK_TIMEOUT_MS = 3500;   // slow network at bedtime: fall back to the saved copy

self.addEventListener('install', (e) => {
  // 'reload' skips the browser's HTTP cache so a new release never saves stale files
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isAppCode = (url, req) => req.mode === 'navigate' || url.pathname.endsWith('/') || /\.(html|js|css|webmanifest)$/.test(url.pathname);

function save(req, res) {
  if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
  return res;
}

function networkFirst(req) {
  const fromCache = () => caches.match(req, { ignoreSearch: true })
    .then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()));
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; resolve(fromCache()); } }, NETWORK_TIMEOUT_MS);
    fetch(req, { cache: 'no-cache' }).then((r) => {
      save(req, r);
      if (!done) { done = true; clearTimeout(timer); resolve(r.ok ? r : fromCache()); }
    }).catch(() => { if (!done) { done = true; clearTimeout(timer); resolve(fromCache()); } });
  });
}

function cacheFirst(req) {
  return caches.match(req, { ignoreSearch: true })
    .then((hit) => hit || fetch(req).then((r) => save(req, r)).catch(() => Response.error()));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(isAppCode(url, req) ? networkFirst(req) : cacheFirst(req));
});

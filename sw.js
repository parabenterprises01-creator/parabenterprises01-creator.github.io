/* Shayanam service worker: everything is saved on the phone on first visit,
 * so the app (sounds, mantras, stories) works fully offline at bedtime. */
'use strict';

const VERSION = 'shayanam-v0.2.0';
const CORE = [
  './', 'index.html', 'privacy.html', 'manifest.webmanifest', 'css/app.css',
  'js/i18n.js', 'js/content.js', 'js/moon.js', 'js/audio.js', 'js/app.js',
  'img/logo-card.jpg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'icons/apple-touch-icon.png', 'icons/favicon-48.png',
  'fonts/poppins-regular.woff', 'fonts/poppins-medium.woff', 'fonts/poppins-bold.woff',
  'audio/om-432.mp4', 'audio/om-528.mp4', 'audio/bells.mp4', 'audio/rain.mp4',
  'audio/ocean.mp4', 'audio/crickets.mp4', 'audio/wind.mp4', 'audio/deep.mp4',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin !== self.location.origin) return;

  // App files: offline-first. Page navigations fall back to the saved app shell.
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((r) => {
      if (r.ok && r.type === 'basic') { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return r;
    }).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))),
  );
});

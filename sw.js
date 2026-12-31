// Serves the whole app from the phone, so it works with no signal.
// Change VERSION whenever any file below changes, or phones keep the old copy.
const VERSION = 'gym-3';
const FILES = [
  './', 'styles.css', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'body/male-front-light.webp', 'body/male-back-light.webp', 'body/male-front-dark.webp', 'body/male-back-dark.webp',
  'body/female-front-light.webp', 'body/female-back-light.webp', 'body/female-front-dark.webp', 'body/female-back-dark.webp',
  'js/actions.js', 'js/body.js', 'js/muscles.js', 'js/views/review.js', 'js/app.js', 'js/backup.js', 'js/chart.js', 'js/db.js', 'js/exercises.js',
  'js/state.js', 'js/stats.js', 'js/timer.js', 'js/ui.js', 'js/units.js', 'js/workout.js',
  'js/views/editor.js', 'js/views/pages.js',
];

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(VERSION);
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  // Other apps can share this address (GitHub Pages does), so only touch our own caches.
  for (const k of await caches.keys()) if (k.startsWith('gym-') && k !== VERSION) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = e.request.mode === 'navigate' ? await cache.match('./') : await cache.match(e.request);
    return hit ?? fetch(e.request);
  })());
});

const name = 'lagodekhi-shell-v34';
const files = ['./treks.json','./dioramas.js?v=34','./landmarks.js?v=34','./quests.js?v=34',
  './lagodekhi.bin','./world-data.js?v=27','./region.js?v=27','./life.js?v=27',
  './index.html','./style.css?v=34','./app.js?v=34','./region.json','./manifest.webmanifest',
  './icon.svg','./icon-192.png','./icon-512.png','./vendor/maplibre-gl.js',
  './vendor/maplibre-gl.css','./vendor/georgian.woff2',
  './sound.js?v=27','./forest.js?v=27','./waterfall.js?v=34','./vendor/three.module.min.js','./vendor/three.core.min.js',
];
const urls = new Set(files.map((path) => new URL(path, self.registration.scope).href));
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(name).then((cache) => cache.addAll(files)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('lagodekhi-shell-') && key !== name).map((key) => caches.delete(key))
  )).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && event.request.url.startsWith(self.registration.scope)) {
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
  } else if (urls.has(event.request.url)) {
    event.respondWith(caches.match(event.request).then(hit=>hit || fetch(event.request)));
  }
});


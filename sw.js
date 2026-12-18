const name = 'lagodekhi-shell-v39';
const files = ['./festival.js?v=39','./sky.js?v=39','./countryside.js?v=39','./wildsounds.js?v=39','./parcels.json','./valley.png','./valley.bin','./player.js?v=39','./visibility.js?v=39','./foundations.js?v=39','./surface.js?v=39','./stories.js?v=39','./treks.json','./dioramas.js?v=39','./landmarks.js?v=39','./quests.js?v=39',
  './lagodekhi.bin','./world-data.js?v=39','./region.js?v=27','./life.js?v=39',
  './index.html','./style.css?v=39','./app.js?v=39','./region.json','./manifest.webmanifest',
  './icon.svg','./icon-192.png','./icon-512.png','./vendor/maplibre-gl.js',
  './vendor/maplibre-gl.css','./vendor/georgian.woff2',
  './sound.js?v=39','./forest.js?v=39','./waterfall.js?v=39','./vendor/three.module.min.js','./vendor/three.core.min.js',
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


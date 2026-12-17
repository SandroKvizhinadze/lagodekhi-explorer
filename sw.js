const name = 'lagodekhi-shell-v14';
const files = ['./region.js?v=14','./life.js?v=14',
  './index.html','./style.css?v=14','./app.js?v=14','./region.json','./manifest.webmanifest',
  './icon.svg','./icon-192.png','./icon-512.png','./vendor/maplibre-gl.js',
  './vendor/maplibre-gl.css','./vendor/georgian.woff2',
  './sound.js?v=14','./forest.js?v=14','./waterfall.js?v=14','./vendor/three.module.min.js','./vendor/three.core.min.js',
];
const urls = new Set(files.map((path) => new URL(path, self.registration.scope).href));
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(name).then((cache) => cache.addAll(files)));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('lagodekhi-shell-') && key !== name).map((key) => caches.delete(key))
  )));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && event.request.url.startsWith(self.registration.scope)) {
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
  } else if (urls.has(event.request.url)) {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
  }
});


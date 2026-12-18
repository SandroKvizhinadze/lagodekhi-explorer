const name = 'lagodekhi-shell-v40';
const files = ['./flights.js?v=40','./audio-credits.txt','./festival.js?v=40','./sky.js?v=40','./countryside.js?v=40','./wildsounds.js?v=40','./parcels.json','./valley.png','./valley.bin','./player.js?v=40','./visibility.js?v=40','./foundations.js?v=40','./surface.js?v=40','./stories.js?v=40','./treks.json','./dioramas.js?v=40','./landmarks.js?v=40','./quests.js?v=40',
  './lagodekhi.bin','./world-data.js?v=40','./region.js?v=27','./life.js?v=40',
  './index.html','./style.css?v=40','./app.js?v=40','./region.json','./manifest.webmanifest',
  './icon.svg','./icon-192.png','./icon-512.png','./vendor/maplibre-gl.js',
  './vendor/maplibre-gl.css','./vendor/georgian.woff2',
  './sound.js?v=40','./forest.js?v=40','./waterfall.js?v=40','./vendor/three.module.min.js','./vendor/three.core.min.js',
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
  } else if (event.request.url.startsWith(new URL('audio/',self.registration.scope).href)&&!event.request.headers.has('range')) {
    event.respondWith(caches.open(name).then(async cache=>{
      const hit=await cache.match(event.request);
      if(hit)return hit;
      const response=await fetch(event.request);
      if(response.status===200)await cache.put(event.request,response.clone()).catch(()=>{});
      return response;
    }));
  } else if (urls.has(event.request.url)) {
    event.respondWith(caches.match(event.request).then(hit=>hit || fetch(event.request)));
  }
});


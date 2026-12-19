const name = 'lagodekhi-shell-v41';
const files = ['./winter.js?v=41','./snowpack.png','./ground1.png','./ground2.png','./ground3.png','./ground4.png','./ground5.png','./ground6.png','./orbit.js?v=41','./song.js?v=41','./flights.js?v=41','./audio-credits.txt','./festival.js?v=41','./sky.js?v=41','./countryside.js?v=41','./wildsounds.js?v=41','./parcels.json','./valley.png','./valley.bin','./player.js?v=41','./visibility.js?v=41','./foundations.js?v=41','./surface.js?v=41','./stories.js?v=41','./treks.json','./dioramas.js?v=41','./landmarks.js?v=41','./quests.js?v=41',
  './lagodekhi.bin','./world-data.js?v=41','./region.js?v=27','./life.js?v=41',
  './index.html','./style.css?v=41','./app.js?v=41','./region.json','./manifest.webmanifest',
  './icon.svg','./icon-192.png','./icon-512.png','./vendor/maplibre-gl.js',
  './vendor/maplibre-gl.css','./vendor/georgian.woff2',
  './sound.js?v=41','./forest.js?v=41','./waterfall.js?v=41','./vendor/three.module.min.js','./vendor/three.core.min.js',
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


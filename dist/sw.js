const name = 'lagodekhi-shell-v90';
const files = ['./winter.js?v=74','./snowpack.png?v=74','./roads.json?v=78','./rivers.json?v=68','./riverbeds.png?v=73','./bridges.json?v=77','./bridges.js?v=77','./trails3d.js?v=78','./living-valley.js?v=90','./valley-extra.json?v=68','./villages.json?v=90','./clouds.js?v=81','./ground1.png','./ground2.png','./ground3.png','./ground5.png','./ground6.png','./orbit.js?v=43','./song.js?v=41','./flights.js?v=41','./audio-credits.txt','./festival.js?v=52','./sky.js?v=81','./countryside.js?v=90','./wildsounds.js?v=90','./parcels.json?v=73','./valley.png?v=73','./valley.bin','./player.js?v=90','./visibility.js?v=41','./foundations.js?v=76','./surface.js?v=59','./stories.js?v=90','./treks.json?v=55','./dioramas.js?v=74','./landmarks.js?v=74','./quests.js?v=90',
  './lagodekhi.bin','./world-data.js?v=41','./region.js?v=68','./life.js?v=81',
  './index.html','./style.css?v=90','./app.js?v=90','./region.json?v=74','./manifest.webmanifest',
  './icon.svg','./icon-192.png','./icon-512.png','./vendor/maplibre-gl.js',
  './vendor/maplibre-gl.css','./vendor/georgian.woff2',
  './sound.js?v=90','./forest.js?v=90','./waterfall.js?v=90','./vendor/three.module.min.js','./vendor/three.core.min.js',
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
    event.respondWith(caches.match(event.request).then(hit=>hit || fetch(event.request)).catch(()=>fetch(event.request)));
  }
});


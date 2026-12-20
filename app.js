import {surfaces} from './winter.js?v=74';
import {festivalSite} from './festival.js?v=52';
import {prepareFoundations} from './foundations.js?v=76';
import {story} from './stories.js?v=90';
import {createQuests} from './quests.js?v=90';
import {heightAt} from './world-data.js?v=41';
const terrainExaggeration=1.9;
const controls = {
  increase: document.querySelector('#zoom-in'),
  decrease: document.querySelector('#zoom-out'),
  overview: document.querySelector('#overview'),
  trail: document.querySelector('#focus-trail'),
};
const status = document.querySelector('#map-status');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const url = (file) => new URL(file, document.baseURI);
function point(coordinates) {
  return { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates } };
}
function line(id, source, paint) {
  return { id, source, paint, type: 'line', layout: { 'line-join': 'round', 'line-cap': 'round' } };
}
function mapStyle(region) {
  return {
    version: 8,
    sky: {
      'sky-color': '#1c2527',
      'horizon-color': '#273234',
      'fog-color': '#232c2e',
      'fog-ground-blend': 0.65,
      'horizon-fog-blend': 0.65,
      'sky-horizon-blend': 0.5,
    },
    sources: {
      parcels:{type:'geojson',data:url('parcels.json?v=73').href,maxzoom:14,tolerance:.42},
      roads:{type:'geojson',data:url('roads.json?v=78').href,maxzoom:14,tolerance:.18},
      rivers:{type:'geojson',data:url('rivers.json?v=68').href,maxzoom:14,tolerance:.35},
      riverbeds:{type:'image',url:url('riverbeds.png?v=73').href,coordinates:[[45.9067735,42.0148442],[46.4216657,42.0148442],[46.4216657,41.6264479],[45.9067735,41.6264479]]},
      valley:{type:'image',url:url('valley.png?v=73').href,coordinates:[[45.89667283941043,42.02184561843651],[46.45341758029479,42.02184561843651],[46.45341758029479,41.62077601865096],[45.89667283941043,41.62077601865096]]},
      basemap: {
        type: 'vector', url: 'https://tiles.openfreemap.org/planet',
        attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>',
      },
      relief: { type:'raster-dem',encoding:'terrarium',tileSize:256,maxzoom:14,tiles:['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],attribution:'© Mapzen' },
      municipality: { type: 'geojson', data: region.boundary, tolerance: 0 },
      outside: { type: 'geojson', data: region.mask, tolerance: 0 },
      blackRockLake: { type: 'geojson', tolerance: 0, data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[46.36605,41.93126],[46.36615,41.93103],[46.36653,41.93083],[46.36694,41.93072],[46.36735,41.93079],[46.36761,41.93097],[46.36785,41.93122],[46.36803,41.9315],[46.36827,41.9316],[46.36838,41.93171],[46.36862,41.93186],[46.36868,41.93205],[46.36898,41.93229],[46.36915,41.93254],[46.36932,41.93286],[46.36967,41.93303],[46.36987,41.93317],[46.36992,41.9334],[46.36981,41.93366],[46.36986,41.93376],[46.37003,41.93424],[46.37028,41.93472],[46.37038,41.93516],[46.37035,41.93538],[46.37059,41.9355],[46.37085,41.93578],[46.37102,41.93591],[46.37106,41.93603],[46.37112,41.93624],[46.37112,41.93658],[46.37102,41.9367],[46.37084,41.93686],[46.37052,41.93705],[46.37027,41.9373],[46.37011,41.93743],[46.36994,41.93744],[46.36977,41.93736],[46.3696,41.93716],[46.36924,41.9369],[46.36886,41.9367],[46.36867,41.93664],[46.36853,41.93672],[46.36837,41.9367],[46.36835,41.93658],[46.36821,41.93648],[46.36802,41.93666],[46.36777,41.93678],[46.36758,41.93685],[46.3674,41.93675],[46.36728,41.93672],[46.36717,41.93664],[46.36734,41.93646],[46.36739,41.93634],[46.36716,41.93631],[46.36713,41.93631],[46.3669,41.93631],[46.3667,41.93624],[46.36664,41.93615],[46.36656,41.93599],[46.36624,41.9354],[46.36624,41.93525],[46.3663,41.9351],[46.36635,41.93481],[46.36651,41.93466],[46.3667,41.93414],[46.36684,41.93373],[46.36679,41.93345],[46.36674,41.9332],[46.36659,41.93293],[46.36644,41.93244],[46.36624,41.93183],[46.36605,41.93126]]] } } },
      trail: { type: 'geojson', data: region.trail },
      town: { type: 'geojson', data: point(region.town) },
      start: { type: 'geojson', data: point(region.trail.geometry.coordinates[0]) },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#2e3c34' } },
      { id: 'municipality-base', type: 'fill', source: 'municipality', paint: { 'fill-color': '#495d3e' } },
      {id:'valley',type:'raster',source:'valley',paint:{'raster-opacity':['interpolate',['linear'],['zoom'],9,.59,13,1],'raster-fade-duration':0}},
      { id: 'landcover', type: 'fill', source: 'basemap', 'source-layer': 'landcover', paint: { 'fill-color':['interpolate',['linear'],['zoom'],11,['match',['get','class'],['wood','forest'],'#18513f','farmland','#566b35','grass','#597741','#283a2b'],16,['match',['get','class'],'wood','#39654a','grass','#769950','farmland','#859751','rock','#686553','#496949']], 'fill-opacity': .82 } },
      { id: 'landuse', type: 'fill', source: 'basemap', 'source-layer': 'landuse', paint: { 'fill-color':['match',['get','class'],'residential','#557442','#30342d'], 'fill-opacity': .36 } },
      {id:'plots',type:'fill',source:'parcels',minzoom:8,paint:{
        'fill-color':['match',['get','shade'],
          0,'#3b5c2b',
          1,'#ae9654',
          2,'#4d6c2f',
          3,'#4a6b54',
          4,'#878738',
          5,'#35542f',
          '#6e593e'],
        'fill-outline-color':'rgba(28,38,24,0.18)',
        'fill-opacity':['interpolate',['linear'],['zoom'],8,.52,12,.68,15,.78]}},
      { id: 'riverbeds', type: 'raster', source: 'riverbeds', paint: { 'raster-fade-duration': 0, 'raster-opacity': .96 } },
      { id: 'water', type: 'fill', source: 'basemap', 'source-layer': 'water', paint: { 'fill-color': '#197979' } },
      { id: 'surround-waterway', type: 'line', source: 'basemap', 'source-layer': 'waterway', paint: { 'line-color': '#1f6f71', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .7, 13, 1.5] } },
      { id: 'hillshade', type: 'hillshade', source: 'relief', paint: {
        'hillshade-illumination-direction': 300, 'hillshade-exaggeration': .46,
        'hillshade-shadow-color': '#080d0e', 'hillshade-highlight-color': '#778370',
        'hillshade-accent-color': '#1c251d',
      } },
      { id: 'surround-roads', type: 'line', source: 'basemap', 'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#566056', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .65, 12, 1.2, 15, 2.2] },
      },
      { id: 'streams', type: 'line', source: 'rivers', maxzoom: 14.7,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['case', ['==', ['get', 'big'], 1], '#2ec6c6', '#24a5aa'],
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'],
            8, ['case', ['==', ['get', 'big'], 1], 1.5, .85],
            11, ['case', ['==', ['get', 'big'], 1], 2.2, 1.2],
            13.5, ['case', ['==', ['get', 'big'], 1], 3.4, 2.0],
            15, ['case', ['==', ['get', 'big'], 1], 4.6, 2.6]
          ],
          'line-opacity': ['interpolate', ['linear'], ['zoom'],
            8, ['case', ['==', ['get', 'big'], 1], .88, .68],
            13.5, ['case', ['==', ['get', 'big'], 1], .88, .74],
            14.6, 0
          ],
        },
      },
      { id: 'roads-trail-casing', type: 'line', source: 'roads',
        filter: ['in', ['get', 'class'], ['literal', ['path', 'track', 'pedestrian', 'steps', 'footway']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': 'rgba(18, 24, 20, 0.72)',
          'line-width': ['interpolate', ['exponential', 1.8], ['zoom'], 8, 1.5, 11, 2.3, 13, 3.6, 15, 5.2, 16, 4.8, 19, 11],
        },
      },
      { id: 'roads', type: 'line', source: 'roads',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['match', ['get','class'], ['path','track','pedestrian','steps','footway'],'#d4b375', ['motorway','trunk','primary'], '#7a836e', ['secondary','tertiary'], '#5d6659', '#434d46'],
          'line-width': ['interpolate', ['exponential',1.8], ['zoom'], 8,.85,11,1.3,13,2.0,15,3.0,16,['match',['get','class'],['path','track','pedestrian','footway'],2.8,6.8],19,['match',['get','class'],['path','track','pedestrian','steps','footway'],7.5,['primary','secondary','trunk'],78,51]],
        },
      },
      { id: 'black-rock-lake', type: 'fill', source: 'blackRockLake', paint: { 'fill-color': '#186fae', 'fill-outline-color': '#627c92', 'fill-opacity': .96 } },
      { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': '#222a2c', 'fill-opacity': .56 } },
      line('municipality-glow', 'municipality', { 'line-color': '#a8e04d', 'line-width': 9, 'line-blur': 5, 'line-opacity': .4 }),
      line('municipality-outline', 'municipality', { 'line-color': '#a8d650', 'line-width': 1.8 }),
      line('trail-halo', 'trail', { 'line-color': '#141d13', 'line-width': 8 }),
      line('trail-line', 'trail', { 'line-color': '#dcfa91', 'line-width': 3, 'line-dasharray': [1.5, 1.35] }),
      { id: 'town-point', type: 'circle', source: 'town', paint: { 'circle-radius': 4, 'circle-color': '#edf2e9', 'circle-stroke-width': 2, 'circle-stroke-color': '#161b1b' } },
      { id: 'trailhead', type: 'circle', source: 'start', paint: { 'circle-radius': 5, 'circle-color': '#1c2615', 'circle-stroke-width': 2, 'circle-stroke-color': '#e1ffa8' } },
    ],
  };
}

function mountVillages(map, townCoord) {
  const layer = document.createElement('div');
  layer.className = 'village-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.hidden = true;
  const MAX_POOL = 22;
  const pool = Array.from({ length: MAX_POOL }, () => {
    const el = document.createElement('span');
    el.className = 'village-tag';
    el.hidden = true;
    layer.append(el);
    return el;
  });
  const stage = map.getContainer();
  stage.append(layer);
  let items = null;
  const boxes = [];
  const update = () => {
    if (!items) return;
    const z = map.getZoom();
    if (z < 11.5 || z > 16.3) {
      if (!layer.hidden) layer.hidden = true;
      return;
    }
    if (layer.hidden) layer.hidden = false;
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    boxes.length = 0;
    const tp = map.project(townCoord);
    boxes.push([tp.x - 52, tp.y - 34, tp.x + 52, tp.y + 42]);
    let used = 0;
    const fontSize = (10.5 + Math.min(2.5, Math.max(0, (z - 11.5) * 0.85))).toFixed(1) + 'px';
    for (let i = 0; i < items.length && used < MAX_POOL; i++) {
      const [lng, lat, name, major] = items[i];
      if (!major && z < 13.1) continue;
      const p = map.project([lng, lat]);
      if (p.x < 36 || p.x > w - 36 || p.y < 24 || p.y > h - 24) continue;
      const hw = name.length * 3.8 + 10, hh = 12;
      const x0 = p.x - hw, y0 = p.y - hh, x1 = p.x + hw, y1 = p.y + hh;
      let hit = false;
      for (let j = 0; j < boxes.length; j++) {
        const b = boxes[j];
        if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) { hit = true; break; }
      }
      if (hit) continue;
      boxes.push([x0, y0, x1, y1]);
      const el = pool[used++];
      if (el.textContent !== name) el.textContent = name;
      el.style.fontSize = fontSize;
      el.style.transform = 'translate3d(' + Math.round(p.x - hw + 10) + 'px,' + Math.round(p.y - 8) + 'px,0)';
      el.hidden = false;
    }
    for (let i = used; i < MAX_POOL; i++) if (!pool[i].hidden) pool[i].hidden = true;
  };
  fetch(url('villages.json?v=90')).then(r => r.ok ? r.json() : null).then(data => {
    if (!Array.isArray(data)) return;
    items = data;
    update();
  }).catch(() => {});
  map.on('move', update);
  map.on('resize', update);
}

function addLabel(map, title, coordinates, area) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'place-tag';
  element.setAttribute('aria-label', title + ' — ქალაქის ნახვა');
  element.setAttribute('aria-expanded', 'false');
  element.title = title;
  element.innerHTML =
    '<span class="place-logo" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24">' +
        '<path fill="currentColor" stroke="none" d="M12 1.6 13.7 3.6 12 5.6 10.3 3.6Z"/>' +
        '<path fill="currentColor" fill-rule="evenodd" stroke="none" d="M8.5 6.8h1.8v1.6h1.2V6.8h1v1.6h1.2V6.8h1.8v4.3l2.2 1.4V10h1.4v1.1h1v1.3h1.3v1.2l-1 .4v6.7H3.6V14l-1-.4v-1.2h1.3v-1.3h1V10h1.4v2.5l2.2-1.4ZM10.5 20.7h3v-3.5a1.5 1.5 0 0 0-3 0ZM6.2 15.6v2.1h1.7v-2.1ZM16.1 15.6v2.1h1.7v-2.1ZM11.1 10.8v2h1.8v-2Z"/>' +
      '</svg>' +
    '</span>' +
    '<span class="place-name"></span>';
  element.querySelector('.place-name').textContent = title;
  const label = new maplibregl.Marker({ element, anchor: 'center', offset: [0, 0] })
    .setLngLat(coordinates).addTo(map);
  let expanded = false;
  const syncLabel = () => {
    const z = map.getZoom();
    const open = expanded || z >= 14;
    element.classList.toggle('is-open', open);
    element.setAttribute('aria-expanded', String(open));
    element.hidden = z > 17.5;
  };
  const townZoom = () => {
    expanded = true;
    syncLabel();
    const target = { center: coordinates, zoom: 16.8, pitch: 40, bearing: 0 };
    const elev = map.queryTerrainElevation(coordinates) ?? (area.world ? heightAt(area.world, ...area.local(coordinates)) * area.exaggeration : 435 * area.exaggeration);
    area.flyTo(target, elev, motion.matches ? 0 : 850, syncLabel);
  };
  map.on('zoom', () => {
    if (!area.flight && map.getZoom() < 13.8) expanded = false;
    syncLabel();
  });
  map.on('moveend', () => {
    if (!area.flight && map.getZoom() < 13.8) expanded = false;
    syncLabel();
  });
  syncLabel();
  element.onclick = townZoom;
  element.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); townZoom(); } };
  label.getElement().removeAttribute('aria-label');
}

function placeWaterfall(map, coordinates, choose,area) {
  // Fixed Terrarium sample at the falls. Lower-resolution tiles must not displace it.
  const origin = maplibregl.MercatorCoordinate.fromLngLat(coordinates,946.145 * terrainExaggeration);
  const unit = origin.meterInMercatorCoordinateUnits();
  const label = document.createElement('button');
  label.type = 'button';
  label.className = 'mystery-marker quest-marker';
  label.setAttribute('aria-label', 'აღმოაჩინე უცნობი ადგილი');
  label.setAttribute('aria-controls', 'trail-card');
  label.setAttribute('aria-expanded', 'false');
  label.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6.3 6.35C6.6 4.35 8.05 3 10.22 3c2.2 0 3.61 1.27 3.61 3.19 0 3.02-3.92 3.39-3.92 6.16"/><circle cx="9.91" cy="15.95" r="1.17" fill="currentColor" stroke="none"/></svg>';
  const stage = map.getContainer();
  stage.append(label);

  // Keep the pool's hit area independent of the sign above the water.
  let hit;
  area.projectFalls=(x,y,top,bottom,left,right,crest)=>{
    hit={x,y,top,bottom,left,right};
    label.hidden=!!area.occluded||!crest || crest.opacity===0;
    area.gold=label.hidden?null:crest;
    if(label.hidden)return;
    label.style.opacity=crest.opacity;
    const detail=Math.min(1,Math.hypot(right-left,bottom-top)/180);
    label.style.setProperty('--glyph',(17+3*detail)+'px');
    label.style.transform='translate3d('+(crest.x-22)+'px,'+(crest.y-35-detail*4)+'px,0)';
  };
  const p=map.project(coordinates);
  area.projectFalls(p.x,p.y,p.y,p.y,p.x,p.x,{x:p.x,y:p.y,opacity:1});
  function selectFalls(){
    area.warmLandmark?.(coordinates);
    label.setAttribute('aria-expanded','true');
    choose();
    const zoom=Math.min(15.95,Math.log2(Math.min(stage.clientHeight*.34,stage.clientWidth*.64)/(512*unit*110)));
    // Use a shallower approach inside the canyon to clear the foreground ridge.
    const target={center:coordinates,zoom,pitch:33,bearing:0};
    const targetElev=946.145*area.exaggeration;
    area.flyTo(target,targetElev,motion.matches?0:1050);
  }
  label.addEventListener('pointerenter',()=>area.warmLandmark?.(coordinates),{passive:true});
  label.addEventListener('click',selectFalls);
  map.on('click',event=>{
    if(area.occluded)return;
    const {x,y}=event.point;
    if(x>=Math.min(hit.left,hit.x-18)&&x<=Math.max(hit.right,hit.x+18)&&
       y>=Math.min(hit.top,hit.y-18)&&y<=Math.max(hit.bottom,hit.y+18))selectFalls();
  });
  import('./waterfall.js?v=90').then(({ mountWaterfall }) => {
    mountWaterfall(map,origin,motion,area);
  }).catch((error) => console.warn('3D waterfall unavailable', error));
  return label;
}

async function start() {
  const [response,tiers]=await Promise.all([fetch(url('region.json?v=74')),fetch(url('treks.json?v=55')).then(r=>r.json())]);
  if (!response.ok) throw new Error('Map geometry unavailable');
  const region = await response.json();
  region.mask.geometry.coordinates[0]=[[-120,-60],[160,-60],[160,80],[-120,80],[-120,-60]];
  const bounds = new maplibregl.LngLatBounds(...region.bounds);
  const trailBounds = new maplibregl.LngLatBounds(region.falls, region.falls);
  for (const coordinate of region.trail.geometry.coordinates) trailBounds.extend(coordinate);

  const {municipality,terrainCache}=await import('./region.js?v=68');
  const area=municipality(region);
  area.exaggeration=terrainExaggeration;
  const style=mapStyle(region);
  for(const [id,corners] of Object.entries(surfaces)){
    style.sources[id]={type:'image',url:url(id==='snowpack'?'snowpack.png?v=74':id+'.png').href,coordinates:corners};
    const at=id==='snowpack'?style.layers.findIndex(l=>l.id==='hillshade')+1:style.layers.findIndex(l=>l.id==='water');
    style.layers.splice(at,0,{
      id,type:'raster',source:id,paint:{'raster-fade-duration':0,'raster-opacity':id==='snowpack'?
        .98:['interpolate',['linear'],['zoom'],11,0,14,1]}});
  }
  const renderBounds=new maplibregl.LngLatBounds(...region.bounds);
  for(const c of region.mask.geometry.coordinates[1])renderBounds.extend(c);
  const sw=renderBounds.getSouthWest(),ne=renderBounds.getNorthEast();
  // Asymmetric fixed-North (bearing = 0) tile bounds: renders continuous muted surrounding
  // Kakheti valley & Caucasus backdrop while skipping 100% of unreachable back/360° tiles!
  const tileBounds=[sw.lng-.55,sw.lat-.14,ne.lng+.55,ne.lat+.36];
  for(const id of ['basemap','relief'])style.sources[id].bounds=tileBounds;

  for(const layer of style.layers)if(['trail-line','trail-halo','trailhead'].includes(layer.id))layer.layout={...layer.layout,visibility:'none'};
  const foundations=prepareFoundations([...tiers,{ll:region.falls,elevation:946.145},{ll:festivalSite,elevation:463.7}]);
  // Sample conservative terrain height (max of DEM query & cached world height)
  // so camera flights arc cleanly over ridges and never clip into mountains.
  function worldHeightAt(x,y){
    if(area.world){
      const {left,top,cols,rows}=area.world;
      if(x>=left&&y>=top&&x<left+cols*192-24&&y<top+rows*192-24){
        const w=heightAt(area.world,x,y)*area.exaggeration;
        if(Number.isFinite(w)&&w>0)return w;
      }
    }
    return 0;
  }
  function groundHeightAt(x,y){
    let h=worldHeightAt(x,y);
    if(area.coords&&map){
      const q=map.queryTerrainElevation(area.coords(x,y));
      if(Number.isFinite(q)&&q>h)h=q;
    }
    return h;
  }
  function clearMountains(center,elevation,zoom,pitch,bearing,clearance){
    if(!area.local||!map?.transform)return elevation;
    const ll=maplibregl.LngLat.convert(center);
    const [cx,cy]=area.local(ll);
    const u=maplibregl.MercatorCoordinate.fromLngLat(ll).meterInMercatorCoordinateUnits();
    const lens=map.transform.cameraToCenterDistance||700;
    const dist=lens/(512*u*2**zoom);
    const pr=pitch*Math.PI/180,br=bearing*Math.PI/180;
    const horiz=dist*Math.sin(pr),vert=dist*Math.cos(pr);
    const rx=-horiz*Math.sin(br),ry=horiz*Math.cos(br);
    const sx=Math.cos(br)*65,sy=Math.sin(br)*65;
    let lift=0;
    for(const f of [0,.2,.4,.6,.8,1,1.15]){
      const px=cx+rx*f,py=cy+ry*f;
      let g=groundHeightAt(px,py);
      if(f>=.7){
        g=Math.max(g,groundHeightAt(px+sx,py+sy),groundHeightAt(px-sx,py-sy));
      }
      const need=f<.01?0:clearance*Math.min(1,f/.42);
      const rayZ=elevation+vert*f;
      if(g+need>rayZ)lift=Math.max(lift,g+need-rayZ);
    }
    return elevation+lift;
  }
  let flightRaf=0,flightAbort=null,origElevate=null;
  const restoreElevate=()=>{
    if(origElevate&&map){map._elevateCameraIfInsideTerrain=origElevate;origElevate=null}
  };
  area.cancelFlight=()=>{
    if(flightRaf){cancelAnimationFrame(flightRaf);flightRaf=0}
    if(flightAbort){flightAbort();flightAbort=null}
    restoreElevate();
    area.flight=null;
    if(map)map.setCenterClampedToGround(true);
  };
  // Exact single-timeline front-locked 3D camera flight:
  // Aims straight onto the landmark from the start so the final approach is a pure
  // forward glide with zero late centering, zero coarse-DEM bounce, and zero end correction.
  area.flyTo=(target,targetElev,durationMs,onDone)=>{
    area.cancelFlight();
    map.stop();
    const endCenter=maplibregl.LngLat.convert(target.center);
    const endPad={top:0,bottom:0,left:0,right:0,...(target.padding||{})};
    const endZoom=target.zoom??map.getZoom();
    const endPitch=target.pitch??map.getPitch();
    const endBearing=target.bearing??map.getBearing();
    if(!durationMs||durationMs<=0||!area.local){
      map.setCenterClampedToGround(false);
      map.jumpTo({center:endCenter,elevation:targetElev,zoom:endZoom,pitch:endPitch,bearing:endBearing,padding:endPad});
      map.setCenterClampedToGround(true);
      onDone?.();
      return;
    }
    const startCenter=map.getCenter();
    const [sx,sy]=area.local(startCenter),[ex,ey]=area.local(endCenter);
    const startZoom=map.getZoom(),startPitch=map.getPitch(),startBearing=map.getBearing();
    const startElev=map.getCameraTargetElevation();
    const sp=map.getPadding();
    const startPad={top:sp.top||0,bottom:sp.bottom||0,left:sp.left||0,right:sp.right||0};
    const dBearing=((endBearing-startBearing+540)%360)-180;
    const lens=map.transform.cameraToCenterDistance||700;
    const u0=maplibregl.MercatorCoordinate.fromLngLat(startCenter).meterInMercatorCoordinateUnits();
    const u1=maplibregl.MercatorCoordinate.fromLngLat(endCenter).meterInMercatorCoordinateUnits();
    const d0=lens/(512*u0*2**startZoom),d1=lens/(512*u1*2**endZoom),r=d1/d0;
    // Strong front-locked screen trajectory: aligns center, bearing, pitch, and padding
    // smoothly in the first half so the entire second half glides straight down the line of sight.
    const rIn=Math.min(1,r);
    const weight=s=>1-((1-s)**3.2)*(rIn**s);
    const front=s=>1-((1-s)**2.6);

    // Precompute smooth ridge-clearance lift strictly from accurate 24m lagodekhi.bin DEM
    // (never coarse z10 tiles!) along the camera eye ray only (f>=0.55).
    const N=32,need=new Float32Array(N+1);
    let maxNeed=0;
    for(let i=1;i<N;i++){
      const s=i/N,sf=front(s),w=weight(s);
      const cx=sx+(ex-sx)*w,cy=sy+(ey-sy)*w,cz=startElev+(targetElev-startElev)*w;
      const d=d0*r**s,pr=(startPitch+(endPitch-startPitch)*sf)*Math.PI/180,br=(startBearing+dBearing*sf)*Math.PI/180;
      const horiz=d*Math.sin(pr),vert=d*Math.cos(pr);
      const rx=-horiz*Math.sin(br),ry=horiz*Math.cos(br);
      const clr=78*Math.sin(Math.PI*s);
      let lift=0;
      for(const f of [.55,.8,1]){
        const gz=worldHeightAt(cx+rx*f,cy+ry*f);
        const req=gz+clr*Math.min(1,f/.55);
        const rayZ=cz+vert*f;
        if(req>rayZ)lift=Math.max(lift,req-rayZ);
      }
      if(lift>0){need[i]=lift;if(lift>maxNeed)maxNeed=lift}
    }
    const env=new Float32Array(need);
    if(maxNeed>0){
      for(let pass=0;pass<6;pass++){
        const tmp=env.slice();
        for(let i=1;i<N;i++)env[i]=Math.max(need[i],tmp[i-1]*.25+tmp[i]*.5+tmp[i+1]*.25);
      }
      for(let pass=0;pass<2;pass++){
        const tmp=env.slice();
        for(let i=1;i<N;i++)env[i]=tmp[i-1]*.25+tmp[i]*.5+tmp[i+1]*.25;
      }
      env[0]=0;env[N]=0;
    }
    const sampleEnv=s=>{
      if(!maxNeed)return 0;
      const f=s*N,i=Math.min(N-1,Math.floor(f)),u=f-i;
      return env[i]+(env[i+1]-env[i])*u;
    };

    const canvas=map.getCanvas();
    const stopOnUser=()=>area.cancelFlight();
    canvas.addEventListener('pointerdown',stopOnUser,{passive:true});
    canvas.addEventListener('wheel',stopOnUser,{passive:true});
    canvas.addEventListener('touchstart',stopOnUser,{passive:true});
    flightAbort=()=>{
      canvas.removeEventListener('pointerdown',stopOnUser);
      canvas.removeEventListener('wheel',stopOnUser);
      canvas.removeEventListener('touchstart',stopOnUser);
    };

    // Suppress MapLibre's coarse-DEM collision bounce during our own DEM-verified flight
    // so approaching a steep gorge (like Rocho) never bounces out and snaps back at the end.
    if(!origElevate&&typeof map._elevateCameraIfInsideTerrain==='function'){
      origElevate=map._elevateCameraIfInsideTerrain;
      map._elevateCameraIfInsideTerrain=()=>({});
    }

    map.setCenterClampedToGround(false);
    area.flight=true;
    let t0=0;
    const pad={top:0,bottom:0,left:0,right:0};
    const step=now=>{
      if(!t0)t0=now;
      const raw=Math.min(1,Math.max(0,(now-t0)/durationMs));
      const s=(1-(1-raw)**3)*.55+(raw*raw*(3-2*raw))*.45;
      const sf=front(s);
      const w=weight(s);
      pad.top=startPad.top+(endPad.top-startPad.top)*sf;
      pad.bottom=startPad.bottom+(endPad.bottom-startPad.bottom)*sf;
      pad.left=startPad.left+(endPad.left-startPad.left)*sf;
      pad.right=startPad.right+(endPad.right-startPad.right)*sf;
      if(raw>=1){
        flightRaf=0;
        if(flightAbort){flightAbort();flightAbort=null}
        area.flight=null;
        map.jumpTo({center:endCenter,elevation:targetElev,zoom:endZoom,pitch:endPitch,bearing:endBearing,padding:endPad});
        restoreElevate();
        map.setCenterClampedToGround(true);
        onDone?.();
        return;
      }
      const center=area.coords(sx+(ex-sx)*w,sy+(ey-sy)*w);
      const elevation=startElev+(targetElev-startElev)*w+sampleEnv(s);
      const zoom=startZoom+(endZoom-startZoom)*s;
      const pitch=startPitch+(endPitch-startPitch)*sf;
      const bearing=startBearing+dBearing*sf;
      map.jumpTo({center,elevation,zoom,pitch,bearing,padding:pad});
      flightRaf=requestAnimationFrame(step);
    };
    flightRaf=requestAnimationFrame(step);
  };
  let map;
  map = new maplibregl.Map({
    // Clamp interpolated centers without interrupting the animation with jumpTo.
    transformRequest:foundations,
    transformCameraUpdate:tr=>{
      const next={};
      if(tr.bearing)next.bearing=0;
      const center=area.constrain(tr.center);
      if(center!==tr.center)next.center=maplibregl.LngLat.convert(center);
      if(!area.flight&&map?.isEasing?.()&&area.local){
        const curElev=next.elevation??tr.elevation??0;
        const safe=clearMountains(next.center??tr.center,curElev,next.zoom??tr.zoom,next.pitch??tr.pitch,0,85);
        if(safe>curElev+1)next.elevation=safe;
      }
      return next;
    },
    container: 'map', style, center: bounds.getCenter(), zoom: 10, bearing: 0,
    pixelRatio:Math.min(1.5,devicePixelRatio),maxTileCacheSize:320,fadeDuration:0,

    dragPan:{maxSpeed:0},bearingSnap:0,
    maxZoom: 19, pitch:57, maxPitch:80, dragRotate:false, pitchWithRotate:false, touchPitch:false, renderWorldCopies: false,
    attributionControl: false,
  });
  map.touchZoomRotate?.disableRotation?.();
  map.keyboard?.disableRotation?.();
  // Drop only the gesture velocity buffer. Leave intentional camera flights
  // and audio-driven orbits alone. No secondary rotation after pointer-up.
  const brake=e=>{if(e.originalEvent)map.handlers?._inertia?.clear?.()};
  for(const name of ['drag','rotate','pitch','zoom'])map.on(name,brake);
  // MapLibre otherwise adds another 200ms of wheel easing after input stops.
  // Combine trackpad deltas once per paint, keeping the cursor as the pivot.
  let delta=0,wheelFrame=0,pivot;
  map.on('wheel',e=>{
    const ev=e.originalEvent;
    e.preventDefault();ev.preventDefault();
    const px=ev.deltaY*(ev.deltaMode===1?32:ev.deltaMode===2?360:1);
    delta-=Math.max(-.65,Math.min(.65,px*(ev.ctrlKey?.012:.0042)));
    const rect=map.getCanvas().getBoundingClientRect();
    pivot=map.unproject([ev.clientX-rect.left,ev.clientY-rect.top]);
    if(!wheelFrame)wheelFrame=requestAnimationFrame(()=>{
      wheelFrame=0;
      const z=Math.max(map.getMinZoom(),Math.min(map.getMaxZoom(),map.getZoom()+delta));
      delta=0;
      if(z!==map.getZoom())map.easeTo({zoom:z,around:pivot,duration:0},{originalEvent:ev});
    });
  });
  // The bundled MapLibre version freezes the DEM target during easeTo.
  // End that freeze on the same event as the flight. Otherwise the next
  // gesture begins at the old elevation and produces a second correction.
  map.on('moveend',()=>{
    if(map.terrain&&map.getCenterClampedToGround()&&!area.flight&&!map.isMoving()){
      if(map._elevationFreeze===true)map._elevationFreeze=false;
    }
  });
  let correcting=false;
  // Clamp the center independently so MapLibre can interpolate terrain elevation.
  map.on('move',()=>{
    if(correcting||map.isEasing()||area.flight)return;
    const p=map.getCenter(),q=area.constrain(p);
    if(q===p||p.distanceTo(q)<1)return;
    correcting=true;
    try{map.jumpTo({center:q,elevation:map.queryTerrainElevation(q)||0})}
    finally{correcting=false}
  });
  terrainCache(map,maplibregl.MercatorCoordinate.fromLngLat(region.falls),area);
  map.addControl(new maplibregl.AttributionControl({ compact:true, customAttribution:'<a href="./audio-credits.txt" target="_blank" rel="noopener">აუდიო</a>' }), 'bottom-right');
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left');

  const duration = () => motion.matches ? 0 : 700;
  function padding() {
    const short = matchMedia('(max-height: 500px) and (orientation: landscape)').matches;
    if (short && matchMedia('(max-width: 599px)').matches) return { top: 70, left: 20, right: 61, bottom: 96 };
    if (!short && matchMedia('(max-width: 780px)').matches) return { top: 75, left: 24, right: 62, bottom: 167 };
    return { top: 43, left: 47, right: 75, bottom: 43 };
  }
  let selection = bounds;
  function fit(nextBounds, ms = duration()) {
    selection = nextBounds;
    const insets = padding();
    if(selection===trailBounds && innerHeight>480)insets.bottom=Math.max(175,insets.bottom);
    if (selection === trailBounds) insets.top = Math.max(insets.top, 80);
    const camera=map.cameraForBounds(selection,{padding:insets,maxZoom:14,bearing:0});
    if(camera)map.easeTo({center:camera.center,zoom:camera.zoom+(selection===bounds?(innerWidth<600?.015:.15):0),pitch:selection===bounds?57:40,bearing:0,duration:ms});
  }
  function setMinimumZoom() {
    const overview = map.cameraForBounds(bounds, { padding: padding() });
    if (overview) map.setMinZoom(Math.max(0, overview.zoom - .25));
  }
  const focusTrail = () => fit(trailBounds);
  fit(bounds, 0);
  const loadTimeout = setTimeout(() => {
    status.textContent = 'რუკა ვერ ჩაიტვირთა. სცადე გვერდის გადატვირთვა.';
  }, 18000);

  map.once('load', () => {
    clearTimeout(loadTimeout);
    status.hidden = true;
    setMinimumZoom();
    map.setTerrain({source:'relief',exaggeration:terrainExaggeration});
    area.warmLandmark=ll=>{
      const tpl=map.getSource('basemap')?.tiles?.[0];
      foundations.warmSite?.(ll,tpl);
      area.warmForest?.(ll);
    };
    const allSites=[region.falls,...tiers.map(t=>t.ll)];
    allSites.forEach((ll,i)=>setTimeout(()=>foundations.warmSite?.(ll,map.getSource('basemap')?.tiles?.[0]),900+i*550));
    // Replace MapLibre's synchronous gl.readPixels() terrain picking & double
    // depth/coords FBO passes with a fast CPU ray-terrain intersection so
    // dragging, panning, rotating, and wheel-zooming never stall the GPU.
    if(map.terrain&&map.painter){
      map.painter.maybeDrawDepthAndCoords=()=>{};
      map.terrain.depthAtPoint=()=>1;
      map.terrain.pointCoordinate=pt=>{
        const tr=map.transform,m=tr._pixelMatrixInverse;
        if(!m)return null;
        const x=pt.x,y=pt.y;
        const rx=m[0]*x+m[4]*y+m[12],ry=m[1]*x+m[5]*y+m[13],rz=m[2]*x+m[6]*y+m[14],rw=m[3]*x+m[7]*y+m[15];
        const ox=rx+m[8],oy=ry+m[9],oz=rz+m[10],ow=rw+m[11];
        const x0=rx/rw,y0=ry/rw,z0=rz/rw,x1=ox/ow,y1=oy/ow,z1=oz/ow,dz=z1-z0;
        if(dz>=-1e-6)return null;
        const te=tr.elevation||0,ws=tr.worldSize;
        let z=te,mx=0,my=0;
        for(let i=0;i<4;i++){
          const d=((z-te)-z0)/dz;
          if(d<=0||d>1.5)return null;
          mx=(x0+(x1-x0)*d)/ws;my=(y0+(y1-y0)*d)/ws;
          const mc=new maplibregl.MercatorCoordinate(mx,my,z);
          const h=map.queryTerrainElevation(mc.toLngLat());
          if(h==null)break;
          if(Math.abs(h-z)<3){z=h;break}
          z+=(h-z)*.72;
        }
        return new maplibregl.MercatorCoordinate(mx,my,z);
      };
    }
    const card=document.querySelector('.trail-card'),cancel=document.querySelector('#cancel');
    const route=visible=>{
      area.activeTrailId=visible?4:-1;
      for(const id of ['trail-line','trail-halo','trailhead'])map.setLayoutProperty(id,'visibility',visible?'visible':'none');
      controls.trail.textContent=visible?'ბილიკის ნახვა':'წავიდეთ';
      cancel.textContent=visible?'ბილიკის დამალვა':'ახლა არა';
      map.triggerRepaint?.();
    };
    const baseAudio=story(card,map,area);
    const resetBase=()=>{baseAudio.stop();route(false);card.hidden=true;marker.setAttribute('aria-expanded','false')};
    const quests=createQuests(map,area,region,tiers,motion,resetBase);
    const dismiss=()=>{area.cancelFlight?.();quests.hide();resetBase();fit(bounds)};
    cancel.onclick=dismiss;
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!card.hidden)dismiss()});
    const marker=placeWaterfall(map, region.falls, ()=>{quests.hide(true);baseAudio.show("ninoskhevi",{id:'ninoskhevi',ll:region.falls,span:150,elevation:946.145},()=>route(false));card.hidden=false},area);
    import('./sound.js?v=90').then(m=>m.soundscape(map,region.falls,area));
    addLabel(map, 'ლაგოდეხი', region.town, area);
    mountVillages(map, region.town);
    for(const [id,center,zoom,pitch,bearing] of [
      ['festival',festivalSite,19,52,0],
      ['vineyard',area.coords(1320,8792),18.05,55,0]
    ]){
      const button=document.getElementById(id);
      if(!button)continue;
      button.disabled=false;
      button.onclick=()=>{
        map.stop();quests.hide();resetBase();selection=bounds;
        const target={center,zoom,pitch,bearing};
        const point=maplibregl.LngLat.convert(center);
        const align=()=>{
          if(map.isMoving()||map.getCenter().distanceTo(point)>2)return;
          const elevation=map.queryTerrainElevation(point);
          if(elevation!=null&&(Math.abs(map.getCameraTargetElevation()-elevation)>1||
            Math.abs(map.getZoom()-zoom)>.05||Math.abs(map.getPitch()-pitch)>.5)){
            map.jumpTo({...target,elevation});
          }
        };
        map.once('moveend',()=>requestAnimationFrame(align));
        map.easeTo({...target,duration:motion.matches?0:1100});
      };
    }
    document.querySelector('#route-distance').textContent = new Intl.NumberFormat('ka-GE').format(region.trailLengthKm) + ' კმ · ერთი მიმართულებით';
    for (const button of Object.values(controls)) if (button) button.disabled = false;
    controls.increase?.addEventListener('click', () => map.zoomIn({ duration: duration() }));
    controls.decrease?.addEventListener('click', () => map.zoomOut({ duration: duration() }));
    controls.overview?.addEventListener('click', dismiss);
    controls.trail?.addEventListener('click', ()=>{route(true);focusTrail()});

    map.on('resize', () => {
      if (!map.getContainer().clientWidth || !map.getContainer().clientHeight) return;
      setMinimumZoom();
      if (!area.orbiting&&!quests.active()&&map.getZoom() < 15) fit(selection, 0);
    });
  });
}

start().catch((error) => {
  console.error(error);
  status.textContent = 'რუკა ვერ ჩაიტვირთა. სცადე გვერდის გადატვირთვა ან სხვა ბრაუზერი.';
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(url('sw.js')).catch(console.warn);
}

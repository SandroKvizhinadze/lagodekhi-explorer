import {surfaces} from './winter.js?v=41';
import {festivalSite} from './festival.js?v=41';
import {prepareFoundations} from './foundations.js?v=41';
import {story} from './stories.js?v=42';
import {createQuests} from './quests.js?v=42';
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
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      parcels:{type:'geojson',data:url('parcels.json').href,maxzoom:14,tolerance:.42},
      valley:{type:'image',url:url('valley.png').href,coordinates:[[45.89667283941043,42.02184561843651],[46.45341758029479,42.02184561843651],[46.45341758029479,41.62077601865096],[45.89667283941043,41.62077601865096]]},
      basemap: {
        type: 'vector', url: 'https://tiles.openfreemap.org/planet',
        attribution: '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>',
      },
      relief: { type:'raster-dem',encoding:'terrarium',tileSize:256,maxzoom:14,tiles:['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'] },
      elevation: {
        type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 14,
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        attribution: '© Mapzen',
      },
      municipality: { type: 'geojson', data: region.boundary },
      outside: { type: 'geojson', data: region.mask },
      trail: { type: 'geojson', data: region.trail },
      town: { type: 'geojson', data: point(region.town) },
      start: { type: 'geojson', data: point(region.trail.geometry.coordinates[0]) },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#495d3e' } },
      {id:'valley',type:'raster',source:'valley',paint:{'raster-opacity':['interpolate',['linear'],['zoom'],9,.59,13,1],'raster-fade-duration':0}},
      { id: 'landcover', type: 'fill', source: 'basemap', 'source-layer': 'landcover', paint: { 'fill-color':['interpolate',['linear'],['zoom'],11,['match',['get','class'],['wood','forest'],'#18513f','farmland','#566b35','grass','#597741','#283a2b'],16,['match',['get','class'],'wood','#39654a','grass','#769950','farmland','#859751','rock','#686553','#496949']], 'fill-opacity': .82 } },
      { id: 'landuse', type: 'fill', source: 'basemap', 'source-layer': 'landuse', paint: { 'fill-color':['match',['get','class'],'residential','#557442','#30342d'], 'fill-opacity': .36 } },
      {id:'plots',type:'fill',source:'parcels',minzoom:11,paint:{
        'fill-color':['match',['get','shade'],0,'#836537',1,'#725534',2,'#927846',3,'#937239','#978359'],
        'fill-opacity':['interpolate',['linear'],['zoom'],11,0,14,.55,17,.89]}},
      { id: 'water', type: 'fill', source: 'basemap', 'source-layer': 'water', paint: { 'fill-color': '#197979' } },
      { id: 'hillshade', type: 'hillshade', source: 'elevation', paint: {
        'hillshade-illumination-direction': 300, 'hillshade-exaggeration': .46,
        'hillshade-shadow-color': '#080d0e', 'hillshade-highlight-color': '#778370',
        'hillshade-accent-color': '#1c251d',
      } },
      { id: 'streams', type: 'line', source: 'basemap', 'source-layer': 'waterway', paint: { 'line-color':['interpolate',['linear'],['zoom'],11,'#32bdbd',16,'#21bab8'], 'line-width': ['interpolate',['exponential',1.6],['zoom'],8,1.4,14,2.8,18,19,20,60], 'line-opacity':['match',['get','class'],'river',.24,.78] } },
      { id: 'roads', type: 'line', source: 'basemap', 'source-layer': 'transportation',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['match', ['get','class'], ['path','track','pedestrian','steps','footway'],'#927c59', ['motorway','trunk','primary'], '#6a715e', ['secondary','tertiary'], '#50584d', '#363f39'],
          'line-width': ['interpolate', ['exponential',1.8], ['zoom'], 8,.65,12,1.25,14,2.4,16,['match',['get','class'],['path','track','pedestrian'],2.2,6.8],19,['match',['get','class'],['path','track','pedestrian','steps','footway'],7,['primary','secondary','trunk'],78,51]],
        },
      },
      { id: 'villages', type: 'symbol', source: 'basemap', 'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['village', 'hamlet']]],
        minzoom: 11.5,
        layout: {
          'text-field': ['coalesce', ['get','name:ka'], ['get','name']],
          'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10, 14, 13],
          'text-padding': 6,
        },
        paint: { 'text-color': '#a8b1a5', 'text-halo-color': '#151b17', 'text-halo-width': 1.2 },
      },
      { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': '#091015', 'fill-opacity': 1 } },
      line('municipality-glow', 'municipality', { 'line-color': '#a8e04d', 'line-width': 9, 'line-blur': 5, 'line-opacity': .4 }),
      line('municipality-outline', 'municipality', { 'line-color': '#a8d650', 'line-width': 1.8 }),
      line('trail-halo', 'trail', { 'line-color': '#141d13', 'line-width': 8 }),
      line('trail-line', 'trail', { 'line-color': '#dcfa91', 'line-width': 3, 'line-dasharray': [1.5, 1.35] }),
      { id: 'town-point', type: 'circle', source: 'town', paint: { 'circle-radius': 4, 'circle-color': '#edf2e9', 'circle-stroke-width': 2, 'circle-stroke-color': '#161b1b' } },
      { id: 'trailhead', type: 'circle', source: 'start', paint: { 'circle-radius': 5, 'circle-color': '#1c2615', 'circle-stroke-width': 2, 'circle-stroke-color': '#e1ffa8' } },
    ],
  };
}

function addLabel(map, title, coordinates) {
  const element = document.createElement('span');
  element.className = 'place-tag';
  element.textContent = title;
  const label = new maplibregl.Marker({ element, anchor: 'top', offset: [0, 12] })
    .setLngLat(coordinates).addTo(map);
  label.getElement().setAttribute('role','button');
  element.tabIndex=0; element.title='ლაგოდეხის გადიდება';
  const townZoom=()=>{
    map.stop();
    const target={center:coordinates,zoom:16.8,pitch:40,bearing:0};
    let active=true;
    const cancel=()=>{active=false;map.off('movestart',cancel);map.off('idle',align)};
    function align(){
      if(!active||map.isMoving())return;
      cancel();
      const elevation=map.queryTerrainElevation(coordinates);
      if(elevation)map.jumpTo({...target,elevation});
    }
    map.once('moveend',()=>{
      map.once('movestart',cancel);
      map.once('idle',align);
    });
    map.easeTo({...target,duration:motion.matches?0:850});
  };
  const hideLabel=()=>{element.hidden=map.getZoom()>16.9};
  map.on('zoom',hideLabel);
  element.onclick=townZoom;
  element.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')townZoom()};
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
    label.setAttribute('aria-expanded','true');
    choose();
    const zoom=Math.min(15.95,Math.log2(Math.min(stage.clientHeight*.34,stage.clientWidth*.64)/(512*unit*110)));
    // Use a shallower approach inside the canyon to clear the foreground ridge.
    const target={center:coordinates,zoom,pitch:33,bearing:0};
    map.stop();
    function align(){
      const elevation=map.queryTerrainElevation(coordinates);
      if(area.orbiting||!elevation||map.isMoving()||document.querySelector('.trail-card').hidden||map.getZoom()<14||map.getCenter().distanceTo(maplibregl.LngLat.convert(coordinates))>300)return;
      if(Math.abs(map.getCameraTargetElevation()-elevation)>1||Math.abs(map.getPitch()-33)>1||Math.abs(map.getZoom()-zoom)>.1||map.getCenter().distanceTo(maplibregl.LngLat.convert(coordinates))>2)
        map.jumpTo({...target,elevation});
    }
    map.once('moveend',()=>requestAnimationFrame(align));
    map.easeTo({...target,duration:motion.matches?0:950});
  }
  label.addEventListener('click',selectFalls);
  map.on('click',event=>{
    if(area.occluded)return;
    const {x,y}=event.point;
    if(x>=Math.min(hit.left,hit.x-18)&&x<=Math.max(hit.right,hit.x+18)&&
       y>=Math.min(hit.top,hit.y-18)&&y<=Math.max(hit.bottom,hit.y+18))selectFalls();
  });
  import('./waterfall.js?v=41').then(({ mountWaterfall }) => {
    mountWaterfall(map,origin,motion,area);
  }).catch((error) => console.warn('3D waterfall unavailable', error));
  return label;
}

async function start() {
  const [response,tiers]=await Promise.all([fetch(url('region.json')),fetch(url('treks.json')).then(r=>r.json())]);
  if (!response.ok) throw new Error('Map geometry unavailable');
  const region = await response.json();
  region.mask.geometry.coordinates[0]=[[-120,-60],[160,-60],[160,80],[-120,80],[-120,-60]];
  const bounds = new maplibregl.LngLatBounds(...region.bounds);
  const trailBounds = new maplibregl.LngLatBounds(region.falls, region.falls);
  for (const coordinate of region.trail.geometry.coordinates) trailBounds.extend(coordinate);

  const {municipality,terrainCache}=await import('./region.js?v=27');
  const area=municipality(region);
  area.exaggeration=terrainExaggeration;
  const style=mapStyle(region);
  for(const [id,corners] of Object.entries(surfaces)){
    style.sources[id]={type:'image',url:url(id+'.png').href,coordinates:corners};
    style.layers.splice(style.layers.findIndex(l=>l.id==='water'),0,{
      id,type:'raster',source:id,paint:{'raster-fade-duration':0,'raster-opacity':id==='snowpack'?
        .98:['interpolate',['linear'],['zoom'],11,0,14,1]}});
  }
  for(const id of ['basemap','elevation','relief'])style.sources[id].bounds=region.bounds.flat();

  for(const layer of style.layers)if(['trail-line','trail-halo','trailhead'].includes(layer.id))layer.layout={...layer.layout,visibility:'none'};
  const map = new maplibregl.Map({
    // Clamp interpolated centers without interrupting the animation with jumpTo.
    transformRequest:prepareFoundations([...tiers,{ll:region.falls,elevation:946.145},{ll:festivalSite,elevation:463.7}]),
    transformCameraUpdate:tr=>{
      const next=area.flight?area.flight(tr):{};
      const center=area.constrain(tr.center);
      if(center!==tr.center)next.center=maplibregl.LngLat.convert(center);
      return next;
    },
    container: 'map', style, center: bounds.getCenter(), zoom: 10,
    pixelRatio:Math.min(1.5,devicePixelRatio),maxTileCacheSize:96,

    dragPan:{maxSpeed:0},bearingSnap:0,
    maxZoom: 19, pitch:57, maxPitch:80, dragRotate:true, touchPitch:true, renderWorldCopies: false,
    attributionControl: false,
  });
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
    if(correcting||map.isEasing())return;
    const p=map.getCenter(),q=area.constrain(p);
    if(q===p||p.distanceTo(q)<1)return;
    correcting=true;
    try{map.jumpTo({center:q,elevation:map.queryTerrainElevation(q)||0})}
    finally{correcting=false}
  });
  terrainCache(map,maplibregl.MercatorCoordinate.fromLngLat(region.falls),area);
  map.addControl(new maplibregl.NavigationControl({showZoom:false,visualizePitch:true}),'bottom-right');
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
    const card=document.querySelector('.trail-card'),cancel=document.querySelector('#cancel');
    const route=visible=>{
      for(const id of ['trail-line','trail-halo','trailhead'])map.setLayoutProperty(id,'visibility',visible?'visible':'none');
      controls.trail.textContent=visible?'ბილიკის ნახვა':'წავიდეთ';
      cancel.textContent=visible?'ბილიკის დამალვა':'ახლა არა';
    };
    const baseAudio=story(card,map,area);
    const resetBase=()=>{baseAudio.stop();route(false);card.hidden=true;marker.setAttribute('aria-expanded','false')};
    const quests=createQuests(map,area,region,tiers,motion,resetBase);
    const dismiss=()=>{quests.hide();resetBase();fit(bounds)};
    cancel.onclick=dismiss;
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!card.hidden)dismiss()});
    const marker=placeWaterfall(map, region.falls, ()=>{quests.hide();baseAudio.show("ninoskhevi",{id:'ninoskhevi',ll:region.falls,span:150,elevation:946.145},()=>route(false));card.hidden=false},area);
    import('./sound.js?v=41').then(m=>m.soundscape(map,region.falls,area));
    addLabel(map, 'ლაგოდეხი', region.town);
    for(const [id,center,zoom,pitch,bearing] of [
      ['festival',festivalSite,19,52,-12],
      ['vineyard',area.coords(1320,8792),18.05,55,23]
    ]){
      const button=document.getElementById(id);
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
    for (const button of Object.values(controls)) button.disabled = false;
    controls.increase.addEventListener('click', () => map.zoomIn({ duration: duration() }));
    controls.decrease.addEventListener('click', () => map.zoomOut({ duration: duration() }));
    controls.overview.addEventListener('click', dismiss);
    controls.trail.addEventListener('click', ()=>{route(true);focusTrail()});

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

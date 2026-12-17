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
      falls: { type:'geojson',data:point(region.falls) },
      municipality: { type: 'geojson', data: region.boundary },
      outside: { type: 'geojson', data: region.mask },
      trail: { type: 'geojson', data: region.trail },
      town: { type: 'geojson', data: point(region.town) },
      start: { type: 'geojson', data: point(region.trail.geometry.coordinates[0]) },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#141819' } },
      { id: 'landcover', type: 'fill', source: 'basemap', 'source-layer': 'landcover', paint: { 'fill-color':['interpolate',['linear'],['zoom'],11,['match',['get','class'],['wood','forest'],'#18513f','#242c25'],16,['match',['get','class'],'wood','#39654a','grass','#71834c','rock','#686553','#496949']], 'fill-opacity': .82 } },
      { id: 'landuse', type: 'fill', source: 'basemap', 'source-layer': 'landuse', paint: { 'fill-color': '#30342d', 'fill-opacity': .36 } },
      { id: 'water', type: 'fill', source: 'basemap', 'source-layer': 'water', paint: { 'fill-color': '#197979' } },
      { id: 'hillshade', type: 'hillshade', source: 'elevation', paint: {
        'hillshade-illumination-direction': 300, 'hillshade-exaggeration': .46,
        'hillshade-shadow-color': '#080d0e', 'hillshade-highlight-color': '#778370',
        'hillshade-accent-color': '#1c251d',
      } },
      { id: 'streams', type: 'line', source: 'basemap', 'source-layer': 'waterway', paint: { 'line-color':['interpolate',['linear'],['zoom'],11,'#32bdbd',16,'#21bab8'], 'line-width': ['interpolate',['exponential',1.6],['zoom'],8,1.4,14,2.8,18,19,20,60], 'line-opacity': .78 } },
      {id:'buildings',type:'fill',source:'basemap','source-layer':'building',minzoom:10.5,paint:{'fill-color':'#899180','fill-outline-color':'#c3cfb4'}},
      ...[16,4].map(radius=>({id:'beacon'+radius,type:'circle',source:'falls',paint:{'circle-radius':radius,'circle-color':'#64fff0','circle-blur':radius===16?.85:.06,'circle-opacity':['interpolate',['linear'],['zoom'],12,.94,14.8,0]}})),
      { id: 'roads', type: 'line', source: 'basemap', 'source-layer': 'transportation',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['match', ['get','class'], ['motorway','trunk','primary'], '#6a715e', ['secondary','tertiary'], '#50584d', '#363f39'],
          'line-width': ['interpolate', ['exponential',1.8], ['zoom'], 8,.65,12,1.25,14,2.4,16,['match',['get','class'],['path','track','pedestrian'],2.2,6.8],19,['match',['get','class'],['path','track','pedestrian'],10,['primary','secondary','trunk'],78,51]],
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
  label.className = 'waterfall-name';
  label.textContent = document.querySelector('#trail-title').textContent;
  const stage = map.getContainer();
  stage.append(label);

  // Only the HTML label and touch target use screen coordinates.
  let hit;
  area.projectFalls=(x,y,top,bottom,left,right)=>{
    hit={x,y,top,bottom,left,right};
    label.style.transform='translate3d('+x+'px,'+(Math.min(y-12,top)-7)+'px,0) translate(-50%,-100%)';
  };
  const p=map.project(coordinates);
  area.projectFalls(p.x,p.y,p.y,p.y,p.x,p.x);
  label.addEventListener('click',()=>{
    choose();
    const zoom=Math.min(15.95,Math.log2(Math.min(stage.clientHeight*.34,stage.clientWidth*.64)/(512*unit*110)));
    // Use a shallower approach inside the canyon to clear the foreground ridge.
    const target={center:coordinates,zoom,pitch:33,bearing:0};
    map.stop();
    function align(){
      const elevation=map.queryTerrainElevation(coordinates);
      if(!elevation||map.isMoving()||document.querySelector('.trail-card').hidden||map.getZoom()<14||map.getCenter().distanceTo(maplibregl.LngLat.convert(coordinates))>300)return;
      if(Math.abs(map.getCameraTargetElevation()-elevation)>1||map.getCenter().distanceTo(maplibregl.LngLat.convert(coordinates))>2)
        map.jumpTo({...target,elevation});
    }
    map.easeTo({...target,duration:motion.matches?0:950});
    map.once('idle',align);
    map.once('moveend',()=>requestAnimationFrame(align));
  });
  map.on('click',event=>{
    const {x,y}=event.point;
    const beacon=map.project(coordinates);
    if(map.getZoom()<14.8&&Math.hypot(x-beacon.x,y-beacon.y)<=18){label.click();return}
    if(x>=Math.min(hit.left,hit.x-18)&&x<=Math.max(hit.right,hit.x+18)&&
       y>=Math.min(hit.top,hit.y-18)&&y<=Math.max(hit.bottom,hit.y+18))label.click();
  });
  import('./waterfall.js?v=25').then(({ mountWaterfall }) => {
    mountWaterfall(map,origin,motion,area);
  }).catch((error) => console.warn('3D waterfall unavailable', error));
}

async function start() {
  const response = await fetch(url('region.json'));
  if (!response.ok) throw new Error('Map geometry unavailable');
  const region = await response.json();
  region.mask.geometry.coordinates[0]=[[-120,-60],[160,-60],[160,80],[-120,80],[-120,-60]];
  const bounds = new maplibregl.LngLatBounds(...region.bounds);
  const trailBounds = new maplibregl.LngLatBounds(region.falls, region.falls);
  for (const coordinate of region.trail.geometry.coordinates) trailBounds.extend(coordinate);

  const {municipality,terrainCache}=await import('./region.js?v=25');
  const area=municipality(region);
  const style=mapStyle(region);
  for(const id of ['basemap','elevation','relief'])style.sources[id].bounds=region.bounds.flat();

  for(const layer of style.layers)if(['trail-line','trail-halo','trailhead'].includes(layer.id))layer.layout={...layer.layout,visibility:'none'};
  const map = new maplibregl.Map({
    container: 'map', style, center: bounds.getCenter(), zoom: 10,
    pixelRatio:Math.min(1.5,devicePixelRatio),maxTileCacheSize:96,

    maxZoom: 19, pitch:57, maxPitch:80, dragRotate:true, touchPitch:true, renderWorldCopies: false,
    attributionControl: false,
  });
  let correcting=false;
  // Clamp the center independently so MapLibre can interpolate terrain elevation.
  map.on('move',()=>{
    if(correcting)return;
    const p=map.getCenter(),q=area.constrain(p);
    if(q===p||p.distanceTo(q)<1)return;
    correcting=true;
    try{map.jumpTo({center:q,elevation:map.queryTerrainElevation(q)||0})}
    finally{correcting=false}
  });
  terrainCache(map,maplibregl.MercatorCoordinate.fromLngLat(region.falls),area);
  map.addControl(new maplibregl.NavigationControl({showZoom:false,visualizePitch:true}),'bottom-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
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
    const dismiss=()=>{route(false);card.hidden=true;fit(bounds)};
    cancel.onclick=dismiss;
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!card.hidden)dismiss()});
    placeWaterfall(map, region.falls, ()=>{card.hidden=false},area);
    import('./sound.js?v=25').then(m=>m.soundscape(map,region.falls));
    addLabel(map, 'ლაგოდეხი', region.town);
    document.querySelector('#route-distance').textContent = new Intl.NumberFormat('ka-GE').format(region.trailLengthKm) + ' კმ · ერთი მიმართულებით';
    for (const button of Object.values(controls)) button.disabled = false;
    controls.increase.addEventListener('click', () => map.zoomIn({ duration: duration() }));
    controls.decrease.addEventListener('click', () => map.zoomOut({ duration: duration() }));
    controls.overview.addEventListener('click', dismiss);
    controls.trail.addEventListener('click', ()=>{route(true);focusTrail()});

    map.on('resize', () => {
      if (!map.getContainer().clientWidth || !map.getContainer().clientHeight) return;
      setMinimumZoom();
      if (map.getZoom() < 15) fit(selection, 0);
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

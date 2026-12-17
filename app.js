function canopy(map){
  // A seamless atlas of tiny crowns clipped by vector forest boundaries.
  const tile=document.createElement('canvas');
  tile.width=tile.height=512;
  const c=tile.getContext('2d');
  let seed=3942;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const trees=Array.from({length:1540},()=>{
    const x=random()*512,y=random()*512;
    const patch=Math.sin(x*Math.PI/64)+Math.cos(y*Math.PI/128)+Math.sin((x+y)*Math.PI/128);
    return {x,y,r:5+random()*7,pine:random()<.58,hue:Math.floor(151-patch*6+random()*13),l:19+random()*12+patch*2};
  }).sort((a,b)=>a.y-b.y);
  for(const dy of [-512,0,512])for(const tree of trees)for(const dx of [-512,0,512]){
    const {x,y,r,pine,hue,l}=tree;
    if(x+dx < -20||x+dx>532||y+dy < -20||y+dy>532)continue;
    c.save();c.translate(x+dx,y+dy);c.scale(r,r);
    const color=d=>'hsl('+hue+',45%,'+(l+d)+'%)';
    function poly(points,fill){
      c.fillStyle=fill;c.beginPath();
      for(const [u,v] of points)c.lineTo(u,v);
      c.closePath();c.fill();
    }
    c.fillStyle='#041f20aa';c.beginPath();c.ellipse(.34,.49,1,.57,.3,0,Math.PI*2);c.fill();
    if(pine){
      for(const i of [0,1]){
        const w=.86-i*.23,h=.58-i*.5;
        poly([[-w,h],[0,h-1.42],[w,h],[0,h+.16]],color(-6+i*4));
        poly([[-w,h],[0,h-1.42],[-.12,h+.1]],color(5+i*5));
      }
    }else{
      poly([[-1,0],[-.5,-.8],[.32,-1],[1,-.3],[.72,.58],[0,.9],[-.84,.57]],color(-5));
      poly([[-1,0],[-.5,-.8],[.32,-1],[.44,-.14],[-.36,.42]],color(5));
      poly([[-.5,-.8],[.32,-1],[-.26,-.14]],color(12));
    }
    c.restore();
  }
  map.addImage('canopy',c.getImageData(0,0,512,512),{pixelRatio:2});
  map.addLayer({id:'woodland-overview',type:'fill',source:'basemap','source-layer':'landcover',
    filter:['in',['get','class'],['literal',['wood','forest']]],
    paint:{'fill-pattern':'canopy','fill-opacity':['interpolate',['linear'],['zoom'],8,.68,12.8,.83,14.4,.2,15.7,0]}},'water');
}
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
      relief: { type:'raster-dem',encoding:'terrarium',tileSize:256,maxzoom:13,tiles:['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'] },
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
        'hillshade-illumination-direction': 300, 'hillshade-exaggeration': ['interpolate',['linear'],['zoom'],10,.3,15,.8],
        'hillshade-shadow-color': '#080d0e', 'hillshade-highlight-color': '#778370',
        'hillshade-accent-color': '#1c251d',
      } },
      { id: 'streams', type: 'line', source: 'basemap', 'source-layer': 'waterway', paint: { 'line-color':['interpolate',['linear'],['zoom'],11,'#32bdbd',16,'#21bab8'], 'line-width': ['interpolate',['exponential',1.6],['zoom'],8,1.4,14,2.8,18,19,20,60], 'line-opacity': .78 } },
      {id:'current',type:'line',source:'basemap','source-layer':'waterway',minzoom:6,paint:{'line-color':'#b7ffef','line-width':['interpolate',['linear'],['zoom'],10,.65,18,2],'line-dasharray':[2,12],'line-opacity':.6}},
      {id:'buildings',type:'fill',source:'basemap','source-layer':'building',minzoom:14,paint:{'fill-color':'#899180','fill-outline-color':'#c3cfb4'}},
      ...[16,4].map(radius=>({id:'beacon'+radius,type:'circle',source:'falls',paint:{'circle-radius':radius,'circle-color':'#64fff0','circle-blur':radius===16?.85:.06,'circle-opacity':['interpolate',['linear'],['zoom'],12,.94,14.8,0]}})),
      { id: 'roads', type: 'line', source: 'basemap', 'source-layer': 'transportation',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['match', ['get','class'], ['motorway','trunk','primary'], '#6a715e', ['secondary','tertiary'], '#50584d', '#363f39'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, .65, 12, 1.25, 16, 3.8],
        },
      },
      { id: 'villages', type: 'symbol', source: 'basemap', 'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['village', 'hamlet']]],
        minzoom: 10,
        layout: {
          'text-field': ['coalesce', ['get','name:ka'], ['get','name']],
          'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10, 14, 13],
          'text-padding': 6,
        },
        paint: { 'text-color': '#a8b1a5', 'text-halo-color': '#151b17', 'text-halo-width': 1.2 },
      },
      { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': '#090c0e', 'fill-opacity': .62 } },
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
  label.getElement().removeAttribute('role');
  label.getElement().removeAttribute('aria-label');
}

function placeWaterfall(map, coordinates, choose) {
  const origin = maplibregl.MercatorCoordinate.fromLngLat(coordinates);
  const unit = origin.meterInMercatorCoordinateUnits();
  // The water drops from y=2.99 to y=0.32 in the model.
  const metersPerUnit = 68 / (2.99 - .32);
  const width = 5.64 * metersPerUnit;
  const height = 4.7 * metersPerUnit;
  const corner = (east, north) => new maplibregl.MercatorCoordinate(
    origin.x + east * unit, origin.y - north * unit
  ).toLngLat();
  // Align the base pool with the mapped waterfall location.
  const northwest = corner(-width / 2, height * .83);
  const southeast = corner(width / 2, -height * .17);
  const label = document.createElement('button');
  label.type = 'button';
  label.className = 'waterfall-name';
  label.textContent = document.querySelector('#trail-title').textContent;
  const stage = map.getContainer();
  stage.append(label);

  function project() {
    const start = map.project(northwest);
    const end = map.project(southeast);
    const w = end.x - start.x;
    label.style.transform = 'translate3d(' + (start.x+w/2) + 'px,' + (start.y+w*.055-4-Math.max(0,Math.min(12,(15-map.getZoom())*5))) + 'px,0) translate(-50%,-100%)';
  }
  project();
  map.on('move', project);
  map.on('resize', project);map.on('terrain',project);map.on('idle',project);
  label.addEventListener('click', () => {
    choose();
    if (map.getZoom() >= 16)return;
    const height = stage.clientHeight;
    const card = document.querySelector('.trail-card');
    const compact = getComputedStyle(card).position === 'absolute';
    const bottom = compact && stage.clientHeight>480 ? card.getBoundingClientRect().top - stage.getBoundingClientRect().top : height;
    const available = Math.max(100,bottom - (compact ? 65 : 0));
    const offset = bottom - available * .28 - height / 2;
    const zoom = Math.min(17.5,Math.log2(stage.clientWidth*.8/(512*unit*90)), Math.log2(available * .53 / (512 * unit * 112)));
    if(map.getTerrain())map.setTerrain(null);
    map.easeTo({ center: coordinates, offset: [height<=480?stage.clientWidth*.17:0, offset], zoom,
      duration: motion.matches ? 0 : 950 });
  });
  map.on('click', (event) => {
    const start = map.project(northwest);
    const end = map.project(southeast);
    if(event.point.dist(map.project(coordinates))<18 || (event.point.x>=start.x&&event.point.x<=end.x&&event.point.y>=start.y&&event.point.y<=end.y))label.click();
  });
  import('./waterfall.js?v=12').then(({ mountWaterfall }) => {
    mountWaterfall(map, origin, unit * metersPerUnit, motion);
  }).catch((error) => console.warn('3D waterfall unavailable', error));
}

async function start() {
  const response = await fetch(url('region.json'));
  if (!response.ok) throw new Error('Map geometry unavailable');
  const region = await response.json();
  const bounds = new maplibregl.LngLatBounds(...region.bounds);
  const trailBounds = new maplibregl.LngLatBounds(region.falls, region.falls);
  for (const coordinate of region.trail.geometry.coordinates) trailBounds.extend(coordinate);

  const style=mapStyle(region);
  for(const layer of style.layers)if(['trail-line','trail-halo','trailhead'].includes(layer.id))layer.layout={...layer.layout,visibility:'none'};
  const map = new maplibregl.Map({
    container: 'map', style, center: bounds.getCenter(), zoom: 10,
    maxZoom: 19, maxPitch: 0, dragRotate: false, touchPitch: false, renderWorldCopies: false,
    attributionControl: false,
  });
  map.touchZoomRotate.disableRotation();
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
    map.fitBounds(selection, { padding: insets, duration: ms, maxZoom: 14 });
  }
  function setMinimumZoom() {
    const overview = map.cameraForBounds(bounds, { padding: padding() });
    if (overview) map.setMinZoom(Math.max(0, overview.zoom - .25));
  }
  function containCenter() {
    const center = map.getCenter();
    const lng = Math.max(bounds.getWest() - .05, Math.min(bounds.getEast() + .05, center.lng));
    const lat = Math.max(bounds.getSouth() - .04, Math.min(bounds.getNorth() + .04, center.lat));
    if (lng !== center.lng || lat !== center.lat) map.easeTo({ center: [lng, lat], duration: motion.matches ? 0 : 200 });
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
    // Use the DEM at regional scales, then transition to the local miniature.
    function terrain(){
      const zoom=map.getZoom();
      const amount=Math.round(Math.min(.7,Math.max(0,(12.8-zoom)*.55))*10)/10;
      if((map.getTerrain()?.exaggeration||0)!==amount)map.setTerrain(amount?{source:'relief',exaggeration:amount}:null);
    }
    canopy(map);terrain();map.on('zoomend',terrain);
    const card=document.querySelector('.trail-card'),cancel=document.querySelector('#cancel');
    const route=visible=>{
      for(const id of ['trail-line','trail-halo','trailhead'])map.setLayoutProperty(id,'visibility',visible?'visible':'none');
      controls.trail.textContent=visible?'ბილიკის ნახვა':'წავიდეთ';
      cancel.textContent=visible?'ბილიკის დამალვა':'ახლა არა';
    };
    const dismiss=()=>{route(false);card.hidden=true;fit(bounds)};
    cancel.onclick=dismiss;
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!card.hidden)dismiss()});
    placeWaterfall(map, region.falls, ()=>{card.hidden=false});
    import('./sound.js?v=12').then(m=>m.soundscape(map,region.falls));
    let phase=0;
    setInterval(()=>{
      if(document.hidden||motion.matches||map.isMoving())return;
      phase=(phase+1)%14;
      map.setPaintProperty('current','line-dasharray',phase<=12?[0,phase,2,12-phase]:[1,12,1,0]);
    },160);
    addLabel(map, 'ლაგოდეხი', region.town);
    document.querySelector('#route-distance').textContent = new Intl.NumberFormat('ka-GE').format(region.trailLengthKm) + ' კმ · ერთი მიმართულებით';
    for (const button of Object.values(controls)) button.disabled = false;
    controls.increase.addEventListener('click', () => map.zoomIn({ duration: duration() }));
    controls.decrease.addEventListener('click', () => map.zoomOut({ duration: duration() }));
    controls.overview.addEventListener('click', dismiss);
    controls.trail.addEventListener('click', ()=>{route(true);focusTrail()});
    map.on('moveend', containCenter);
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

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
      { id: 'background', type: 'background', paint: { 'background-color': '#141819' } },
      { id: 'landcover', type: 'fill', source: 'basemap', 'source-layer': 'landcover', paint: { 'fill-color': '#242c25', 'fill-opacity': .82 } },
      { id: 'landuse', type: 'fill', source: 'basemap', 'source-layer': 'landuse', paint: { 'fill-color': '#30342d', 'fill-opacity': .36 } },
      { id: 'water', type: 'fill', source: 'basemap', 'source-layer': 'water', paint: { 'fill-color': '#1b383b' } },
      { id: 'hillshade', type: 'hillshade', source: 'elevation', paint: {
        'hillshade-illumination-direction': 300, 'hillshade-exaggeration': .3,
        'hillshade-shadow-color': '#080d0e', 'hillshade-highlight-color': '#778370',
        'hillshade-accent-color': '#1c251d',
      } },
      { id: 'streams', type: 'line', source: 'basemap', 'source-layer': 'waterway', paint: { 'line-color': '#41676b', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, .6, 14, 1.9], 'line-opacity': .78 } },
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

function placeWaterfall(map, coordinates, focusTrail) {
  const origin = maplibregl.MercatorCoordinate.fromLngLat(coordinates);
  const unit = origin.meterInMercatorCoordinateUnits();
  // The water drops from y=2.99 to y=0.32 in the model.
  const metersPerUnit = 40 / (2.99 - .32);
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
    label.style.transform = 'translate3d(' + (start.x+w/2) + 'px,' + (start.y-4) + 'px,0) translate(-50%,-100%)';
  }
  project();
  map.on('move', project);
  map.on('resize', project);
  label.addEventListener('click', () => {
    if (map.getZoom() >= 16) {
      focusTrail();
      return;
    }
    const height = stage.clientHeight;
    const card = document.querySelector('.trail-card');
    const compact = getComputedStyle(card).position === 'absolute';
    const bottom = compact ? card.getBoundingClientRect().top - stage.getBoundingClientRect().top : height;
    const available = bottom - (compact ? 65 : 0);
    const offset = bottom - available * .28 - height / 2;
    const zoom = Math.min(17.5, Math.log2(available * .56 / (512 * unit * 58)));
    map.easeTo({ center: coordinates, offset: [0, offset], zoom,
      duration: motion.matches ? 0 : 950 });
  });
  map.on('click', (event) => {
    const start = map.project(northwest);
    const end = map.project(southeast);
    if (event.point.x >= start.x && event.point.x <= end.x &&
        event.point.y >= start.y && event.point.y <= end.y) focusTrail();
  });
  import('./waterfall.js?v=6').then(({ mountWaterfall }) => {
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

  const map = new maplibregl.Map({
    container: 'map', style: mapStyle(region), center: bounds.getCenter(), zoom: 10,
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
    placeWaterfall(map, region.falls, focusTrail);
    addLabel(map, 'ლაგოდეხი', region.town);
    document.querySelector('#route-distance').textContent = new Intl.NumberFormat('ka-GE').format(region.trailLengthKm) + ' კმ · ერთი მიმართულებით';
    for (const button of Object.values(controls)) button.disabled = false;
    controls.increase.addEventListener('click', () => map.zoomIn({ duration: duration() }));
    controls.decrease.addEventListener('click', () => map.zoomOut({ duration: duration() }));
    controls.overview.addEventListener('click', () => fit(bounds));
    controls.trail.addEventListener('click', focusTrail);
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

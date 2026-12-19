import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tileHeights,terrainSurface} from './dist/surface.js';
import {foundation} from './dist/foundations.js';
import {visibility} from './dist/visibility.js';
import {inPlot} from './dist/world-data.js';
import {lakeEdge} from './dist/dioramas.js';
const source=name=>readFileSync('dist/'+name,'utf8');
const layer=source('waterfall.js'),models=source('landmarks.js');
assert.match(layer,/renderingMode:'3d'/);
assert.match(layer,/context:gl/);
assert.match(layer,/renderer\.autoClear=false/);
assert.doesNotMatch(layer+models,/renderer\.clear\(|renderer\.clearDepth\(|canvas\.remove\(/);
for(const name of ['forest.js','life.js','dioramas.js'])assert.doesNotMatch(source(name),/depthTest:\s*false/);

// Integer, fractional, overscaled and parent-fallback terrain sampling.
const dem={dim:256,get:(x,y)=>x*2+y*3};
const src={dem,tileID:{canonical:{z:12,x:2412,y:1523}}};
const height=new Float32Array(129*129);
for(const delta of [0,1,2,5,7]){
  const m=2**delta;
  const tile={canonical:{z:12+delta,x:2412*m+m-1,y:1523*m}};
  tileHeights(height,0,tile,src);
  for(const [x,y] of [[0,0],[11,72],[128,128],[57,93]]){
    assert.equal(height[129*y+x],(256*(m-1)/m+x*2/m)*2+y*2/m*3);
  }
}
const ctx={terrain:{tileManager:{getRenderableTiles:()=>[{tileID:{key:1,...src.tileID}}],getSourceTile:()=>src},meshSize:128,exaggeration:1.9},getCenter:()=>({x:2412.5/4096,y:1523.5/4096,meterInMercatorCoordinateUnits:()=>1})};
globalThis.maplibregl={MercatorCoordinate:{fromLngLat:x=>x}};
const surface=terrainSurface(ctx,ctx.getCenter());
surface.update([1]);
const atlas=surface.uniforms.elevationTiles.value,ver=atlas.version;
surface.update([2]);assert.equal(atlas.version,ver);
assert.equal(surface.uniforms.grid.value.w,1.9);
assert.equal(atlas.image.data[128*129+128],1280);
surface.dispose();
assert.ok(inPlot([{x:20,y:0,w:8,d:7}],18,3));
assert.ok(!inPlot([{x:20,y:0,w:8,d:7}],18,10));
for(let id=0;id<5;id++){
  const bytes=new Uint8ClampedArray(256*256*4).fill(177);
  foundation(bytes,{id,u:128,v:128,metres:7.1,level:1200},lakeEdge);
  const offset=4*(128+256*128);
  assert.equal(bytes[offset],132);
  assert.equal(bytes[0],177);assert.equal(bytes[4*256*128],177);
  assert.equal(bytes[4*(196+256*128)],177);
}
let pass=false,ready=false,calls=0,draws=0,deleted=0;
const gl={ANY_SAMPLES_PASSED:1,QUERY_RESULT_AVAILABLE:2,QUERY_RESULT:3,
  createQuery(){return {}},beginQuery(){calls++},endQuery(){},deleteQuery(){deleted++},
  getQueryParameter(q,key){if(key===2)return ready;assert.ok(ready);return pass}};
const control={},v=visibility(gl);
function frame(moved=false,overview=false){
  v.begin(moved,overview);v.draw({render(){draws++}},{},{},control,30);return v.changed();
}
frame(true);assert.equal(frame(),false);assert.equal(calls,1);
ready=true;assert.equal(frame(),true);assert.equal(control.occluded,true);
frame();assert.equal(calls,1);
pass=true;frame(true);frame();assert.equal(control.occluded,false);
pass=false;frame(true);frame();assert.equal(control.occluded,true);
frame(true,true);assert.equal(control.occluded,false);assert.equal(draws,9);
v.dispose();assert.equal(calls,deleted);
console.log('Shared WebGL depth, tile sampling, fixed footprints and asynchronous occlusion passed.');

import {layout,places} from './dist/quests.js';
import {storyAngle,timeText} from './dist/player.js';
import {landscape} from './dist/sound.js';
for(const site of places){
  const marker={...site,visible:true,ax:351,ay:280,el:{style:{setProperty(){}}}};
  for(const span of [12,65,100,180,12]){
    marker.spanPx=span;
    layout([marker],640,560,[]);
    assert.equal(marker.el.hidden,span>=87);
    assert.equal(marker.markerAlpha,span===65?.5:span<43?1:0);
  }
  marker.occluded=true;layout([marker],640,560,[]);
  assert.equal(marker.el.hidden,true);
}
for(const [kind,channel] of [['falls','cascade'],['lake','shore'],['birds','grove']]){
  const locations=[{point:1,kind}];
  const here=(metres,z=17)=>landscape({},locations,{distanceTo:()=>metres},z)[channel];
  assert.equal(here(0),1);assert.equal(here(0,9),0);assert.equal(here(900),0);
  assert.ok(here(60)>here(160)&&here(160)>0);
}
assert.equal(timeText(61.33),'1:01');assert.equal(timeText(NaN),'0:00');
for(const seconds of [12,60,150]){
  assert.equal(storyAngle(-17,0,seconds),-17);
  assert.equal(storyAngle(-17,30,seconds),73);
  assert.equal(storyAngle(-17,60,seconds),163);
  assert.equal(storyAngle(-17,120,seconds),343);
  assert.equal(storyAngle(-17,240,seconds),703);
}
assert.doesNotMatch(source('player.js'),/audio\.currentTime\s*=|type="range"/);
console.log('Close marker fade, audio range and continuous independent orbit passed.');

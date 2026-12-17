import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeCatalog,visitTrees} from './dist/tree-catalog.js';
import {activity} from './dist/life.js';
import {Matrix4} from './dist/vendor/three.module.min.js';
const region=JSON.parse(readFileSync('./dist/region.json'));
const [lng,lat]=region.falls;
const mercY=t=>Math.asinh(Math.tan(t*Math.PI/180));
const radius=6371008.8*Math.cos(lat*Math.PI/180);
const ring=region.boundary.geometry.coordinates[0].map(([x,y])=>[radius*(x-lng)*Math.PI/180,radius*(mercY(lat)-mercY(y))]);
console.time('generate');
const catalog=makeCatalog(ring);
console.timeEnd('generate');
const again=makeCatalog(ring);
assert.deepEqual(catalog.points,again.points);
console.log('region catalog (MiB)',catalog.points.byteLength/1048576);
function sample(c,r,budget=14500){
  const s=new Map();
  visitTrees(c,-r,-r,r,r,budget,(x,y,id)=>s.set(id,[x,y]));
  return s;
}
let checked=0;
for(const r of [15000,8000,4000,2000,1000,500,250,125]){
  const a=sample(catalog,r),b=sample(catalog,r/2),c=sample(catalog,r,7000);
  for(const [id,xy] of c)assert.deepEqual(a.get(id),xy);
  for(const [id,xy] of a){
    if(xy.some(v=>v< -r/2||v>=r/2))continue;
    assert.deepEqual(b.get(id),xy);checked++;
  }
  assert.deepEqual(a,sample(again,r));
}
assert.ok(checked>10000);console.log('Shared anchors verified',checked);
globalThis.maplibregl={MercatorCoordinate:class{
  static fromLngLat([x,y]){return {x,y}}
  toLngLat(){return {lng:0,lat:0}}
}};
const fixtures=[
  {layer:{id:'roads'},properties:{class:'residential'},geometry:{type:'LineString',coordinates:[[0,0],[300,10]]}},
  {layer:{id:'buildings'},properties:{},geometry:{type:'Polygon',coordinates:[[[4,4],[16,4],[16,12],[4,12],[4,4]]]}},
  {layer:{id:'streams'},properties:{},geometry:{type:'LineString',coordinates:[[40,10],[60,20]]}}
];
async function matrices(z){
  const map={on(){},off(){},isMoving:()=>false,getZoom:()=>z,triggerRepaint(){},
    getBounds:()=>({getNorthWest:()=>[-400,-400],getSouthEast:()=>[400,400]}),queryRenderedFeatures:()=>fixtures};
  const life=activity(map,{x:0,y:0,meterInMercatorCoordinateUnits:()=>1},{trail:[],inside:()=>true,elevation:()=>100});
  await new Promise(resolve=>setTimeout(resolve,205));
  let snapshot;
  life.render({render:scene=>{snapshot=scene.children.map(m=>m.instanceMatrix.array.slice(0,16*m.count))}},new Matrix4().elements,10,1);
  life.dispose();
  assert.ok(snapshot.every(a=>a.length>0));return snapshot;
}
const baseline=await matrices(11);
for(const z of [12,13.5,15.95,17,19])assert.deepEqual(await matrices(z),baseline);
console.log('Car, hiker, building, river transforms match at zooms 11 through 19');

import {waterfallTransform} from './dist/waterfall.js';
import {Vector3} from './dist/vendor/three.module.min.js';

// The anchor is the pool, and the curtain spans 68 metres vertically.
// Only the camera projection can change between draws.
const unit=1/(2*Math.PI*radius);
const origin={x:(lng+180)/360,y:(Math.PI-mercY(lat))/(2*Math.PI),z:946.145*1.9*unit,
  meterInMercatorCoordinateUnits:()=>unit};
const model=waterfallTransform(origin);
const initial=model.clone();
const pool=new Vector3(0,.35,.86).applyMatrix4(model);
assert.ok(pool.distanceTo(new Vector3(origin.x,origin.y,origin.z))<1e-12);
const top=new Vector3(0,2.99,-.57),bottom=new Vector3(0,.32,.92);
assert.ok(Math.abs((top.clone().applyMatrix4(model).z-bottom.clone().applyMatrix4(model).z)/unit-68)<1e-6);
for(const z of [7,10,11,13.5,15.95,18,19,10,7]){
  const view=new Matrix4().makeScale(512*2**z,512*2**z,512*2**z).multiply(model);
  const extent=top.clone().applyMatrix4(view).z-bottom.clone().applyMatrix4(view).z;
  assert.ok(Math.abs(extent/(512*2**z*unit)-68)<1e-6);
  assert.ok(model.equals(initial));
}
console.log('Waterfall anchor and physical height unchanged at zooms 7 through 19');

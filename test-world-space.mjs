import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {readWorld,makeStands} from './dist/world-data.js';
import {woodland} from './dist/forest.js';
import {activity} from './dist/life.js';
import {Matrix4} from './dist/vendor/three.module.min.js';
const region=JSON.parse(readFileSync('./dist/region.json'));
const [lng,lat]=region.falls;
const mercY=t=>Math.asinh(Math.tan(t*Math.PI/180));
const radius=6371008.8*Math.cos(lat*Math.PI/180);
function worldData(){
  const b=gunzipSync(readFileSync('./dist/lagodekhi.bin'));
  return makeStands(readWorld(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)),1.9);
}
const catalog=worldData(),again=worldData();
assert.equal(catalog.points.length/3,2551397);
assert.equal(catalog.buildings.length/5,8487);
for(const key of ['points','buildings','heights8','land','ids','heights']){
  assert.ok(Buffer.from(catalog[key].buffer).equals(Buffer.from(again[key].buffer)),key);
}
const localOrigin={x:0,y:0,meterInMercatorCoordinateUnits:()=>1};
const layer=woodland({triggerRepaint(){}},localOrigin,{matches:true},{exaggeration:1.9},catalog);
const p=catalog.points,expected=new Map();
for(let i=0;i<p.length;i+=3){
  if(Math.abs(p[i])<=100 && Math.abs(p[i+1])<=100)
    expected.set(p[i]+','+p[i+1],i/3);
}
assert.ok(expected.size>100);
let houses,initialHouses,details;
function frame(width,cx=0,cy=0,ratio=1){
  const view=new Matrix4().makeScale(2/width,-2/width,1/10000)
    .multiply(new Matrix4().makeTranslation(-cx,-cy,0));
  let objects;
  layer.render({domElement:{width:800*ratio,clientWidth:800},
    render(scene){objects=scene.children.filter(m=>m.visible)}},view.elements);
  const buildings=objects.find(m=>m.isInstancedMesh);
  assert.equal(buildings.count,8487*3);
  houses??=buildings.instanceMatrix;
  initialHouses??=houses.array.slice();
  assert.ok(houses===buildings.instanceMatrix);
  assert.deepEqual(houses.array,initialHouses);
  assert.ok(initialHouses.every(Number.isFinite));
  if(Math.abs(cx)+Math.abs(cy)>100)return;
  // No zoom level or pan may omit any root in this shared 200 m square.
  const batches=objects.filter(m=>m.isPoints);
  for(const i of expected.values()){
    assert.equal(batches.filter(({geometry:g})=>{
      const {start,count}=g.drawRange;
      return g.attributes.position.array===p && g.attributes.crown.array===catalog.heights8 &&
        start<=i && i<start+count;
    }).length,1);
  }
  if(width>1400)return;
  const roots=new Set(),ground=new Map();
  for(const mesh of objects){
    const attr=mesh.geometry.attributes.anchor;
    if(!attr)continue;
    for(let j=0;j<attr.count;j++){
      const x=attr.getX(j),y=attr.getY(j),id=x+','+y;
      if(Math.abs(x)>100 || Math.abs(y)>100)continue;
      const h=attr.getW(j),z=attr.getZ(j);
      if(h>=10){
        const k=expected.get(id);
        assert.equal(z,p[3*k+2]/4);
        assert.ok(Math.abs(h-(10+14*catalog.heights8[k]/255))<.00001);
        assert.ok(!roots.has(id));
        roots.add(id);
      }else{
        ground.set(id+','+mesh.geometry.attributes.position.count,[z,h,attr]);
      }
    }
  }
  assert.equal(roots.size,expected.size);
  assert.ok(ground.size>100);
  if(details){
    assert.equal(ground.size,details.size);
    for(const [key,[z,h,buffer]] of details){
      const sample=ground.get(key);
      assert.equal(sample[0],z);assert.equal(sample[1],h);
      assert.ok(buffer===sample[2],'replaced a visible ground buffer');
    }
  }
  details=ground;
}
for(const width of [300,350,440,800,1400,2050,3000,7000,16000,46000,3500,1400,420,300]){
  frame(width);frame(width,43,-34,1.5);frame(width,-35,40);
}
const before=[...details].map(([k,[z,h]])=>[k,z,h]).sort();
for(let i=0;i<85;i++)frame(1050,1800+145*i,5000);
details=null;frame(300);
assert.deepEqual([...details].map(([k,[z,h]])=>[k,z,h]).sort(),before);
console.log('Verified 8,487 buildings and 2,551,397 seeded roots. Shared square:',expected.size,'trees,',details.size,'ground instances across pan, zoom, DPR changes and return.');
layer.dispose();
globalThis.maplibregl={MercatorCoordinate:class{
  static fromLngLat([x,y]){return {x,y}}
  toLngLat(){return {lng:0,lat:0}}
}};
const fixtures=[
  {layer:{id:'roads'},properties:{class:'residential'},geometry:{type:'LineString',coordinates:[[0,0],[300,10]]}},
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
console.log('Car, hiker, river transforms match at zooms 11 through 19');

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

import {projectCrest} from './dist/waterfall.js';
for(const [w,h] of [[390,805],[1280,720]]){
  for(const rotation of [0,.7,1.8,3.15]){
    let last=1,partial=false;
    for(const zoom of [10,12,13,13.5,14,14.5,15,15.95,17]){
      const factor=512*2**zoom;
      const projection=new Matrix4().makeScale(factor*2/w,-factor*2/h,1)
        .multiply(new Matrix4().makeRotationX(.6))
        .multiply(new Matrix4().makeRotationZ(rotation))
        .multiply(new Matrix4().makeTranslation(-origin.x,-origin.y,-origin.z))
        .multiply(model);
      const mark=projectCrest(projection,w/2,h/2);
      const lip=new Vector3(.03,2.99,-.57).applyMatrix4(projection);
      assert.ok(Math.abs(mark.x-w*(1+lip.x)/2)<1e-7);
      assert.ok(Math.abs(mark.y-h*(1-lip.y)/2)<1e-7);
      if(zoom===10)assert.equal(mark.opacity,1);
      if(zoom>=15.95)assert.equal(mark.opacity,0);
      assert.ok(mark.opacity<=last);
      if(mark.opacity>0&&mark.opacity<1)partial=true;
      last=mark.opacity;
    }
    assert.ok(partial);
  }
}
console.log('Question mark tracks the crest and fades to zero at close range across camera bearings.');

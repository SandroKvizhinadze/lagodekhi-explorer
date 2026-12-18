import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {places,layout} from './dist/quests.js';
import {municipality} from './dist/region.js';
import {transform} from './dist/landmarks.js';
import {build,artMaterials} from './dist/dioramas.js';
import {Vector3} from './dist/vendor/three.module.min.js';
const get=p=>JSON.parse(readFileSync('./dist/'+p+'.json'));
const area=municipality(get('region')),data=get('treks');
assert.deepEqual(data.map(o=>o.ll),[[46.3681,41.9324],[46.3042,41.875],[46.3573,41.8744],[46.3375,41.9225],[46.2903,41.8364]]);
const mat=artMaterials();
for(const [i,q] of data.entries()){
  assert.ok(area.inside(...q.ll));
  assert.ok(q.trail.length>20&&q.trail.every(p=>area.inside(...p)));
  const last=q.trail.at(-1);
  const gap=Math.hypot((last[0]-q.ll[0])*83000,(last[1]-q.ll[1])*111100);
  assert.ok(gap<(i===4?900:125));
  const lat=q.ll[1]*Math.PI/180;
  const unit=1/(2*Math.PI*6371008.8*Math.cos(lat));
  const origin={x:(q.ll[0]+180)/360,y:.5-Math.asinh(Math.tan(lat))/(2*Math.PI),z:q.elevation*unit*1.9,
    meterInMercatorCoordinateUnits:()=>unit};
  const model=transform(origin);
  const root=new Vector3().applyMatrix4(model);
  assert.deepEqual(root.toArray(),[origin.x,origin.y,origin.z]);
  for(const pos of [[1,0,0],[0,1,0],[0,0,1]]){
    assert.ok(Math.abs(new Vector3(...pos).applyMatrix4(model).distanceTo(root)/unit-1)<1e-7);
  }
  const group=build(i,mat);
  for(const mesh of group.children){
    assert.ok(Object.values(mat).includes(mesh.material));
    assert.ok(!mesh.geometry.isBoxGeometry);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  }
  if(i===1){
    const water=group.children.find(m=>m.material===mat.water).geometry.attributes.position;
    assert.ok(Math.abs(water.getY(water.count-91)-water.getY(water.count-1)-6)<1e-6);
  }
  console.log(places[i].name,q.elevation,'m,',q.km,'km, trail ends',Math.round(gap),'m from model');
}
for(const width of [320,390,675,1320]){
  const items=[[31,-28],[-4,8],[34,9],[10,-21],[-20,38]].map(([x,y])=>({
    ax:width*.62+x,ay:326+y,visible:true,spanPx:3,el:{style:{setProperty(){}}}
  }));
  layout(items,width,675,[[width*.62-43,301,23]]);
  const centers=items.map(item=>item.el.style.transform.match(/-?[0-9.]+(?=px)/g).map(Number));
  assert.ok(centers.every(([x,y])=>x>=-2&&y>=-2&&x+44<=width+2));
  for(const [i,[x,y]] of centers.entries())for(const [u,v] of centers.slice(i+1)){
    assert.ok(Math.hypot(x-u,y-v)>23);
  }
}
console.log('Checked route coverage, fixed metric transforms, shared materials and beacon spacing.');

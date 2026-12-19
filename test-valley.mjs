import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {readWorld,readValley,makeStands,habitatAt} from './dist/world-data.js';
import {festivalSite} from './dist/festival.js';
import {surroundings} from './dist/sound.js';
import {countryside} from './dist/countryside.js';
import {Camera} from './dist/vendor/three.module.min.js';

function unpack(name){
  const b=gunzipSync(readFileSync('./dist/'+name+'.bin'));
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
const data=readWorld(unpack('lagodekhi'));
const v=data.valley=readValley(unpack('valley'));
assert.equal(v.grid.length,data.cols*data.rows*576);
assert.ok(v.rivers.length>1000&&v.streams.length>10000&&v.houses.length>6000);
assert.ok(v.fields.filter(row=>row[5]).length>2000);
for(const [x,y] of v.houses)assert.equal(habitatAt(data,x,y),8);
for(const [x,y,w,h,r,vine] of v.fields){
  for(const i of [-w,0,w])for(const j of [-h,0,h]){
    const k=habitatAt(data,x+i*Math.cos(r)-j*Math.sin(r),y+i*Math.sin(r)+j*Math.cos(r));
    assert.ok([1,3,6].includes(k),[x,y,k,vine].join(','));
  }
}
const area={exaggeration:1.9,local:p=>p[0]===46.275?[595,8074]:p[0]===festivalSite[0]&&p[1]===festivalSite[1]?[411,7972]:p,elevation:()=>810,world:makeStands(data,1.9)};
assert.ok(area.world.points.length/3>2590000);
for(const [point,key] of [[[1320,8792],'tractor'],[[1351,9118],'brook'],[[1400,2300],'wild']]){
  assert.ok(surroundings(area,point,17)[key]>.01,key);
  assert.equal(surroundings(area,point,9)[key],0);
}
assert.equal(surroundings(area,[411,7972],17).rural,0);
for(const point of [[5766,-2764],[0,0],[3010,2518],[7405,2584]])assert.equal(surroundings(area,point,18).rural,0);
let last;
for(let x=1200;x<=1460;x+=.5){
  const blend=surroundings(area,[x,9118],17);
  if(last)for(const key in blend)assert.ok(Math.abs(last[key]-blend[key])<.045,key);
  last=blend;
}
let center=[1320,8792],zoom=18;
const land=countryside({getZoom:()=>zoom,getCenter:()=>center},area,{uniforms:{}});
const seen=[];
const renderer={render(scene){
  const frame=scene.children.map(m=>{
    if(!m.visible)return null;
    const count=m.isInstancedMesh?m.count:m.geometry.instanceCount;
    const attr=m.isInstancedMesh?m.instanceMatrix:m.geometry.attributes.a;
    const data=attr.array.slice(0,attr.itemSize*count);
    assert.ok(data.every(Number.isFinite));
    return data;
  });
  seen.push(frame);
}};
const camera=new Camera();
const draw=t=>land.render(renderer,camera,t);
draw(0);draw(2);zoom=12;center=[0,0];draw(5);zoom=18;center=[1320,8792];draw(0);
assert.deepEqual(seen[0],seen[3]);
assert.notDeepEqual(seen[0][0],seen[1][0]);
assert.deepEqual(seen[0].slice(2),seen[1].slice(2));
assert.deepEqual(seen[0][2],seen[2][2]);
land.dispose();
console.log('Valley passed:',v.houses.length,'houses,',v.fields.length,'fields,',v.rivers.length,'river patches. Stable return, tractor travel and habitat sound selection verified.');

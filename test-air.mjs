import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {readWorld,heightAt} from './dist/world-data.js';
import {municipality} from './dist/region.js';
import {population,poseAt} from './dist/flights.js';
import {sky} from './dist/sky.js';
import {seam} from './dist/wildsounds.js';
import {Matrix4} from './dist/vendor/three.module.min.js';

const region=JSON.parse(readFileSync('./dist/region.json')),area=municipality(region);
const data=gunzipSync(readFileSync('./dist/lagodekhi.bin'));
area.world=readWorld(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
area.exaggeration=1.9;
const [lng,lat]=region.falls,rad=Math.PI/180,r=6371008.8*Math.cos(lat*rad),y0=Math.asinh(Math.tan(lat*rad));
area.coords=(x,y)=>({lng:lng+x/r/rad,lat:Math.atan(Math.sinh(y0-y/r))/rad});
area.local=([a,b])=>[(a-lng)*rad*r,(y0-Math.asinh(Math.tan(b*rad)))*r];
const all=population(area);
assert.ok(all.flocks.length>5000);
const ids=new Set();
for(const f of all.flocks){
  for(const b of f.members){
    ids.add(b.id);
    const a=poseAt(area,f,b,55,{}),c=poseAt(area,f,b,55.01,{});
    assert.ok(a.z>heightAt(area.world,a.x,a.y)*1.9+25);
    assert.ok(Math.hypot(a.x-c.x,a.y-c.y)<.34);
  }
}
assert.equal(ids.size,all.count);
const audio=[];
area.rotors=(...x)=>audio.push(x);
let moving=true;
const layer=sky({getCanvas:()=>({clientWidth:1280,clientHeight:720}),isMoving:()=>moving},area,{matches:false});
let screen;
const renderer={render(scene){
  screen=scene.children[0].count;
}};
function frame(x,y,h,t){
  area.altitude=h;
  const z=heightAt(area.world,x,y)*1.9+h;
  const projectionMatrix=new Matrix4().makePerspective(-.6,.6,.34,-.34,1,80000)
    .multiply(new Matrix4().makeTranslation(-x,-y,-z));
  screen=0;
  layer.render(renderer,{projectionMatrix},t);
  return screen;
}
assert.equal(frame(411,7972,2000,18),0);
assert.equal(frame(-5100,7000,2750,18),0);
const near=all.flocks.find(f=>Math.abs(f.x)<3000&&Math.abs(f.y-8000)<2200);
const b=near.members[0];
const p=poseAt(area,near,b,18,{});
const visible=frame(p.x,p.y,225,18);
assert.ok(visible>0);
frame(710,8210,2750,18);
assert.equal(frame(p.x,p.y,225,18),visible);
assert.deepEqual(poseAt(area,near,b,18,{}),p);
frame(411,7972,2200,25);
moving=false;
frame(411,7972,2200,42);
for(const age of [1.8,2.9,4,6])frame(411,7972,2200,42+age);
const [approach,passing,leaving,gone]=audio.slice(-4);
assert.ok(passing[0]>.98&&approach[0]<passing[0]&&leaving[0]<passing[0]);
assert.ok(approach[1]*leaving[1]<0&&Math.abs(passing[1])<.01);
assert.ok(approach[2]>leaving[2]&&gone[0]===0);
layer.dispose();

const samples=new Float32Array(48000*6).map((_,i)=>Math.sin(.035*i));
const loop=seam({getChannelData:()=>samples,length:samples.length,numberOfChannels:1,sampleRate:48000});
assert.ok(Math.abs(samples[Math.round(loop.end*48000)-1]-samples[Math.round(loop.start*48000)])<.04);
const files=readdirSync('dist/audio'),credits=readFileSync('dist/audio-credits.txt','utf8');
assert.equal(files.length,9);assert.ok(!files.some(f=>/children|cheer|gathering/.test(f)));
for(const path of files){
  assert.ok(credits.includes(path)&&readFileSync('dist/audio/'+path).length>20000);
}
console.log('Air passed:',all.count,'distinct NPCs in',all.flocks.length,'flocks,','nearby birds only. Flyby pan, gain, rate and 9 quiet ambient recordings checked.');

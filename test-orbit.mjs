import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {readWorld,heightAt} from './dist/world-data.js';
import {orbitView,storyAngle} from './dist/orbit.js';
import {places} from './dist/quests.js';

const g=gunzipSync(readFileSync('dist/lagodekhi.bin'));
const world=readWorld(g.buffer.slice(g.byteOffset,g.byteOffset+g.byteLength));
const region=JSON.parse(readFileSync('dist/region.json'));
const sites=JSON.parse(readFileSync('dist/treks.json')).map((s,i)=>({...s,...places[i]}));
sites.push({ll:region.falls,id:'ninoskhevi',span:150,elevation:946.145});
const rad=Math.PI/180,radius=6371008.8*Math.cos(region.falls[1]*rad);
globalThis.maplibregl={MercatorCoordinate:{fromLngLat:ll=>({meterInMercatorCoordinateUnits:()=>1/(40030228*Math.cos(ll[1]*rad))})}};
const area={world,exaggeration:1.9,coords:(x,y)=>[x,y],local:([x,y])=>[
 (x-region.falls[0])*rad*radius,
 (Math.asinh(Math.tan(region.falls[1]*rad))-Math.asinh(Math.tan(y*rad)))*radius
]};
for(const [w,h] of [[300,649],[390,844],[844,390],[1440,900]]){
  const lens=h*1.5;
  let minimum=Infinity;
  for(const site of sites){
    const [x,y]=area.local(site.ll);
    const unit=maplibregl.MercatorCoordinate.fromLngLat(site.ll).meterInMercatorCoordinateUnits();
    const map={transform:{cameraToCenterDistance:lens},queryTerrainElevation:([u,v])=>heightAt(world,u,v)*1.9};
    const zoom=Math.min(19,Math.log2(Math.min(w*.68,h*.45,490)/(512*unit*site.span)));
    const base=site.elevation*1.9;
    const frame=orbitView(map,area,site,{elevation:base,zoom,pitch:45});
    for(let i=0;i<=2*120*20;i++){
      const {pitch,zoom:z,bearing}=frame(storyAngle(17,i/20),.05);
      const d=lens/(512*unit*2**z),horizontal=d*Math.sin(pitch*rad);
      const clearance=base+d*Math.cos(pitch*rad)-map.queryTerrainElevation([x-horizontal*Math.sin(bearing*rad),y+horizontal*Math.cos(bearing*rad)]);
      minimum=Math.min(minimum,clearance);
      assert.ok(clearance>=36,site.id+' '+clearance);
    }
  }
  console.log(w,h,'six sites, two full circuits, min terrain clearance on cached DEM',minimum.toFixed(1));
}

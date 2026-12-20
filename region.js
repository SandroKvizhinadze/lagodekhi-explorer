import {heightAt} from './world-data.js?v=41';

// Latitude buckets keep membership tests local even for long OSM boundary rings.
export function municipality(region){
  const ring=region.boundary.geometry.coordinates[0],bins=new Map(),edges=[];
  for(let i=1;i<ring.length;i++){
    const [x,y]=ring[i-1],[a,b]=ring[i],edge={x,y,a,b};
    edges.push(edge);
    for(let k=Math.floor(Math.min(y,b)*500);k<=Math.floor(Math.max(y,b)*500);k++){
      if(!bins.has(k))bins.set(k,[]);
      bins.get(k).push(edge);
    }
  }
  function inside(lng,lat){
    let parity=false;
    for(const {x,y,a,b} of bins.get(Math.floor(lat*500))||[]){
      if((y>lat)!==(b>lat)&&lng<x+(a-x)*(lat-y)/(b-y))parity=!parity;
    }
    return parity;
  }
  function constrain(center){
    if(!center||inside(center.lng,center.lat))return center;
    let best=Infinity,point=center;
    for(const {x,y,a,b} of edges){
      const dx=(a-x)*.745,dy=b-y,s=dx*dx+dy*dy;
      if(!s)continue;
      const t=Math.max(0,Math.min(1,((center.lng-x)*.745*dx+(center.lat-y)*dy)/s));
      const lng=x+t*(a-x),lat=y+t*dy;
      const d=((center.lng-lng)*.745)**2+(center.lat-lat)**2;
      if(d<best){best=d;point={lng,lat}}
    }
    return point;
  }
  return {ring,inside,constrain,trail:region.trail.geometry.coordinates};
}

export function terrainCache(map,origin,area){
  const unit=origin.meterInMercatorCoordinateUnits();
  const local=ll=>{
    const p=maplibregl.MercatorCoordinate.fromLngLat(ll);
    return [(p.x-origin.x)/unit,(p.y-origin.y)/unit];
  };
  const coords=(x,y)=>new maplibregl.MercatorCoordinate(origin.x+x*unit,origin.y+y*unit).toLngLat();
  const cache=new Map();
  // MapLibre already includes terrain exaggeration in its elevation queries.
  // Use bilinear interpolation on a 4 m grid and fall back to cached world DEM
  // while tiles load so moving objects never stair-step or drop to z=0.
  function sampleNode(ix,iy){
    const key=ix*65536+iy;
    if(cache.has(key))return cache.get(key);
    const p=coords(4*ix,4*iy);
    const raw=map.queryTerrainElevation(p);
    if(raw!=null&&Number.isFinite(raw)){
      const h=raw*maplibregl.MercatorCoordinate.fromLngLat(p).meterInMercatorCoordinateUnits()/unit;
      if(cache.size>48000)cache.clear();
      cache.set(key,h);return h;
    }
    if(area.world){
      const w=heightAt(area.world,4*ix,4*iy);
      if(Number.isFinite(w))return w*(area.exaggeration||1.9);
    }
    return 0;
  }
  function elevation(x,y){
    const gx=x*.25,gy=y*.25;
    const ix=Math.floor(gx),iy=Math.floor(gy);
    const fx=gx-ix,fy=gy-iy;
    const h00=sampleNode(ix,iy),h10=sampleNode(ix+1,iy);
    const h01=sampleNode(ix,iy+1),h11=sampleNode(ix+1,iy+1);
    return (h00*(1-fx)+h10*fx)*(1-fy)+(h01*(1-fx)+h11*fx)*fy;
  }
  let timeout;
  function refresh(e){
    if(e.sourceId!=='relief'||!e.tile)return;
    clearTimeout(timeout);
    timeout=setTimeout(()=>{cache.clear();map.fire('groundready')},160);
  }
  map.on('sourcedata',refresh);
  map.on('zoomend',()=>cache.clear());
  Object.assign(area,{local,coords,elevation});
}

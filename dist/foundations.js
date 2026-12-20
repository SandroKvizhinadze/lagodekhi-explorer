// Locally grade the DEM under buildings, falls and shore. Blend out to the natural slope across adjoining tiles.
const ROOT='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
const sites=[[0,0,53],[8,6,18],[10,9,27],[16,11,34],[39,32,51],[12,12,23]];
function shoreline(points,x,y){
  let inside=false,best=Infinity;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[j],[c,d]=points[i],dx=c-a,dy=d-b;
    if((y>b)!==(y>d)&&x<a+dx*(y-b)/dy)inside=!inside;
    const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
    best=Math.min(best,(x-a-dx*t)**2+(y-b-dy*t)**2);
  }
  return (inside?-1:1)*Math.sqrt(best);
}
export function foundation(data,site,lake){
  const {id,u,v,metres,level}=site,[w,d,blend]=sites[id];
  const radius=Math.ceil(((id?Math.max(w,d):640)+blend+18)/metres)+2;
  for(let j=Math.max(0,Math.floor(v)-radius);j<=Math.min(255,Math.ceil(v)+radius);j++){
    for(let i=Math.max(0,Math.floor(u)-radius);i<=Math.min(255,Math.ceil(u)+radius);i++){
      const x=(i-u)*metres,y=(j-v)*metres;
      // Rotate into Ninoskhevi's local catchment. The pool is offset
      // upstream and its channel runs southwest with the mapped stream.
      const u0=id===4?x*.831+y*.556-3:x,v0=id===4?-x*.556+y*.831+6:y;
      let delta=id?(Math.hypot(u0/w,v0/d)-1)*Math.min(w,d):shoreline(lake,x,y);
      if(id===2)delta=Math.min(delta,Math.hypot(x-9,y-16)-5.8);
      if(id===3)delta=Math.min(delta,Math.hypot(x-12,y+16)-6.4);
      const skirt=Math.min(8.6,metres*.98);
      if(delta>=skirt+blend)continue;
      const t=Math.min(1,Math.max(0,(delta-skirt)/blend));
      const k=(j*256+i)*4;
      const raw=data[k]*65536+data[k+1]*256+data[k+2];
      const shelf=id===4?Math.min(35.3,Math.max(0,(-v0-22)*1.65))*Math.max(0,1-Math.abs(u0)/48):0;
      const flat=(level+32768+shelf-(id===0?.52:id===4?.23:.015))*256;
      const elevation=Math.round(flat+(raw-flat)*t*t*(3-2*t));
      data[k]=elevation>>16;data[k+1]=(elevation>>8)&255;data[k+2]=elevation&255;
    }
  }
}
export function prepareFoundations(tiers){
  const tiles=new Map();
  tiers.forEach(({ll,elevation},id)=>{
    const p=maplibregl.MercatorCoordinate.fromLngLat(ll);
    const zooms=id===0?[10,11,12,13,14]:[13,14];
    for(const z of zooms){
      const n=2**z,x=p.x*n,y=p.y*n;
      const metres=1/(256*n*p.meterInMercatorCoordinateUnits());
      const reach=(id===0?740:id===4?152:94)/(256*metres);
      for(let a=Math.floor(x-reach);a<=Math.floor(x+reach);a++)for(let b=Math.floor(y-reach);b<=Math.floor(y+reach);b++){
        const key=z+'/'+a+'/'+b+'.png';
        if(!tiles.has(key))tiles.set(key,[]);
        tiles.get(key).push({id,level:elevation,u:(x-a)*256,v:(y-b)*256,metres});
      }
    }
  });
  const cache=new Map();
  let workCanvas,workCtx,lakePromise;
  function getCanvas(){
    if(!workCanvas){
      workCanvas=document.createElement('canvas');
      workCanvas.width=workCanvas.height=256;
      workCtx=workCanvas.getContext('2d',{willReadFrequently:true});
    }
    return [workCanvas,workCtx];
  }
  async function buildTile(key,site,signal){
    const res=await fetch(ROOT+key,{signal});
    if(!res.ok)throw Error('DEM unavailable');
    const raw=await res.arrayBuffer();
    try{
      const bitmap=await createImageBitmap(new Blob([raw],{type:'image/png'}),{colorSpaceConversion:'none'});
      const needsLake=site.some(patch=>!patch.id);
      const lake=needsLake?(await (lakePromise??=import('./dioramas.js?v=74').then(m=>m.lakeEdge))):null;
      const [canvas,ctx]=getCanvas();
      ctx.clearRect(0,0,256,256);
      ctx.drawImage(bitmap,0,0);bitmap.close();
      const image=ctx.getImageData(0,0,256,256);
      for(const patch of site)foundation(image.data,patch,patch.id?null:lake);
      ctx.putImageData(image,0,0);
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      return await png.arrayBuffer();
    }catch{return raw}
  }
  maplibregl.addProtocol('lagodekhi-ground',async({url},controller)=>{
    const key=url.split('://')[1],site=tiles.get(key);
    if(!site)throw Error('Unknown terrain tile');
    let pending=cache.get(key);
    if(!pending){
      pending=buildTile(key,site,controller.signal).catch(err=>{cache.delete(key);throw err});
      cache.set(key,pending);
    }
    const buf=await pending;
    return {data:buf.slice(0)};
  });
  // Warm all landmark z13/z14 foundation tiles quickly after startup in parallel batches
  // so clicking any '?' marker finds terrain & ground textures already cached.
  const prefetched=new Set();
  function prefetchTile(url){
    if(prefetched.has(url))return;
    prefetched.add(url);
    fetch(url,{mode:'cors'}).catch(()=>{prefetched.delete(url)});
  }
  function warmSite(ll,vectorTemplate){
    const p=maplibregl.MercatorCoordinate.fromLngLat(ll);
    for(const z of [13,14]){
      const n=2**z,cx=Math.floor(p.x*n),cy=Math.floor(p.y*n);
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
        const a=cx+dx,b=cy+dy;
        if(a<0||b<0||a>=n||b>=n)continue;
        const key=z+'/'+a+'/'+b+'.png';
        if(tiles.has(key)){
          if(!cache.has(key)){
            const pending=buildTile(key,tiles.get(key)).catch(()=>{cache.delete(key)});
            cache.set(key,pending);
          }
        }else{
          prefetchTile(ROOT+key);
        }
      }
    }
    if(vectorTemplate){
      const z=14,n=1<<z,cx=Math.floor(p.x*n),cy=Math.floor(p.y*n);
      prefetchTile(vectorTemplate.replace('{z}',z).replace('{x}',cx).replace('{y}',cy));
    }
  }
  setTimeout(()=>{
    const keys=[...tiles.keys()];
    let idx=0;
    function nextBatch(){
      const batch=[];
      while(idx<keys.length&&batch.length<3){
        const key=keys[idx++];
        if(!cache.has(key)){
          const p=buildTile(key,tiles.get(key)).catch(()=>{cache.delete(key)});
          cache.set(key,p);
          batch.push(p);
        }
      }
      if(idx<keys.length)Promise.allSettled(batch).then(()=>setTimeout(nextBatch,50));
    }
    nextBatch();
  },450);
  const transform=url=>{
    const key=url.startsWith(ROOT)?url.slice(ROOT.length):'';
    return {url:tiles.has(key)?'lagodekhi-ground://'+key:url};
  };
  transform.warmSite=warmSite;
  return transform;
}

// Locally grade the DEM under buildings, falls and shore. Blend out to the natural slope across adjoining tiles.
const ROOT='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
const sites=[[0,0,53],[8,6,18],[10,9,27],[16,11,34],[18,15,26],[39,32,51],[12,12,23]];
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
  const radius=Math.ceil(((id?Math.max(w,d):310)+blend+18)/metres)+2;
  for(let j=Math.max(0,Math.floor(v)-radius);j<=Math.min(255,Math.ceil(v)+radius);j++){
    for(let i=Math.max(0,Math.floor(u)-radius);i<=Math.min(255,Math.ceil(u)+radius);i++){
      const x=(i-u)*metres,y=(j-v)*metres;
      // Rotate into Ninoskhevi's local catchment. The pool is offset
      // upstream and its channel runs southwest with the mapped stream.
      const u0=id===5?x*.831+y*.556-3:x,v0=id===5?-x*.556+y*.831+6:y;
      let delta=id?(Math.hypot(u0/w,v0/d)-1)*Math.min(w,d):shoreline(lake,x,y);
      if(id===2)delta=Math.min(delta,Math.hypot(x-9,y-16)-5.8);
      if(id===3)delta=Math.min(delta,Math.hypot(x-12,y+16)-6.4);
      const skirt=Math.min(8.6,metres*.98);
      if(delta>=skirt+blend)continue;
      const t=Math.min(1,Math.max(0,(delta-skirt)/blend));
      const k=(j*256+i)*4;
      const raw=data[k]*65536+data[k+1]*256+data[k+2];
      const shelf=id===5?Math.min(12,Math.max(0,(-v0-27)*.49))*Math.max(0,1-Math.abs(u0)/41):0;
      const flat=(level+32768+shelf-(id===0?.52:id===5?.23:.015))*256;
      const elevation=Math.round(flat+(raw-flat)*t*t*(3-2*t));
      data[k]=elevation>>16;data[k+1]=(elevation>>8)&255;data[k+2]=elevation&255;
    }
  }
}
export function prepareFoundations(tiers){
  const tiles=new Map();
  tiers.forEach(({ll,elevation},id)=>{
    const p=maplibregl.MercatorCoordinate.fromLngLat(ll);
    for(const z of [13,14]){
      const n=2**z,x=p.x*n,y=p.y*n;
      const metres=1/(256*n*p.meterInMercatorCoordinateUnits());
      const reach=(id===0?427:id===5?152:94)/(256*metres);
      for(let a=Math.floor(x-reach);a<=Math.floor(x+reach);a++)for(let b=Math.floor(y-reach);b<=Math.floor(y+reach);b++){
        const key=z+'/'+a+'/'+b+'.png';
        if(!tiles.has(key))tiles.set(key,[]);
        tiles.get(key).push({id,level:elevation,u:(x-a)*256,v:(y-b)*256,metres});
      }
    }
  });
  maplibregl.addProtocol('lagodekhi-ground',async({url},controller)=>{
    const key=url.split('://')[1],site=tiles.get(key);
    if(!site)throw Error('Unknown terrain tile');
    const res=await fetch(ROOT+key,{signal:controller.signal});
    if(!res.ok)throw Error('DEM unavailable');
    const raw=await res.arrayBuffer();
    try{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=256;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const bitmap=await createImageBitmap(new Blob([raw],{type:'image/png'}),{colorSpaceConversion:'none'});
      ctx.drawImage(bitmap,0,0);bitmap.close();
      const image=ctx.getImageData(0,0,256,256);
      for(const patch of site)foundation(image.data,patch,patch.id?null:(await import('./dioramas.js?v=41')).lakeEdge);
      ctx.putImageData(image,0,0);
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      return {data:await png.arrayBuffer()};
    }catch{return {data:raw}}
  });
  return url=>{
    const key=url.startsWith(ROOT)?url.slice(ROOT.length):'';
    return {url:tiles.has(key)?'lagodekhi-ground://'+key:url};
  };
}

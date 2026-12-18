// Raster DEM pixels are seven metres apart here. A single sample can carry
// an adjacent cliff across a hut or part of the lake. Level the footprint
// underneath each model only, then join the surrounding slope over one cell.
const ROOT='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/';
const sites=[[0,0],[8,6],[10,9],[15,10],[18,15]];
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
  const {id,u,v,metres,level}=site,[w,d]=sites[id];
  const radius=Math.ceil((id?Math.max(w,d):250)/metres)+3;
  for(let j=Math.max(1,Math.floor(v)-radius);j<=Math.min(254,Math.ceil(v)+radius);j++){
    for(let i=Math.max(1,Math.floor(u)-radius);i<=Math.min(254,Math.ceil(u)+radius);i++){
      const x=(i-u)*metres,y=(j-v)*metres;
      const delta=id?(Math.hypot(x/w,y/d)-1)*Math.min(w,d):shoreline(lake,x,y);
      if(delta>=metres*1.65)continue;
      const t=Math.min(1,Math.max(0,(delta/metres-.67)/.98));
      const k=(j*256+i)*4;
      const raw=data[k]*65536+data[k+1]*256+data[k+2];
      const flat=(level+32768-(id?.18:.65))*256;
      const elevation=Math.round(flat+(raw-flat)*t*t*(3-2*t));
      data[k]=elevation>>16;data[k+1]=(elevation>>8)&255;data[k+2]=elevation&255;
    }
  }
}
export function prepareFoundations(tiers){
  const tiles=new Map();
  tiers.forEach(({ll,elevation},id)=>{
    const p=maplibregl.MercatorCoordinate.fromLngLat(ll),x=p.x*16384,y=p.y*16384;
    const key='14/'+Math.floor(x)+'/'+Math.floor(y)+'.png';
    tiles.set(key,{id,level:elevation,u:x%1*256,v:y%1*256,metres:1/(4194304*p.meterInMercatorCoordinateUnits())});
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
      foundation(image.data,site,site.id?null:(await import('./dioramas.js?v=40')).lakeEdge);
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

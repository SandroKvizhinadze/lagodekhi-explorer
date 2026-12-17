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
  return {inside,constrain,trail:region.trail.geometry.coordinates};
}

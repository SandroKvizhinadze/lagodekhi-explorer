// Immutable Mercator-metre coordinates measured from Ninoskhevi. The projection
// is one-to-one with [lng,lat]. Neither this generator nor its seed sees a camera.
const CELL=12;
export const BLOCK=CELL*16;
export function seed(x,y){
  let h=Math.imul(x,374761393)^Math.imul(y,668265263)^0x6c61676f;
  h=Math.imul(h^(h>>>13),1274126177);
  return (h^(h>>>16))>>>0;
}

export function makeCatalog(ring){
  // Index horizontal strips intersecting the municipal outline, including edge blocks.
  const strips=new Map();
  for(let k=1;k<ring.length;k++){
    const [x,y]=ring[k-1],[u,v]=ring[k];
    for(let j=Math.floor(Math.min(y,v)/BLOCK);j<=Math.floor(Math.max(y,v)/BLOCK);j++){
      const edge=t=>x+(u-x)*Math.max(0,Math.min(1,(t-y)/(v-y)));
      const a=y===v?x:edge(j*BLOCK),b=y===v?u:edge((j+1)*BLOCK);
      const s=strips.get(j)||{j,lo:Infinity,hi:-Infinity};
      s.lo=Math.min(s.lo,Math.floor(Math.min(a,b)/BLOCK));
      s.hi=Math.max(s.hi,Math.floor(Math.max(a,b)/BLOCK));
      strips.set(j,s);
    }
  }
  const rows=[...strips.values()].sort((a,b)=>a.j-b.j);
  let length=0;
  for(const row of rows){
    row.start=length;
    length+=(row.hi-row.lo+1)*512;
  }
  // Two signed 16-bit metre values per candidate cover all of Lagodekhi.
  const points=new Int16Array(length),order=new Uint8Array(256);
  for(let i=0;i<256;i++){
    // Scrambled reversed Morton order. Any shorter prefix is a spatially
    // distributed subset of the longer prefix, never replacement positions.
    let x=0,y=0;
    for(let bit=0;bit<8;bit+=2){
      x=x*2+((i>>bit)&1);y=y*2+((i>>(bit+1))&1);
    }
    order[i]=x+16*y;
  }
  let n=0;
  for(const {j,lo,hi} of rows)for(let i=lo;i<=hi;i++){
    const scramble=seed(i,j)&255;
    for(let k=0;k<256;k++){
      const cell=order[k]^scramble;
      const u=i*16+(cell&15),v=j*16+(cell>>4),r=seed(u,v);
      points[n++]=u*CELL+2+(r&7);
      points[n++]=v*CELL+2+((r>>>8)&7);
    }
  }
  return {points,rows};
}

export function visitTrees(catalog,x0,y0,x1,y1,limit,visit){
  const quota=Math.min(256,limit*BLOCK*BLOCK/Math.max(1,(x1-x0)*(y1-y0)));
  const first=Math.floor(x0/BLOCK),last=Math.floor(x1/BLOCK);
  const {points,rows}=catalog;
  for(const {j,lo,hi,start} of rows){
    if(j*BLOCK>y1)break;
    if((j+1)*BLOCK<y0)continue;
    for(let i=Math.max(lo,first);i<=Math.min(hi,last);i++){
      const count=Math.floor(quota+seed(i+735,j-83)/4294967296);
      const offset=start+(i-lo)*512;
      for(let n=offset;n<offset+count*2;n+=2){
        const x=points[n],y=points[n+1];
        if(x>=x0&&x<x1&&y>=y0&&y<y1)visit(x,y,n);
      }
    }
  }
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=({data})=>{
    const catalog=makeCatalog(data);
    self.postMessage(catalog,[catalog.points.buffer]);
  };
}

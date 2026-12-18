// Lagodekhi world data. All coordinates are metres from the Ninoskhevi anchor.
// OpenFreeMap / OpenStreetMap 20261214, z14. Heights: Mapzen Terrarium z12.
export const BLOCK=192, GROUP=4;
export function seed(x,y){
  let h=Math.imul(x,374761393)^Math.imul(y,668265263)^0x6c61676f;
  h=Math.imul(h^(h>>>13),1274126177);
  return (h^(h>>>16))>>>0;
}

export function readWorld(buffer){
  const v=new DataView(buffer);
  if(v.getUint32(0)!==0x4c414731)throw Error('Unexpected Lagodekhi data');
  const left=v.getInt32(4,true),top=v.getInt32(8,true),cols=v.getUint32(12,true),rows=v.getUint32(16,true);
  const n=v.getUint32(20,true),count=v.getUint32(24,true);
  const stride=cols*8+1,heights=new Int16Array(buffer,28,stride*(rows*8+1));
  for(let i=0;i<heights.length;i+=stride){
    for(let j=i+1;j<i+stride;j++)heights[j]+=heights[j-1];
  }
  const ids=new Uint16Array(buffer,28+heights.byteLength,n);
  const land=new Uint8Array(buffer,ids.byteOffset+ids.byteLength,n*576);
  const buildings=new Float32Array(count*5);
  let k=land.byteOffset+land.byteLength;
  for(let i=0;i<buildings.length;i+=5,k+=14){
    buildings[i]=v.getInt32(k,true)/10;
    buildings[i+1]=v.getInt32(k+4,true)/10;
    buildings[i+2]=v.getInt16(k+8,true)/20;
    buildings[i+3]=v.getInt16(k+10,true)/20;
    buildings[i+4]=v.getInt16(k+12,true)/10000;
  }
  if(k!==buffer.byteLength)throw Error('Incomplete world data');
  return {left,top,cols,rows,stride,heights,ids,land,buildings};
}

export function heightAt(data,x,y){
  const {left,top,stride,heights}=data;
  const a=(x-left)/24,b=(y-top)/24,i=Math.floor(a),j=Math.floor(b);
  const dx=a-i,dy=b-j,k=i+j*stride;
  return ((heights[k]*(1-dx)+heights[k+1]*dx)*(1-dy)+
    (heights[k+stride]*(1-dx)+heights[k+stride+1]*dx)*dy)/4;
}
export function cover(data,index,x,y){
  return (data.land[index*576+12*y+(x>>2)]>>((x&3)*2))&3;
}

// No camera, feature queries or density budget. Each stand has one permanent
// array shared by its near meshes and distant representation.
// The handcrafted groves already occupy these plots. Keep all unrelated
// roots fixed, including those standing in front of the landmark.
export function inPlot(plots,x,y){
  return plots?.some(p=>((x-p.x)/p.w)**2+((y-p.y)/p.d)**2<1);
}
export function makeStands(data,exaggeration,plots=[]){
  const groups=new Map();
  for(let i=0;i<data.ids.length;i++){
    const id=data.ids[i],col=id%data.cols,row=Math.floor(id/data.cols);
    const key=Math.floor(col/GROUP)+Math.floor(row/GROUP)*1024;
    let group=groups.get(key);
    if(!group){group={cells:[],points:null};groups.set(key,group)}
    group.cells.push({index:i,x:data.left+col*BLOCK,y:data.top+row*BLOCK});
  }
  const scratch=new Int16Array(GROUP*GROUP*256*3);
  let count=0;
  for(const group of groups.values()){
    let n=0;
    for(const {index,x,y} of group.cells){
      const near=plots.filter(p=>x<p.x+p.w&&x+BLOCK>p.x-p.w&&y<p.y+p.d&&y+BLOCK>p.y-p.d);
      for(let v=0;v<16;v++)for(let u=0;u<16;u++){
        const code=seed(x/12+u,y/12+v);
        const a=12*u+2+(code&7),b=12*v+2+((code>>>8)&7);
        if(cover(data,index,a>>2,b>>2)!==2||(near.length&&inPlot(near,x+a,y+b)))continue;
        scratch[n++]=x+a;scratch[n++]=y+b;
        scratch[n++]=Math.round(heightAt(data,x+a,y+b)*exaggeration*4);
      }
    }
    group.points=scratch.slice(0,n);
    count+=n/3;
  }
  const stands=[...groups.values()];
  const points=new Int16Array(count*3);
  let start=0;
  for(const stand of stands){
    const length=stand.points.length;
    points.set(stand.points,start);delete stand.points;
    stand.start=start;stand.end=start+length;start+=length;
  }
  const heights8=new Uint8Array(count);
  for(let i=0;i<count;i++)heights8[i]=seed(points[i*3],points[i*3+1])&255;
  return {...data,stands,points,heights8,plots};
}

// Sub-metre offsets are keyed by the fixed 4 m ground cell. Movement never
// changes a cell's membership, species, size, orientation or height.
export function groundSamples(data,cell,visit){
  for(let j=0;j<48;j++)for(let i=0;i<48;i++){
    if(!cover(data,cell.index,i,j))continue;
    const x=cell.x+i*4,y=cell.y+j*4,r=seed(x+159,y-231);
    visit(x+.3+(r&255)/75,y+.3+((r>>>8)&255)/75,r>>>16);
  }
}

export async function loadWorld(exaggeration,plots){
  const response=await fetch(new URL('./lagodekhi.bin',import.meta.url));
  if(!response.ok)throw Error('Could not load landscape');
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  return makeStands(readWorld(await new Response(stream).arrayBuffer()),exaggeration,plots);
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
  self.onmessage=async({data})=>{
    try{
      const d=await loadWorld(data.exaggeration,data.plots);
      self.postMessage(d,[d.land.buffer,d.points.buffer,d.heights8.buffer,d.buildings.buffer]);
    }catch(error){self.postMessage({error:String(error)})}
  };
}

import {seed,heightAt} from './world-data.js?v=40';

const {sin,cos,PI}=Math, circle=PI*2;
const spacing=378;

// Fixed nesting territories. No live map tiles, zoom, viewport or random state.
// The same ID and simulation time always return the same pose offscreen too.
export function population(area){
  const world=area.world,{left,top,cols,rows}=world;
  const flocks=[];
  const inside=(x,y)=>{
    const ll=area.coords(x,y);
    return area.inside(ll.lng,ll.lat);
  };
  let count=0;
  for(let j=0;j<rows*192/spacing;j++)for(let i=0;i<cols*192/spacing;i++){
    const id=j*1024+i,s=seed(i,j),v=seed(j+87,i+711);
    const x=left+(i+.18+.64*(s&1023)/1024)*spacing;
    const y=top+(j+.18+.64*((s>>10)&1023)/1024)*spacing;
    if(x<left+185||y<top+185||x>left+cols*192-185||y>top+rows*192-185||!inside(x,y))continue;
    let min=Infinity,max=-Infinity,ok=true;
    for(let k=0;k<8;k++){
      const a=k*PI*.25,X=x+167*cos(a),Y=y+167*sin(a);
      if(!inside(X,Y)){ok=false;break}
      const z=heightAt(world,X,Y)*area.exaggeration;
      max=Math.max(max,z);min=Math.min(min,z);
    }
    if(!ok||!Number.isFinite(max))continue;
    const z=heightAt(world,x,y)*area.exaggeration;
    const bearing=(v&1023)*circle/1024;
    const f={x,y,z,cs:cos(bearing),sn:sin(bearing),members:[],
      clearance:Math.min(94,36+(s>>>27)+.085*(max-min)),
      radius:Math.max(280,max-z+210,z-min+140)};
    const n=4+(s>>>21)%6,rx=72+((v>>>10)&31),ry=42+((v>>>16)&31);
    const speed=(.105+(v>>>24)*.00027)*(s&1?1:-1);
    for(let b=0;b<n;b++){
      const code=seed(id,b),phase=code/4294967296*circle;
      // Slightly offset tracks keep individuals together but break rigid grids.
      const lag=Math.ceil(b/2);
      f.members.push({id:id*16+b,phase,speed,angle:bearing-Math.sign(speed)*lag*.176+.039*sin(phase),
        rx:rx+(b%2?1:-1)*lag*8,ry:ry+(b%2?1:-1)*lag*7,
        lift:(code>>>28)*1.36,rate:9+(code&127)*.04});
      count++;
    }
    flocks.push(f);
  }
  return {flocks,count};
}

// Absolute-time orbits continue through frustum culls and tile changes. The
// baked terrain (24 m samples) follows the land even when no DEM tile is loaded.
export function poseAt(area,f,b,t,p){
  const q=t*.57+b.phase,a=b.angle+t*b.speed+.041*sin(q*.61);
  const ca=cos(a),sa=sin(a),u=b.rx*ca+4*sin(q*.7),v=b.ry*sa+3*cos(q*.9);
  p.x=f.x+u*f.cs-v*f.sn;p.y=f.y+u*f.sn+v*f.cs;
  p.z=heightAt(area.world,p.x,p.y)*area.exaggeration+f.clearance+b.lift+4*sin(q);
  const du=-b.rx*sa*b.speed,dv=b.ry*ca*b.speed;
  p.yaw=Math.atan2(du*f.sn+dv*f.cs,du*f.cs-dv*f.sn);
  p.bank=Math.sign(b.speed)*.16+.09*sin(q*.74);
  p.wing=.16+.58*sin(t*b.rate+b.phase)*Math.min(1,Math.max(0,1.7*sin(q*2.5)+.4));
  return p;
}

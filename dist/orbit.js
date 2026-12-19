import {heightAt} from './world-data.js?v=41';
const deg=Math.PI/180;
export const storyAngle=(bearing,seconds)=>bearing+seconds*(360/120);

// The camera travels through a continuous periodic envelope. Survey ahead
// along each ray so an approaching ridge lifts the eye before the crossing.
export function safePitch(distance,base,desired,floor,angle){
  const sn=-Math.sin(angle*deg),cs=Math.cos(angle*deg);
  const outer=distance*Math.sin(desired*deg);
  let limit=desired;
  const steps=Math.min(64,Math.max(10,Math.ceil(outer/7)));
  for(let j=1;j<=steps;j++){
    const radius=outer*j/steps;
    if(radius>distance*Math.sin(limit*deg))break;
    const rise=floor(radius*sn,radius*cs)-base;
    // Leave room for 24 m crowns, their wind motion, the near plane and
    // 10 m clear air. Protect sight lines separately from camera clearance.
    const clearance=rise+Math.min(57,57*radius/(.45*distance));
    if(clearance>0)limit=Math.min(limit,Math.atan2(radius,clearance)/deg);
  }
  return Math.max(0,limit);
}
export function orbitView(map,area,place,view){
  const [x,y]=area.local(place.ll);
  const factor=maplibregl.MercatorCoordinate.fromLngLat(place.ll).meterInMercatorCoordinateUnits();
  const lens=map.transform.cameraToCenterDistance;
  const zoom=Math.min(view.zoom,Math.log2(lens/(512*factor*96)));
  const distance=lens/(512*factor*2**zoom);
  const base=view.elevation;
  function height(dx,dy){
    const a=x+dx,b=y+dy;
    const raw=map.queryTerrainElevation(area.coords(a,b));
    if(Number.isFinite(raw)&&raw>0)return raw;
    const fallback=area.world?heightAt(area.world,a,b)*area.exaggeration:NaN;
    return Number.isFinite(fallback)?fallback+8:base+distance;
  }
  const count=90,step=360/count;
  const curve=Array.from({length:count},(_,i)=>safePitch(distance,base,view.pitch,height,i*step));
  // A smooth lower envelope blends the final sector back into the first.
  const cap=curve.map((_,i)=>Math.min(...curve.map((v,k)=>v+.82*step*Math.min(Math.abs(k-i),count-Math.abs(k-i)))));
  const profile=cap.map((_,i)=>Math.max(0,[-2,-1,0,1,2].reduce((sum,k)=>sum+cap[(i+k+count)%count]*[1,3,6,3,1][k+2],0)/14-2.7));
  let previous;
  return (bearing,dt)=>{
    const f=((bearing%360+360)%360)/step,i=Math.floor(f),u=f-i;
    const max=profile[i]*(1-u)+profile[(i+1)%count]*u;
    let pitch=Math.min(max,(previous??max)+dt*3);
    // Newly arrived high-resolution terrain can supersede the survey.
    const a=bearing*deg;
    const clearance=angle=>{
      const r=distance*Math.sin(angle*deg);
      const floor=height(-r*Math.sin(a),r*Math.cos(a));
      return base+distance*Math.cos(angle*deg)-floor;
    };
    if(clearance(pitch)<44){
      let lo=0,hi=pitch;
      for(let j=0;j<9;j++){
        const mid=(lo+hi)*.5;
        if(clearance(mid)>=44)lo=mid;
        else hi=mid;
      }
      pitch=lo;
    }
    previous=pitch;
    return {...view,pitch,zoom,bearing};
  };
}

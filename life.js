import {Scene,Camera,Matrix4,InstancedMesh,MeshBasicMaterial,BoxGeometry,IcosahedronGeometry,Color,Object3D,DynamicDrawUsage,ShaderMaterial,PlaneGeometry,DoubleSide} from './vendor/three.module.min.js';
import {heightAt} from './world-data.js?v=41';

// Paths are measured in local Mercator metres. No routing requests or simulated GPS.
export function activity(map,origin,area){
 const unit=origin.meterInMercatorCoordinateUnits(),scene=new Scene(),camera=new Camera();
 const world=new Matrix4().makeTranslation(origin.x,origin.y,0).scale({x:unit,y:unit,z:unit});
 const obj=new Object3D(),tint=new Color(),meshes=[];
 const live=typeof window!=='undefined'&&typeof fetch==='function'&&!!area.local;
 function batch(geo,limit,moving=false,material=new MeshBasicMaterial()){
   const mesh=new InstancedMesh(geo,material,limit);
   mesh.count=0;mesh.frustumCulled=false;
   if(moving)mesh.instanceMatrix.setUsage(DynamicDrawUsage);
   scene.add(mesh);meshes.push(mesh);return mesh;
 }
 const body=batch(new BoxGeometry(),live?1800:1350,true),heads=batch(new IcosahedronGeometry(1,0),live?260:180,true);
 const tick={value:0},period={value:23};
 const flow=batch(new PlaneGeometry(),5600,false,new ShaderMaterial({
   uniforms:{tick,period},transparent:true,side:DoubleSide,depthWrite:false,
   vertexShader:`varying vec2 v;void main(){
    v=vec2(uv.x*length(instanceMatrix[0].xyz)+(instanceMatrix[2].z-1.)*10000.,uv.y);
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
   fragmentShader:`uniform float tick;uniform float period;varying vec2 v;void main(){
    float p=fract(v.x/period-tick*.36);
    float wave=smoothstep(.52,.93,p)*(1.-smoothstep(.93,1.,p));
    gl_FragColor=vec4(.74,1.,.96,wave*.78*(1.-abs(v.y*2.-1.)));
   }`
 }));
 function put(mesh,x,y,z,w,h,d,angle,color,base=area.elevation(x,y),pitch=0){
   if(mesh.count>=mesh.instanceMatrix.count)return;
   obj.position.set(x,y,z+base);obj.scale.set(w,h,d);
   const ry=mesh===flow?-Math.atan2(area.elevation(x+Math.cos(angle)*w/2,y+Math.sin(angle)*w/2)-area.elevation(x-Math.cos(angle)*w/2,y-Math.sin(angle)*w/2),w):pitch;
   obj.rotation.set(0,ry,angle,"ZYX");obj.updateMatrix();
   mesh.setMatrixAt(mesh.count,obj.matrix);
   if(color!==null)mesh.setColorAt(mesh.count,tint.set(color));
   mesh.count++;
 }
 function upload(m){
   if(!m.count)return;
   for(const [a,n] of [[m.instanceMatrix,16],[m.instanceColor,3]]){
     if(!a)continue;
     a.clearUpdateRanges();a.addUpdateRange(0,m.count*n);a.needsUpdate=true;
   }
 }
 function local(ll){
   const p=maplibregl.MercatorCoordinate.fromLngLat(ll);
   return [(p.x-origin.x)/unit,(p.y-origin.y)/unit];
 }
 function allowed(x,y){
   const p=new maplibregl.MercatorCoordinate(origin.x+x*unit,origin.y+y*unit).toLngLat();
   return area.inside(p.lng,p.lat);
 }
 const vehicles=[0xf4a23b,0x6ce9df,0xff6050,0xf5f4de,0xabd64b];
 let tracks=[],view,zoom=0,disposed=false;
 function visible(x,y,pad=5){return x>=view[0]-pad&&y>=view[1]-pad&&x<=view[2]+pad&&y<=view[3]+pad}

 // --- LIVE MODE: permanent full-length tracks from clipped roads.json + bridge deck snapping ---
 const CELL=640;
 const cellKey=(cx,cy)=>cx+cy*1024;
 const trackGrid=new Map(),bridgeGrid=new Map(),allBridges=[];
 let staticReady=false,nextTid=1,stamp=0;

 function groundZ(x,y){
   const w=area.world;
   if(w){
     const {left,top,cols,rows}=w;
     if(x>=left&&y>=top&&x<left+cols*192-24&&y<top+rows*192-24){
       const h=heightAt(w,x,y)*area.exaggeration;
       if(Number.isFinite(h))return h;
     }
   }
   return area.elevation(x,y);
 }
 const clearBridgeCache=()=>{for(let i=0;i<allBridges.length;i++)allBridges[i].gMid=undefined};
 if(live)map.on?.('groundready',clearBridgeCache);

 function addStaticTrack(coords,kind,footway=false){
   if(!coords||coords.length<2)return;
   const segments=[];
   let sum=0,minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
   let [x,y]=local(coords[0]);
   for(let i=1;i<coords.length;i++){
     const [a,b]=local(coords[i]),dx=a-x,dy=b-y,len=Math.hypot(dx,dy);
     if(len>.05){
       segments.push({x,y,dx:dx/len,dy:dy/len,angle:Math.atan2(dy,dx),start:sum});
       if(x<minX)minX=x;if(a<minX)minX=a;
       if(y<minY)minY=y;if(b<minY)minY=b;
       if(x>maxX)maxX=x;if(a>maxX)maxX=a;
       if(y>maxY)maxY=y;if(b>maxY)maxY=b;
       sum+=len;
     }
     x=a;y=b;
   }
   if(sum<(kind==='car'?28:14)||!segments.length)return;
   const seed=Math.abs(Math.sin(segments[0].x*1.931+segments[0].y*2.63));
   const tr={tid:nextTid++,seen:0,kind,segments,sum,seed,footway,minX,minY,maxX,maxY};
   const x0=Math.floor(minX/CELL),x1=Math.floor(maxX/CELL);
   const y0=Math.floor(minY/CELL),y1=Math.floor(maxY/CELL);
   for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){
     const k=cellKey(cx,cy);
     let list=trackGrid.get(k);
     if(!list){list=[];trackGrid.set(k,list)}
     list.push(tr);
   }
 }

 function bridgeDeckZ(style,u){
   const au=Math.abs(u);
   if(au>=.59)return 0;
   const ramp=au<=.49?1:Math.max(0,(.59-au)/.10);
   const uClamped=Math.max(-.49,Math.min(.49,u));
   if(style===0)return 2.34*ramp;
   if(style===1)return (1.55+1.45*Math.cos(uClamped*Math.PI))*ramp;
   if(style===2)return 2.25*ramp;
   if(style===3)return 1.88*ramp;
   return (1.51+.55*Math.cos(uClamped*Math.PI))*ramp;
 }

 function roadHeight(x,y){
   let h=groundZ(x,y);
   const cx=Math.floor(x/CELL),cy=Math.floor(y/CELL);
   const list=bridgeGrid.get(cellKey(cx,cy));
   if(list){
     for(let i=0;i<list.length;i++){
       const b=list[i];
       const dx=x-b.x,dy=y-b.y;
       const along=dx*b.c+dy*b.s,across=-dx*b.s+dy*b.c;
       const u=along/b.span;
       if(Math.abs(u)<.59&&Math.abs(across)<=b.width*.58+2.6){
         if(b.gMid===undefined){
           const gMid=groundZ(b.x,b.y);
           const gA=groundZ(b.x-b.c*b.span*.44,b.y-b.s*b.span*.44);
           const gB=groundZ(b.x+b.c*b.span*.44,b.y+b.s*b.span*.44);
           b.base=Math.max(gMid,(gA+gB)*.5);
           b.tiltScale=Math.max(-6,Math.min(6,gB-gA))*.85;
           if(area.world)b.gMid=gMid;
         }
         const deck=b.base+b.tiltScale*u+bridgeDeckZ(b.style,u);
         if(deck>h)h=deck;
       }
     }
   }
   return h;
 }

 if(live){
   if(area.trail?.length>1)addStaticTrack(area.trail,'walk',true);
   Promise.all([
     fetch(new URL('./roads.json?v=78',import.meta.url)).then(r=>r.ok?r.json():null),
     fetch(new URL('./bridges.json?v=77',import.meta.url)).then(r=>r.ok?r.json():[])
   ]).then(([roads,bridges])=>{
     if(disposed)return;
     if(Array.isArray(bridges)){
       for(const row of bridges){
         const [bx,by,,yaw,span,width,style]=row;
         const b={x:bx,y:by,c:Math.cos(yaw),s:Math.sin(yaw),span,width,style:style??2,gMid:undefined,base:0,tiltScale:0};
         allBridges.push(b);
         const r=span*.62+5;
         const x0=Math.floor((bx-r)/CELL),x1=Math.floor((bx+r)/CELL);
         const y0=Math.floor((by-r)/CELL),y1=Math.floor((by+r)/CELL);
         for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){
           const k=cellKey(cx,cy);
           let list=bridgeGrid.get(k);
           if(!list){list=[];bridgeGrid.set(k,list)}
           list.push(b);
         }
       }
     }
     if(roads?.features){
       const carSet=new Set(['primary','secondary','tertiary','minor','residential','trunk','motorway','service','unclassified']);
       const footSet=new Set(['path','pedestrian','steps','footway','track']);
       for(const f of roads.features){
         const cls=f.properties?.class;
         const isFoot=footSet.has(cls),isCar=carSet.has(cls);
         if(!isFoot&&!isCar)continue;
         const lines=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates;
         for(const pts of lines){
           if(isCar)addStaticTrack(pts,'car',false);
           if(isFoot||(isCar&&cls!=='motorway'&&cls!=='trunk'))addStaticTrack(pts,'walk',isFoot);
         }
       }
     }
     staticReady=true;
     map.triggerRepaint?.();
   }).catch(e=>console.warn('Roads traffic unavailable',e));
 }

 function animateLive(time,quality,projMat){
   body.count=heads.count=0;
   const b=map.getBounds();
   const nw=local(b.getNorthWest()),se=local(b.getSouthEast());
   const minX=Math.min(nw[0],se[0])-40,maxX=Math.max(nw[0],se[0])+40;
   const minY=Math.min(nw[1],se[1])-40,maxY=Math.max(nw[1],se[1])+40;
   view=[minX,minY,maxX,maxY];
   const x0=Math.floor(minX/CELL),x1=Math.floor(maxX/CELL);
   const y0=Math.floor(minY/CELL),y1=Math.floor(maxY/CELL);
   const maxCars=Math.round(110*quality),maxWalkers=Math.round(120*quality);
   let cars=0,walkers=0;
   stamp++;
   for(let cy=y0;cy<=y1;cy++){
     for(let cx=x0;cx<=x1;cx++){
       const list=trackGrid.get(cellKey(cx,cy));
       if(!list)continue;
       for(let ti=0;ti<list.length;ti++){
         const tr=list[ti];
         if(tr.seen===stamp)continue;
         tr.seen=stamp;
         if(tr.maxX<minX||tr.minX>maxX||tr.maxY<minY||tr.minY>maxY)continue;
         const car=tr.kind==='car';
         if(car?cars>=maxCars:walkers>=maxWalkers)continue;
         const {segments,sum,seed,footway}=tr;
         const count=Math.min(10,1+Math.floor(sum/(car?210:150)));
         const speed=car?6+seed*4:1.35+seed*.5;
         for(let k=0;k<count;k++){
           if(car?cars>=maxCars:walkers>=maxWalkers)break;
           // Smooth ping-pong back and forth so no traveler ever teleports or vanishes at road ends.
           const raw=((time*speed/sum+seed+k/count)%2+2)%2;
           const back=raw>=1;
           const dist=(back?2-raw:raw)*sum;
           let i=0,j=segments.length;
           while(i+1<j){const mid=(i+j)>>1;if(segments[mid].start<=dist)i=mid;else j=mid}
           const seg=segments[i],d=dist-seg.start;
           const dx=back?-seg.dx:seg.dx,dy=back?-seg.dy:seg.dy;
           const angle=back?seg.angle+Math.PI:seg.angle;
           const offset=car?1.05:footway?0:1.75;
           const X=seg.x+seg.dx*d-dy*offset,Y=seg.y+seg.dy*d+dx*offset;
           if(!visible(X,Y,20))continue;
           const zC=roadHeight(X,Y);
           if(projMat){
             const el=projMat.elements,zz=zC+1;
             const w=el[3]*X+el[7]*Y+el[11]*zz+el[15];
             if(w<=0)continue;
             const lim=w*1.08;
             const cx=el[0]*X+el[4]*Y+el[8]*zz+el[12];
             const cy=el[1]*X+el[5]*Y+el[9]*zz+el[13];
             if(Math.abs(cx)>lim||Math.abs(cy)>lim)continue;
           }
           const paint=vehicles[(Math.floor(seed*5)+k)%5];
           if(car){
             cars++;
             const zF=roadHeight(X+2.1*dx,Y+2.1*dy);
             const zR=roadHeight(X-2.1*dx,Y-2.1*dy);
             const slope=Math.max(-.42,Math.min(.42,Math.atan2(zF-zR,4.2)));
             const pitch=-slope,sn=Math.sin(slope);
             const base=Math.max(zC,(zF+zR)*.5)+.16;
             put(body,X,Y,.34,4.55,1.84,.43,angle,0x142023,base,pitch);
             put(body,X,Y,.68,4.6,1.9,.43,angle,paint,base,pitch);
             put(body,X-.12*dx,Y-.12*dy,1.02-.12*sn,2.75,1.7,.43,angle,0x163241,base,pitch);
             put(body,X-.28*dx,Y-.28*dy,1.36-.28*sn,1.65,1.6,.43,angle,paint,base,pitch);
             put(body,X+2*dx,Y+2*dy,1.02+2*sn,.35,1.57,.43,angle,0xfff2c0,base,pitch);
           }else{
             walkers++;
             const stride=Math.sin(time*8+seed*50+k*1.7)*.36;
             const zF=roadHeight(X+.42*dx,Y+.42*dy);
             const zR=roadHeight(X-.42*dx,Y-.42*dy);
             const base=Math.max(zC,zF,zR)+.12;
             put(body,X+stride*dx+.13*dy,Y+stride*dy-.13*dx,.38,.34,.18,.55,angle,0x172532,base);
             put(body,X-stride*dx-.13*dy,Y-stride*dy+.13*dx,.38,.34,.18,.55,angle,0x172532,base);
             put(body,X,Y,.76,.4,.52,.55,angle,paint,base);
             put(body,X-.21*dx,Y-.21*dy,1.14,.28,.46,.55,angle,0x583931,base);
             put(heads,X+dx*.12,Y+dy*.12,1.59,.19,.19,.19,0,footway?0xffcf50:0xffc796,base);
           }
         }
       }
     }
   }
   upload(body);upload(heads);
 }

 // --- FALLBACK / TEST MODE (used by unit tests with mock queryRenderedFeatures) ---
 function path(coords,kind,footway=false){
   if(coords.length<2)return;
   let segments=[],sum=0;
   function flush(){
     if(sum>(kind==='car'?24:10)&&tracks.length<360){
       const seed=Math.abs(Math.sin(segments[0].x*1.931+segments[0].y*2.63));
       tracks.push({kind,segments,sum,seed,footway});
     }
     segments=[];sum=0;
   }
   let [x,y]=local(coords[0]);
   for(let i=1;i<coords.length;i++){
     const [a,b]=local(coords[i]),dx=a-x,dy=b-y,len=Math.hypot(dx,dy);
     if(len>.05&&Math.max(x,a)>=view[0]-30&&Math.min(x,a)<=view[2]+30&&Math.max(y,b)>=view[1]-30&&Math.min(y,b)<=view[3]+30&&allowed((x+a)/2,(y+b)/2)){
       const angle=Math.atan2(dy,dx);
       if(kind==='river'&&allowed(x,y)&&allowed(a,b))put(flow,(x+a)/2,(y+b)/2,1.35,len,1.35,1+sum%period.value*.0001,angle,null);
       else if(kind!=='river')segments.push({x,y,dx:dx/len,dy:dy/len,angle,start:sum});
       sum+=len;
     }else if(kind!=='river')flush();
     x=a;y=b;
   }
   if(kind!=='river')flush();
 }
 function rebuild(){
   zoom=map.getZoom();tracks=[];flow.count=0;
   const b=map.getBounds();view=[...local(b.getNorthWest()),...local(b.getSouthEast())];
   if(zoom>=11)path(area.trail,'walk',true);
   const layers=area.world?.valley?(zoom<11?[]:['roads']):zoom<11?['streams']:['roads','streams'];
   const seen=new Set();
   for(const f of layers.length?map.queryRenderedFeatures({layers}):[]){
     const {type,coordinates}=f.geometry,id=f.layer.id,cls=f.properties.class;
     const river=id==='streams',foot=['path','pedestrian','steps','footway','track'].includes(cls);
     if(!river&&!foot&&!['primary','secondary','tertiary','minor','residential','trunk','motorway','service','unclassified'].includes(cls))continue;
     for(const points of type==='LineString'?[coordinates]:coordinates){
       const key=id+points[0].join(',')+points.at(-1).join(',');
       if(seen.has(key))continue;seen.add(key);
       if(river)path(points,'river');
       else {
         if(!foot)path(points,'car');
         if(foot||zoom>=11&&!['motorway','trunk'].includes(cls))path(points,'walk',foot);
       }
     }
   }
   tracks.sort((a,b)=>Number(b.footway)-Number(a.footway)||b.sum-a.sum);
   upload(flow);
 }
 let timer;
 function queue(){if(area.orbiting)return;if(!timer)timer=setTimeout(()=>{timer=null;if(!map.isMoving()){rebuild();map.triggerRepaint()}},180)}
 function onData(e){if(e.sourceId==='basemap'&&e.isSourceLoaded)queue()}
 if(!live){map.on('groundready',queue);map.on('moveend',queue);map.on('sourcedata',onData);queue()}
 let lastAnim=0;
 function animate(time,quality){
   body.count=heads.count=0;
   let cars=0,walkers=0;
   for(const {kind,segments,sum,seed,footway} of tracks){
     if(cars>=55*quality&&walkers>=60*quality)break;
     const car=kind==='car';
     if(car?cars>=55*quality:walkers>=60*quality)continue;
     const count=Math.min(8,1+Math.floor(sum/(car?180:130)));
     for(let k=0;k<count;k++){
       const dist=((time*(car?6+seed*4:1.35+seed*.5)/sum+seed+k/count)%1)*sum;
       let i=0,j=segments.length;
       while(i+1<j){const mid=(i+j)>>1;if(segments[mid].start<=dist)i=mid;else j=mid}
       const {x,y,dx,dy,start,angle}=segments[i],d=dist-start;
       const offset=car?.85:footway?0:3.65;
       const X=x+dx*d-dy*offset,Y=y+dy*d+dx*offset;
       if(!visible(X,Y))continue;
       const paint=vehicles[(Math.floor(seed*5)+k)%5];
       const base=area.elevation(X,Y);
       if(car){
         cars++;
         put(body,X,Y,.34,4.55,1.84,.43,angle,0x142023,base);
         put(body,X,Y,.68,4.6,1.9,.43,angle,paint,base);
         put(body,X-.12*dx,Y-.12*dy,1.02,2.75,1.7,.43,angle,0x163241,base);
         put(body,X-.28*dx,Y-.28*dy,1.36,1.65,1.6,.43,angle,paint,base);
         put(body,X+2*dx,Y+2*dy,1.02,.35,1.57,.43,angle,0xfff2c0,base);
       }else{
         walkers++;const stride=Math.sin(time*8+seed*50)*.36;
         put(body,X+stride*dx+.13*dy,Y+stride*dy-.13*dx,.38,.34,.18,.55,angle,0x172532,base);
         put(body,X-stride*dx-.13*dy,Y-stride*dy+.13*dx,.38,.34,.18,.55,angle,0x172532,base);
         put(body,X,Y,.76,.4,.52,.55,angle,paint,base);
         put(body,X-.21*dx,Y-.21*dy,1.14,.28,.46,.55,angle,0x583931,base);
         put(heads,X+dx*.12,Y+dy*.12,1.59,.19,.19,.19,0,footway?0xffcf50:0xffc796,base);
       }
     }
   }
   upload(body);upload(heads);
 }
 return {render(renderer,matrix,time,q){
   const z=map.getZoom();
   if(live){
     if(!staticReady||z<11)return;
     flow.visible=false;body.visible=heads.visible=true;
     camera.projectionMatrix.fromArray(matrix).multiply(world);
     if(z>=14||!body.count||time-lastAnim>=.033){lastAnim=time;animateLive(time,q,camera.projectionMatrix)}
     if(!body.count&&!heads.count)return;
     renderer.render(scene,camera);
     return;
   }
   if(!view||Math.abs(z-zoom)>1.4)return;
   flow.visible=!area.world?.valley&&flow.count>0;tick.value=time;body.visible=heads.visible=z>=11&&tracks.length>0;
   if(body.visible&&!map.isEasing?.()&&(!map.isMoving?.()||z>=13||!body.count)){
     if(z>=14.5||!body.count||time-lastAnim>=.033){lastAnim=time;animate(time,q)}
   }
   if(!flow.visible&&!body.count&&!heads.count)return;
   camera.projectionMatrix.fromArray(matrix).multiply(world);
   renderer.render(scene,camera);
 },dispose(){disposed=true;clearTimeout(timer);if(live)map.off?.('groundready',clearBridgeCache);else{map.off('groundready',queue);map.off('moveend',queue);map.off('sourcedata',onData)}for(const m of meshes){m.geometry.dispose();m.material.dispose();m.dispose()}}};
}

import {Scene,Camera,Matrix4,InstancedMesh,MeshBasicMaterial,BoxGeometry,IcosahedronGeometry,Color,Object3D,DynamicDrawUsage,ShaderMaterial,PlaneGeometry,DoubleSide} from './vendor/three.module.min.js';

// Paths are measured in local Mercator metres. No routing requests or simulated GPS.
export function activity(map,origin,area){
 const unit=origin.meterInMercatorCoordinateUnits(),scene=new Scene(),camera=new Camera();
 const world=new Matrix4().makeTranslation(origin.x,origin.y,0).scale({x:unit,y:unit,z:unit});
 const obj=new Object3D(),tint=new Color(),meshes=[];
 function batch(geo,limit,moving=false,material=new MeshBasicMaterial()){
   const mesh=new InstancedMesh(geo,material,limit);
   mesh.count=0;mesh.frustumCulled=false;
   if(moving)mesh.instanceMatrix.setUsage(DynamicDrawUsage);
   scene.add(mesh);meshes.push(mesh);return mesh;
 }
 const homes=batch(new BoxGeometry(),4500),body=batch(new BoxGeometry(),1350,true),heads=batch(new IcosahedronGeometry(1,0),180,true);
 const tick={value:0},period={value:23};
 const flow=batch(new PlaneGeometry(),5600,false,new ShaderMaterial({
   uniforms:{tick,period},transparent:true,side:DoubleSide,depthWrite:false,
   vertexShader:`varying vec2 v;void main(){
    v=vec2(uv.x*length(instanceMatrix[0].xyz)+(instanceMatrix[3].z-1.)*10000.,uv.y);
    gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
   }`,
   fragmentShader:`uniform float tick;uniform float period;varying vec2 v;void main(){
    float p=fract(v.x/period-tick*.36);
    float wave=smoothstep(.52,.93,p)*(1.-smoothstep(.93,1.,p));
    gl_FragColor=vec4(.74,1.,.96,wave*.78*(1.-abs(v.y*2.-1.)));
   }`
 }));
 function put(mesh,x,y,z,w,h,d,angle,color){
   if(mesh.count>=mesh.instanceMatrix.count)return;
   obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.z=angle;obj.updateMatrix();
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
 const roofs=[0xb06145,0x964e3b,0x537678,0xd58b59,0x758f87];
 let tracks=[],view,zoom=0;
 function visible(x,y,pad=5){return x>=view[0]-pad&&y>=view[1]-pad&&x<=view[2]+pad&&y<=view[3]+pad}
 function building(ring){
   if(ring.length<4||homes.count>=4497)return;
   const points=ring.map(local);
   let angle=0,long=0;
   for(let i=1;i<points.length;i++){
     const dx=points[i][0]-points[i-1][0],dy=points[i][1]-points[i-1][1],len=dx*dx+dy*dy;
     if(len>long){long=len;angle=Math.atan2(dy,dx)}
   }
   const c=Math.cos(angle),s=Math.sin(angle);
   let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
   for(const [x,y] of points){
     const u=c*x+s*y,v=c*y-s*x;l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v)
   }
   const x=(c*(l+r)-s*(b+t))/2,y=(s*(l+r)+c*(b+t))/2,w=(r-l)*.88,h=(b-t)*.88;
   if(!visible(x,y,30)||w<3||h<3||w>90||h>90||!allowed(x,y))return;
   const roof=roofs[Math.abs(Math.round(x+y))%roofs.length];
   put(homes,x,y,1,w,h,2,angle,0xd6c2a0);
   put(homes,x,y-Math.min(h*.22,2.4),3,w,h,1,angle,roof);
   put(homes,x-s*h*.23,y+c*h*.23-Math.min(h*.22,2.4),4,w,h*.46,1,angle,tint.set(roof).multiplyScalar(.65).getHex());
 }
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
       if(kind==='river'&&allowed(x,y)&&allowed(a,b))put(flow,(x+a)/2,(y+b)/2,1+sum%period.value*.0001,len,Math.max(1.35,1/(512*2**zoom*unit)),1,angle,null);
       else if(kind!=='river')segments.push({x,y,dx:dx/len,dy:dy/len,angle,start:sum});
       sum+=len;
     }else if(kind!=='river')flush();
     x=a;y=b;
   }
   if(kind!=='river')flush();
 }
 function rebuild(){
   zoom=map.getZoom();tracks=[];homes.count=flow.count=0;
   period.value=Math.max(23,18/(512*2**zoom*unit));
   const b=map.getBounds();view=[...local(b.getNorthWest()),...local(b.getSouthEast())];
   if(zoom>=14)path(area.trail,'walk',true);
   const layers=zoom<14?['streams']:['roads','buildings','streams'];
   const seen=new Set();
   for(const f of map.queryRenderedFeatures({layers})){
     const {type,coordinates}=f.geometry,id=f.layer.id,cls=f.properties.class;
     if(id==='buildings'){
       if(zoom>=15)for(const poly of type==='Polygon'?[coordinates]:coordinates)building(poly[0]);
       continue;
     }
     const river=id==='streams',foot=['path','pedestrian','steps','footway','track'].includes(cls);
     if(!river&&!foot&&!['primary','secondary','tertiary','minor','residential','trunk','motorway','service','unclassified'].includes(cls))continue;
     for(const points of type==='LineString'?[coordinates]:coordinates){
       const key=id+points[0].join(',')+points.at(-1).join(',');
       if(seen.has(key))continue;seen.add(key);
       if(river)path(points,'river');
       else {
         if(!foot)path(points,'car');
         if(foot||zoom>=15.4&&!['motorway','trunk'].includes(cls))path(points,'walk',foot);
       }
     }
   }
   tracks.sort((a,b)=>Number(b.footway)-Number(a.footway)||b.sum-a.sum);
   upload(homes);upload(flow);
 }
 let timer;
 function queue(){if(!timer)timer=setTimeout(()=>{timer=null;if(!map.isMoving()){rebuild();map.triggerRepaint()}},180)}
 function onData(e){if(e.sourceId==='basemap'&&e.isSourceLoaded)queue()}
 map.on('moveend',queue);map.on('sourcedata',onData);queue();
 function animate(time,z,quality){
   body.count=heads.count=0;
   const pixels=512*2**z*unit;
   let cars=0,walkers=0;
   for(const {kind,segments,sum,seed,footway} of tracks){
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
       if(!visible(X,Y)||!allowed(X,Y))continue;
       const scale=Math.min(3.5,Math.max(car?1:1.4,(car?2.1:4.6)/pixels))*Math.min(1,dist/4,(sum-dist)/4);
       const paint=vehicles[(Math.floor(seed*5)+k)%5];
       function part(u,v,h,w,b,col){put(body,X+scale*(u*dx-v*dy),Y+scale*(u*dy+v*dx),h,w*scale,b*scale,.28,angle,col)}
       if(car){
         cars++;part(0,.28,1,4.8,2.5,0x142023);part(0,0,2,4.6,2.2,paint);
         part(-.12,0,3,2.75,1.95,0x163241);part(-.28,0,4,1.65,1.88,paint);
         part(2,0,3,.35,1.57,0xfff2c0);
       }else{
         walkers++;const stride=Math.sin(time*8+seed*50)*.36;
         part(stride,-.25,1,.55,.32,0x172532);part(-stride,.25,1,.55,.32,0x172532);
         part(0,0,2,.65,1.04,paint);part(-.39,0,3,.36,.74,0x583931);
         put(heads,X+dx*.21*scale,Y+dy*.21*scale,4,.39*scale,.39*scale,.38,0,footway?0xffcf50:0xffc796);
       }
     }
   }
   upload(body);upload(heads);
 }
 return {render(renderer,matrix,time,q){
   const z=map.getZoom();if(!view||Math.abs(z-zoom)>1.4)return;
   tick.value=time;homes.visible=z>=15;body.visible=heads.visible=z>=14;
   if(body.visible)animate(time,z,q);
   camera.projectionMatrix.fromArray(matrix).multiply(world);
   renderer.render(scene,camera);
 },dispose(){clearTimeout(timer);map.off('moveend',queue);map.off('sourcedata',onData);for(const m of meshes){m.geometry.dispose();m.material.dispose();m.dispose()}}};
}

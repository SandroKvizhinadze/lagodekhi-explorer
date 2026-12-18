import {Scene,Mesh,Float32BufferAttribute,InstancedBufferGeometry,
  InstancedBufferAttribute,ShaderMaterial,DoubleSide,Color,BoxGeometry,CylinderGeometry,
  InstancedMesh,MeshBasicMaterial,Object3D,DynamicDrawUsage} from './vendor/three.module.min.js';
import {heightAt,habitatAt} from './world-data.js?v=39';
import {surfaceShader} from './surface.js?v=39';

// One sloped-roof dwelling, scaled and rotated to fit each empty roadside lot.
function cottage(){
  const vertices=[],colors=[];
  function tri(a,b,c,rgb){vertices.push(...a,...b,...c);colors.push(...rgb,...rgb,...rgb)}
  function panel(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col)}
  const cream=[.91,.81,.61],shade=[.64,.54,.43],window=[.17,.29,.3];
  for(const k of [-1,1]){
    const y=k*.5,x=y;
    panel([-.5,y,-1.3],[.5,y,-1.3],[.5,y,3.5],[-.5,y,3.5],k===1?cream:shade);
    panel([x,-.5,-1.3],[x,.5,-1.3],[x,.5,3.5],[x,-.5,3.5],k===-1?cream:shade);
    tri([x,-.5,3.5],[x,.5,3.5],[x,0,5.4],shade);
    panel([-.55,k*.57,3.28],[.55,k*.57,3.28],[.55,0,5.56],[-.55,0,5.56],k===1?[.89,.43,.28]:[.65,.26,.19]);
    for(const dx of [-.32,0,.32]){
      const z=dx===0?0:1.36;
      panel([dx-.061,y*1.01,z],[dx+.061,y*1.01,z],[dx+.061,y*1.01,2.64],[dx-.061,y*1.01,2.64],window);
    }
  }
  return {vertices,colors};
}
// A pair of angled cordons, sunlit leafy crowns, end posts and fruit.
function vines(){
  const vertices=[],colors=[];
  function tri(a,b,c,color,gain=1){
    vertices.push(...a,...b,...c);
    for(let i=0;i<3;i++)colors.push(color[0]*gain,color[1]*gain,color[2]*gain);
  }
  function poly(a,b,c,d,col,f=1){tri(a,b,c,col,f);tri(a,c,d,col,f*.91)}
  const oak=[.52,.35,.19],plum=[.43,.18,.55];
  for(let j=0;j<=12;j++){
    const f=j/12;
    for(const sign of [-1,1]){
      const x=f+sign*.001;
      poly([x,-.11,0],[x,.11,0],[x,.11,2],[x,-.11,2],oak,sign>0?.85:1.13);
      poly([f-.001,sign*.11,0],[f+.001,sign*.11,0],[f+.001,sign*.11,2],[f-.001,sign*.11,2],oak);
    }
    if(j<12)poly([f,0,.8],[f+1/12,0,.8],[f+1/12,0,.93],[f,0,.93],oak,.82);
  }
  for(let j=0;j<42;j++){
    const f=(j+.5)/42,tip=[f,.21*Math.sin(j*4.73),1.75+.26*Math.sin(j*7.7)];
    const low=[f,0,.49],g=.9+.11*Math.sin(j*.72),r=.68+.12*Math.sin(1.32*j);
    const ring=[[f-.016,0,1.1],[f-.007,r,1.18],[f+.009,r,1.07],[f+.016,0,1.23],[f,-r,1.09]];
    for(let k=0;k<5;k++){
      tri(ring[k],ring[(k+1)%5],tip,[.36,.61,.14],g*(k<2?1.07:.81));
      tri(ring[k],ring[(k+1)%5],low,[.15,.36,.13],g);
    }
    const s=j%2?1:-1;
    tri([f-.003,s*.61,1],[f+.002,s*.62,.96],[f,s*.47,.52],plum);
    tri([f-.003,s*.61,1],[f,s*.68,.83],[f,s*.47,.52],plum,1.44);
  }
  return {vertices,colors};
}
function strip(steps){
  const vertices=[];
  for(let j=0;j<steps;j++){
    const a=j/steps,b=(j+1)/steps;
    vertices.push(a,-1,0,b,-1,0,a,1,0,a,1,0,b,-1,0,b,1,0);
  }
  return {vertices};
}
function tile(n){
  const vertices=[];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const a=x/n,b=y/n,c=(x+1)/n,d=(y+1)/n;
    vertices.push(a,b,0,c,b,0,c,d,0,a,b,0,c,d,0,a,d,0);
  }
  return {vertices};
}
function trellis(){
  const vertices=[];
  for(let i=0;i<14;i++){
    const a=i/14,b=(i+1)/14;
    for(const s of [-1,1]){
      vertices.push(a,s,0,b,s,0,b,0,1,a,s,0,b,0,1,a,0,1);
    }
  }
  return {vertices};
}
function instanced(scene,base,vertex,fragment,uniforms,capacity,transparent=false){
  const geometry=new InstancedBufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(base.vertices,3));
  if(base.colors)geometry.setAttribute('hue',new Float32BufferAttribute(base.colors,3));
  const a=new InstancedBufferAttribute(new Float32Array(capacity*4),4);
  const b=new InstancedBufferAttribute(new Float32Array(capacity*4),4);
  geometry.setAttribute('a',a);geometry.setAttribute('b',b);
  const mesh=new Mesh(geometry,new ShaderMaterial({uniforms,transparent,depthWrite:!transparent,side:DoubleSide,forceSinglePass:true,
    vertexShader:surfaceShader+'\nattribute vec4 a,b;uniform float clock;\n'+vertex,fragmentShader:fragment}));
  mesh.frustumCulled=false;scene.add(mesh);
  let n=0;
  return {
    reset(){n=0},
    add(x,y,u,v,r,s,t,w){if(n<capacity){a.setXYZW(n,x,y,u,v);b.setXYZW(n++,r,s,t,w)}},
    flush(){
      geometry.instanceCount=n;mesh.visible=!!n;
      if(n)for(const m of [a,b]){m.clearUpdateRanges();m.addUpdateRange(0,n*4);m.needsUpdate=true}
    }
  };
}
function tractorFleet(scene){
  const obj=new Object3D(),paint=new Color();
  function fleet(g,n){
    const m=new InstancedMesh(g,new MeshBasicMaterial(),n);
    m.instanceMatrix.setUsage(DynamicDrawUsage);m.frustumCulled=false;scene.add(m);return m;
  }
  const bodies=fleet(new BoxGeometry(),480),wheels=fleet(new CylinderGeometry(1,1,1,10),384);
  function draw(x,y,z,yaw,t,id){
    const dx=Math.cos(yaw),dy=Math.sin(yaw);
    const green=[0xe45136,0x8eaf38,0xf2ac36,0x319b74][id%4];
    function put(m,u,v,h,l,w,d,c,turn=0){
      obj.position.set(x+u*dx-v*dy,y+u*dy+v*dx,z+h);
      obj.rotation.set(0,turn,yaw,'ZYX');obj.scale.set(l,w,d);obj.updateMatrix();
      m.setMatrixAt(m.count,obj.matrix);m.setColorAt(m.count++,paint.set(c));
    }
    put(bodies,0,0,.74,3.42,1.42,.68,0x273032);
    put(bodies,.85,0,1.22,1.96,1.27,.79,green);
    put(bodies,-.64,0,1.55,1.54,1.47,1.13,green);
    put(bodies,-.64,0,2.29,1.43,1.35,1.08,0x335c67);
    put(bodies,-.64,0,2.91,1.79,1.78,.18,green);
    put(bodies,.61,-.48,2,.14,.14,1.21,0x1e2c34);
    put(bodies,-1.96,0,.62,1.3,.34,.28,0x675242);
    put(bodies,-2.65,0,.26,.45,2.54,.38,0xb26032);
    for(const k of [-1,1]){
      put(bodies,1.85,k*.44,1.38,.06,.3,.15,0xffeca6);
      for(const r of [.52,.84]){
        const u=r>.65?-1:1.12;
        put(wheels,u,k*.85,r,r,.53,r,0x202425,t*2/r);
        put(wheels,u,k*1.12,r,r*.48,.06,r*.48,0xffca59);
      }
    }
  }
  return (near,t,area)=>{
    wheels.count=bodies.count=0;
    for(const [x,y,w,h,a,vine,id] of near){
      if(bodies.count>=470)break;
      const f=(t*(1.4+id%8*.16)/(w*2-14)+id*.113)%2,turn=f>1;
      const u=((turn?2-f:f)*2-1)*(w-7);
      const v=vine?0:(id%3-1)*h*.48;
      const X=x+Math.cos(a)*u-Math.sin(a)*v,Y=y+Math.sin(a)*u+Math.cos(a)*v;
      draw(X,Y,area.elevation(X,Y)+.06,a+(turn?Math.PI:0),t,id);
    }
    for(const m of [wheels,bodies]){m.visible=!!m.count;if(m.count)m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true}
  };
}
export function countryside(map,area,surface){
  const scene=new Scene(),fleet=tractorFleet(scene),clock={value:0},u={...surface.uniforms,clock};
  const homes=instanced(scene,cottage(),`
    attribute vec3 hue;varying vec3 shade;
    void main(){
      vec2 offset=mat2(b.x,b.y,-b.y,b.x)*(position.xy*a.zw);
      shade=hue*b.w;
      if(hue.r>hue.g*1.75&&b.w<.92)shade=vec3(.3,.4,.47)*hue.r;
      gl_Position=projectionMatrix*vec4(a.xy+offset,floorAt(a.xy,b.z)+position.z,1.);
    }`,`varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);}`,u,8000);
  const rows=instanced(scene,trellis(),`
    varying vec3 shade;
    void main(){
      float along=position.x;
      vec2 p=mix(a.xy,a.zw,along);
      float raised=position.z*b.w;
      vec2 n=normalize(vec2(a.y-a.w,a.z-a.x));
      p+=n*(position.y*(b.w>.6?.83:.54)+raised*sin(clock*1.6+p.x*.41)*.033);
      float ground=floorAt(p,mix(b.x,b.y,along));
      gl_Position=projectionMatrix*vec4(p,ground+raised+.07,1.);
      shade=mix(vec3(.42,.54,.15),vec3(.12,.40,.14),step(.6,b.w))*b.z;
      shade+=vec3(.19,.22,.064)*position.z+.055*position.y+.067*sin(along*39.6+b.z*39.);
    }`,`varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);}`,u,4000);
  const vinesNear=instanced(scene,vines(),`
    attribute vec3 hue;varying vec3 shade;
    void main(){
      vec2 d=a.zw-a.xy;
      vec2 p=a.xy+d*position.x+normalize(vec2(-d.y,d.x))*position.y;
      float ground=floorAt(p,mix(b.x,b.y,position.x));
      float sway=.035*smoothstep(.84,1.9,position.z)*sin(clock*1.5+p.x*.48);
      shade=hue*b.z;
      gl_Position=projectionMatrix*vec4(p+vec2(sway,0.),ground+position.z,1.);
    }`,`varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);}`,u,280);
  // Interpolate the exact loaded terrain along each OSM river reach.
  const flow=instanced(scene,strip(9),`
    varying vec2 uvFlow;
    void main(){
      vec2 d=a.zw-a.xy;
      vec2 p=mix(a.xy,a.zw,position.x)+normalize(vec2(-d.y,d.x))*b.z*position.y;
      float ground=floorAt(p,mix(b.x,b.y,position.x));
      gl_Position=projectionMatrix*vec4(p,ground+.25,1.);
      uvFlow=vec2(position.x*length(d)+b.w,position.y);
    }`,`uniform float clock;varying vec2 uvFlow;
      void main(){
        float y=uvFlow.y;
        float x=uvFlow.x-clock*3.65;
        float d=sin(x*.45+y*2.8+sin(.9*y+clock*.74))+sin(x*1.71+y*12.3)*.46;
        float foam=smoothstep(.53,1.4,d);
        vec3 col=mix(vec3(.042,.62,.64),vec3(.79,1.,.95),foam);
        gl_FragColor=vec4(col,(.53+.44*foam)*(1.-smoothstep(.76,1.,abs(y))));
      }`,u,4400,true);
  const water=instanced(scene,tile(2),`
    varying vec2 reach;
    varying float wet;
    void main(){
      vec2 offset=position.xy*2.-1.;
      vec2 p=a.xy+offset*8.;
      float key=(offset.y+1.)*3.+offset.x+1.;
      wet=mod(floor(a.w/exp2(key)),2.);
      reach=p;
      gl_Position=projectionMatrix*vec4(p,floorAt(p,a.z)+.15,1.);
    }`,`uniform float clock;varying vec2 reach;varying float wet;
    void main(){
      vec2 p=reach;
      // Channels descend from the Caucasus towards the Alazani.
      float d=p.y-clock*3.45;
      float s=p.x+.14*d+.55*sin(.17*d+.35*p.x)+1.7*cos(p.y*.11+sin(p.x*.23));
      float eddy=sin(1.52*s+.6*sin(d*.62))+.68*sin(s*3.62-.49*d)+.5*cos(.92*d+2.62*s);
      float foam=smoothstep(1.32,2.16,eddy)*(.52+.48*sin(s*.76+d*.94));
      vec3 col=mix(vec3(.087,.477,.48)+eddy*.048,vec3(.7,.96,.92),foam);
      gl_FragColor=vec4(col,smoothstep(.5,.99,wet)*(.24+.64*foam));
    }`,u,6500,true);
  let last=null,near=[],buckets;
  const CELL=640,key=(x,y)=>Math.floor(x/CELL)+Math.floor(y/CELL)*256;
  function index(data){
    buckets=new Map();
    function put(x,y,type,entry){
      const k=key(x,y);
      if(!buckets.has(k))buckets.set(k,{rivers:[],fields:[],streams:[]});
      buckets.get(k)[type].push(entry);
    }
    for(const type of ['rivers','fields'])for(const row of data.valley[type])put(row[0],row[1],type,row);
    for(const [x,y,a,b,start,big] of data.valley.streams){
      const length=Math.hypot(a-x,b-y),n=Math.ceil(length/60);
      for(let i=0;i<n;i++){
        const u=x+(a-x)*i/n,v=y+(b-y)*i/n;
        const k=habitatAt(data,u+(a-x)/(2*n),v+(b-y)/(2*n));
        if(k===10||k===7)continue;
        put(u,v,'streams',[u,v,u+(a-x)/n,v+(b-y)/n,start+length*i/n,big]);
      }
    }
  }
  let built=false;
  function focus(data,cx,cy,z){
    const fallback=(x,y)=>heightAt(data,x,y)*area.exaggeration;
    const radius=z>=16?2:z>=14?4:z>=13?7:z>=12?11:15;
    const a=Math.floor(cx/CELL),b=Math.floor(cy/CELL),px=Math.floor(cx/128),py=Math.floor(cy/128);
    const next=[a,b,radius,z>=14,z>=13,z>=16?px:null,z>=16?py:null].join('/');
    if(next===last)return;
    last=next;near=[];water.reset();flow.reset();rows.reset();vinesNear.reset();
    // Static homes are retained in one batch while moving at every zoom.
    if(!built){
      for(const [x,y,w,h,r] of data.valley.houses)
        homes.add(x,y,w,h,Math.cos(r),Math.sin(r),fallback(x,y),.83+Math.abs((x+y)%23)*.012);
      homes.flush();built=true;
    }
    for(let r=0;r<=radius;r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
      const patch=buckets.get((b+j)*256+a+i);
      if(!patch)continue;
      if(z>=13)for(const [x,y,mask] of patch.rivers)
        water.add(x,y,fallback(x,y),mask,0,0,0,0);
      for(const [x,y,X,Y,d,big] of patch.streams)
        flow.add(x,y,X,Y,fallback(x,y),fallback(X,Y),big?2.05:1.31,d);
      if(z<13||r>2)continue;
      for(const field of patch.fields){
        const [x,y,w,h,angle,vine,id]=field;
        if(id%3===1)near.push(field);
        if(z<14)continue;
        const c=Math.cos(angle),s=Math.sin(angle);
        const lush=vine&&z>=16&&Math.hypot(x-(px+.5)*128,y-(py+.5)*128)<305;
        const batch=lush?vinesNear:rows;
        for(let v=-h+2;v<h-1;v+=vine?3.45:3.1){
          if(vine&&Math.abs(v)<2.7)continue;
          const u=x-s*v,l=y+c*v;
          batch.add(u-c*w,l-s*w,u+c*w,l+s*w,fallback(u-c*w,l-s*w),fallback(u+c*w,l+s*w),
            .85+(id%14)*.023,vine?1.44:.48);
        }
      }
    }
    rows.flush();vinesNear.flush();flow.flush();water.flush();
  }
  return {
    render(renderer,camera,t){
      if(!area.world?.valley)return;
      const data=area.world,z=map.getZoom();
      if(!buckets)index(data);
      const [x,y]=area.local(map.getCenter());
      focus(data,x,y,z);
      clock.value=t;
      fleet(near,t,area);
      renderer.render(scene,camera);
    },
    dispose(){for(const m of scene.children){m.geometry.dispose();m.material.dispose();m.dispose?.()}}
  };
}

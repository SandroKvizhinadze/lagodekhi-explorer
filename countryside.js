import {Scene,Mesh,Float32BufferAttribute,InstancedBufferGeometry,
  InstancedBufferAttribute,ShaderMaterial,DoubleSide,Color,BoxGeometry,CylinderGeometry,
  InstancedMesh,MeshBasicMaterial,Object3D,DynamicDrawUsage,Box3,Frustum,Vector3} from './vendor/three.module.min.js';
import {heightAt,habitatAt} from './world-data.js?v=41';
import {surfaceShader} from './surface.js?v=59';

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

// Helper for sculpted individual 3D plants along a normalized row x in [0,1],
// y in real metres across the row, and z in real metres above ground.
function plantBuilder(){
  const vertices=[],colors=[];
  function tri(a,b,c,rgb,gain=1){
    vertices.push(...a,...b,...c);
    for(let i=0;i<3;i++)colors.push(rgb[0]*gain,rgb[1]*gain,rgb[2]*gain);
  }
  function quad(a,b,c,d,rgb,gain=1){tri(a,b,c,rgb,gain);tri(a,c,d,rgb,gain*.93)}
  function crown(cx,cy,zBot,zMid,zTop,rx,ry,n,colTop,colBot,rot=0){
    const ring=[];
    for(let k=0;k<n;k++){
      const a=rot+k*Math.PI*2/n;
      const jit=.88+.2*Math.sin(k*2.7+cx*31);
      ring.push([cx+Math.cos(a)*rx*jit,cy+Math.sin(a)*ry*jit,zMid]);
    }
    const top=[cx,cy,zTop],bot=[cx,cy,zBot];
    for(let k=0;k<n;k++){
      const p=ring[k],q=ring[(k+1)%n];
      const shade=.88+.18*Math.sin(k*1.7+rot);
      tri(p,q,top,colTop,shade);
      tri(q,p,bot,colBot,shade*.85);
    }
  }
  return {vertices,colors,tri,quad,crown};
}

// A pair of angled cordons, sunlit leafy crowns, end posts and fruit (close hero vineyards).
function vines(){
  const b=plantBuilder();
  const oak=[.50,.34,.19],plum=[.40,.17,.48];
  for(let j=0;j<=12;j++){
    const f=j/12;
    for(const sign of [-1,1]){
      const x=f+sign*.0012;
      b.quad([x,-.09,0],[x,.09,0],[x,.09,1.85],[x,-.09,1.85],oak,sign>0?.86:1.12);
      b.quad([f-.0012,sign*.09,0],[f+.0012,sign*.09,0],[f+.0012,sign*.09,1.85],[f-.0012,sign*.09,1.85],oak);
    }
    if(j<12)b.quad([f,0,.78],[f+1/12,0,.78],[f+1/12,0,.89],[f,0,.89],oak,.82);
  }
  for(let j=0;j<38;j++){
    const f=(j+.5)/38,cy=.14*Math.sin(j*4.73);
    const g=.9+.12*Math.sin(j*.72),ry=.52+.12*Math.sin(1.32*j);
    b.crown(f,cy,.48,1.08,1.62+Math.sin(j*7.7)*.18,.012,ry,5,[.31,.53,.16],[.17,.35,.13],j*.9);
    const s=j%2?1:-1;
    b.tri([f-.003,s*.48,.96],[f+.003,s*.50,.92],[f,s*.38,.52],plum,g);
    b.tri([f-.003,s*.48,.96],[f,s*.56,.80],[f,s*.38,.52],plum,g*1.3);
  }
  return {vertices:b.vertices,colors:b.colors};
}

// Type 0: Vineyard row — wooden trellis posts + discrete bushy grapevine foliage clumps (no walls!)
function vineRowMesh(){
  const b=plantBuilder();
  const oak=[.49,.34,.20],leafTop=[.30,.52,.17],leafBot=[.17,.34,.13],grape=[.41,.17,.47];
  const posts=7;
  for(let i=0;i<=posts;i++){
    const x=i/posts;
    b.quad([x-.002,-.06,0],[x+.002,-.06,0],[x+.002,-.06,1.52],[x-.002,-.06,1.52],oak,1.05);
    b.quad([x,.06,0],[x,-.06,0],[x,-.06,1.52],[x,.06,1.52],oak,.85);
  }
  // Discrete irregular vine foliage bushes spaced along the wire
  const bushes=20;
  for(let i=0;i<bushes;i++){
    const f=(i+.5)/bushes;
    const cy=.11*Math.sin(i*3.7);
    const h=1.34+.24*Math.sin(i*2.3);
    const r=.44+.11*Math.cos(i*1.9);
    b.crown(f,cy,.46,.96,h,.016,r,5,leafTop,leafBot,i*1.1);
    if(i%2===0){
      const s=i%4===0?1:-1;
      b.tri([f-.004,cy+s*.36,.86],[f+.004,cy+s*.38,.82],[f,cy+s*.28,.48],grape,1.15);
    }
  }
  return {vertices:b.vertices,colors:b.colors};
}

// Type 1: Golden Wheat — organic scattered sheaves & nodding grain tufts blending naturally (no walls!)
function wheatRowMesh(){
  const b=plantBuilder();
  const stalk=[.64,.53,.24],ear=[.84,.72,.38],earHi=[.90,.80,.48];
  const tufts=38;
  for(let i=0;i<tufts;i++){
    const f=(i+.3+.4*Math.abs(Math.sin(i*7.13)))/tufts;
    const cy=((Math.sin(i*12.9898)*43758.5453)%1);
    const y=(cy-Math.floor(cy)-.5)*2.55;
    const h=.68+.26*Math.abs(Math.sin(i*3.91));
    // 3 fanned slender wheat blades/ears per tuft
    for(let k=0;k<3;k++){
      const ang=i*1.7+k*2.09;
      const leanY=Math.sin(ang)*.34,leanX=Math.cos(ang)*.008;
      const w=.12;
      const c=k===0?earHi:ear;
      b.tri([f-.002,y-w,0],[f+.002,y+w,0],[f+leanX,y+leanY,h],k===2?stalk:c,.92+.14*(k%2));
      b.tri([f-.004,y,0],[f+.004,y,0],[f+leanX*.8,y+leanY*.8,h*.94],c,.88);
    }
  }
  return {vertices:b.vertices,colors:b.colors};
}

// Type 2: Corn / Maize — discrete individual stalks with arching broad leaves & golden tassels!
function cornRowMesh(){
  const b=plantBuilder();
  const stem=[.28,.46,.16],leaf=[.36,.58,.19],leafHi=[.47,.68,.24],tassel=[.80,.70,.38];
  const plants=22;
  for(let i=0;i<plants;i++){
    const f=(i+.5)/plants;
    const cy=.14*Math.sin(i*5.3);
    const h=1.55+.36*Math.abs(Math.sin(i*2.71));
    // Slender vertical stalk
    b.tri([f-.0025,cy-.08,0],[f+.0025,cy+.08,0],[f,cy,h],stem,.95);
    b.tri([f-.0025,cy+.08,0],[f+.0025,cy-.08,0],[f,cy,h],stem,.85);
    // 3 arching broad maize leaves radiating outward
    for(let k=0;k<3;k++){
      const ang=i*1.3+k*2.094;
      const ly=Math.sin(ang)*(.52+.12*(k%2)),lx=Math.cos(ang)*.012;
      const z0=.45+k*.32,zPeak=z0+.38,zTip=z0+.14;
      const col=k===1?leafHi:leaf;
      b.tri([f,cy,z0],[f+lx*.45,cy+ly*.45,zPeak],[f+lx,cy+ly,zTip],col,.95+.1*(k%2));
      b.tri([f,cy,z0+.14],[f+lx*.45,cy+ly*.45,zPeak+.04],[f+lx,cy+ly,zTip],col,.84);
    }
    // Pale golden corn tassel at top
    b.tri([f-.003,cy-.09,h-.14],[f+.003,cy+.09,h-.14],[f,cy,h+.18],tassel,1.05);
  }
  return {vertices:b.vertices,colors:b.colors};
}

// Type 3: Cabbages / Vegetables — discrete round low blue-green cabbage heads with outer rosette leaves!
function cabbageRowMesh(){
  const b=plantBuilder();
  const outer=[.24,.47,.37],outerHi=[.32,.56,.44],head=[.47,.68,.52],headBot=[.27,.49,.39];
  const plants=20;
  for(let i=0;i<plants;i++){
    const f=(i+.5)/plants;
    const cy=.10*Math.sin(i*6.1);
    const sc=.86+.26*Math.abs(Math.sin(i*3.3));
    // 4 spreading waxy outer basal leaves hugging the soil
    for(let k=0;k<4;k++){
      const a=i*.8+k*Math.PI*.5;
      const ry=Math.sin(a)*.46*sc,rx=Math.cos(a)*.011*sc;
      const sy=Math.cos(a)*.17*sc,sx=-Math.sin(a)*.004*sc;
      b.tri([f-sx,cy-sy,.04],[f+sx,cy+sy,.04],[f+rx,cy+ry,.17*sc],k%2?outerHi:outer,.95);
    }
    // Compact rounded pale-jade cabbage head in center
    b.crown(f,cy,.03,.24*sc,.44*sc,.0075*sc,.27*sc,6,head,headBot,i*.7);
  }
  return {vertices:b.vertices,colors:b.colors};
}

// Type 4: Sunflowers — tall individual green stems, side leaves, and sun-facing golden flower heads!
function sunflowerRowMesh(){
  const b=plantBuilder();
  const stem=[.27,.46,.16],leaf=[.34,.55,.19],petal=[.90,.72,.16],center=[.28,.17,.09];
  const plants=18;
  for(let i=0;i<plants;i++){
    const f=(i+.5)/plants;
    const cy=.13*Math.sin(i*4.1);
    const h=1.28+.32*Math.abs(Math.sin(i*2.9));
    // Stem
    b.tri([f-.002,cy-.07,0],[f+.002,cy+.07,0],[f,cy,h],stem,.92);
    // 2 opposing broad side leaves
    b.tri([f,cy,.52],[f,cy+.42,.74],[f,cy+.28,.48],leaf,1.02);
    b.tri([f,cy,.64],[f,cy-.42,.84],[f,cy-.28,.58],leaf,.88);
    // Sun-facing tilted golden flower head + dark brown seed disk
    const rY=.28,rX=.0065,hz=h-.02;
    b.crown(f,cy,hz-.16,hz,hz+.19,rX,rY,6,petal,petal,i*.5);
    b.tri([f-rX*.45,cy-rY*.45,hz+.05],[f+rX*.45,cy-rY*.45,hz+.05],[f,cy+rY*.55,hz+.21],center,1.05);
  }
  return {vertices:b.vertices,colors:b.colors};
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
function instanced(scene,base,vertex,fragment,uniforms,capacity,transparent=false){
  const geometry=new InstancedBufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(base.vertices,3));
  if(base.colors)geometry.setAttribute('hue',new Float32BufferAttribute(base.colors,3));
  const a=new InstancedBufferAttribute(new Float32Array(capacity*4),4);
  const b=new InstancedBufferAttribute(new Float32Array(capacity*4),4);
  geometry.setAttribute('a',a);geometry.setAttribute('b',b);
  const mesh=new Mesh(geometry,new ShaderMaterial({uniforms,transparent,depthWrite:!transparent,side:DoubleSide,forceSinglePass:true,
    vertexShader:surfaceShader+'\nattribute vec4 a,b;uniform float clock;\n'+vertex,fragmentShader:fragment}));
  geometry.instanceCount=0;mesh.visible=false;mesh.frustumCulled=false;scene.add(mesh);
  let n=0;
  return {
    mesh,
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
    if(!near.length){
      if(bodies.visible||wheels.visible){bodies.visible=wheels.visible=false;bodies.count=wheels.count=0}
      return;
    }
    wheels.count=bodies.count=0;
    for(const [x,y,w,h,a,vine,id] of near){
      if(bodies.count>=470)break;
      const f=(t*(1.4+id%8*.16)/(w*2-14)+id*.113)%2,turn=f>1;
      const u=((turn?2-f:f)*2-1)*(w-7);
      const v=vine?0:(id%3-1)*h*.48;
      const X=x+Math.cos(a)*u-Math.sin(a)*v,Y=y+Math.sin(a)*u+Math.cos(a)*v;
      const gz=area.world?heightAt(area.world,X,Y)*area.exaggeration:area.elevation(X,Y);
      draw(X,Y,gz+.06,a+(turn?Math.PI:0),t,id);
    }
    for(const m of [wheels,bodies]){
      m.visible=!!m.count;
      if(m.count){
        m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,m.count*16);m.instanceMatrix.needsUpdate=true;
        m.instanceColor.clearUpdateRanges();m.instanceColor.addUpdateRange(0,m.count*3);m.instanceColor.needsUpdate=true;
      }
    }
  };
}
export function countryside(map,area,surface){
  const scene=new Scene(),fleet=tractorFleet(scene),clock={value:0},zoom={value:10},lens={value:1024},u={...surface.uniforms,clock,zoom,lens};
  const homes=instanced(scene,cottage(),`
    uniform float zoom;
    attribute vec3 hue;varying vec3 shade;
    void main(){
      vec4 c=projectionMatrix*vec4(a.xy,b.z,1.);
      if(c.w<=0.||abs(c.x)>c.w*1.12||abs(c.y)>c.w*1.15){gl_Position=vec4(2.,2.,2.,1.);shade=vec3(0.);return;}
      vec2 offset=mat2(b.x,b.y,-b.y,b.x)*(position.xy*a.zw);
      shade=hue*b.w;
      if(hue.r>hue.g*1.75&&b.w<.92)shade=vec3(.3,.4,.47)*hue.r;
      float g=zoom>=13.8?floorAt(a.xy,b.z):b.z;
      gl_Position=projectionMatrix*vec4(a.xy+offset,g+position.z,1.);
    }`,`varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);}`,u,8000);

  // Shared GPU-culled individual-plant vertex shader for all 5 sculpted crop types.
  // Modern optimization: culls sub-pixel far rows (ppm < 0.35 px/m) BEFORE any terrain lookup,
  // and computes floorAt() only when close (ppm >= 0.85 px/m) with smooth linear slope interpolation.
  const cropVertex=(swayAmp)=>`
    uniform float lens;
    attribute vec3 hue;varying vec3 shade;
    void main(){
      vec2 mid=(a.xy+a.zw)*.5;
      float midZ=(b.x+b.y)*.5;
      vec4 clip=projectionMatrix*vec4(mid,midZ,1.);
      float ppm=lens/max(clip.w,.00001);
      if(clip.w<=0.||ppm<.35||abs(clip.x)>clip.w*1.24||abs(clip.y)>clip.w*1.24){
        gl_Position=vec4(2.,2.,2.,1.);shade=vec3(0.);return;
      }
      vec2 d=a.zw-a.xy;
      vec2 n=normalize(vec2(-d.y,d.x));
      vec2 p=a.xy+d*position.x+n*position.y;
      float baseZ=mix(b.x,b.y,position.x);
      float ground=ppm>=.85?floorAt(mid,midZ)+(baseZ-midZ):baseZ;
      float sway=${swayAmp}*smoothstep(.12,1.45,position.z)*sin(clock*1.9+p.x*.28+p.y*.22+b.w);
      p+=n*sway;
      shade=hue*b.z;
      gl_Position=projectionMatrix*vec4(p,ground+position.z+.03,1.);
    }`;
  const cropFrag=`varying vec3 shade;void main(){gl_FragColor=vec4(shade,1.);}`;
  const vineRows=instanced(scene,vineRowMesh(),cropVertex('.035'),cropFrag,u,3800);
  const wheatRows=instanced(scene,wheatRowMesh(),cropVertex('.085'),cropFrag,u,2600);
  const cornRows=instanced(scene,cornRowMesh(),cropVertex('.055'),cropFrag,u,2600);
  const cabbageRows=instanced(scene,cabbageRowMesh(),cropVertex('.008'),cropFrag,u,2600);
  const sunflowerRows=instanced(scene,sunflowerRowMesh(),cropVertex('.042'),cropFrag,u,2600);
  const cropBatches=[vineRows,wheatRows,cornRows,cabbageRows,sunflowerRows];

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
    uniform float zoom;
    varying vec2 uvFlow;
    void main(){
      vec2 d=a.zw-a.xy;
      vec2 p=mix(a.xy,a.zw,position.x)+normalize(vec2(-d.y,d.x))*abs(b.z)*position.y;
      float base=mix(b.x,b.y,position.x);
      float ground=(b.z>0.&&zoom>=13.8)?floorAt(p,base):base;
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
  let last=null,near=[],buckets,homeCells=null,lastHomeKey=null,homeMat=new Float64Array(16),hasHomeMat=false;
  const homeFrustum=new Frustum(),liveCull=typeof map.getBounds==='function';
  const CELL=640,key=(x,y)=>Math.floor(x/CELL)+Math.floor(y/CELL)*256;
  function index(data){
    buckets=new Map();
    const ex=area.exaggeration;
    function put(x,y,type,entry){
      const k=key(x,y);
      if(!buckets.has(k))buckets.set(k,{rivers:[],fields:[],streams:[]});
      buckets.get(k)[type].push(entry);
    }
    function sampleH(x,y){
      const {left,top,cols,rows}=data;
      if(x<left||y<top||x>=left+cols*192-24||y>=top+rows*192-24)return NaN;
      return heightAt(data,x,y);
    }
    // Gently pull canyon-wall river vertices into the true DEM valley thalweg
    function thalweg(x,y){
      if(Math.hypot(x,y)<160)return [x,y];
      let bx=x,by=y,bh=sampleH(x,y);
      if(!Number.isFinite(bh))return [x,y];
      for(const step of [12,8]){
        let nx=bx,ny=by,nh=bh;
        for(const [dx,dy] of [[step,0],[-step,0],[0,step],[0,-step],[step*.7,step*.7],[-step*.7,step*.7],[step*.7,-step*.7],[-step*.7,-step*.7]]){
          const h=sampleH(bx+dx,by+dy);
          if(Number.isFinite(h)&&h<nh-1.2){nh=h;nx=bx+dx;ny=by+dy}
        }
        if(nh>=bh-1.2)break;
        bx=nx;by=ny;bh=nh;
      }
      return [bx,by];
    }
    const inside=(x,y)=>{if(!area.inside||!area.coords)return true;const p=area.coords(x,y);return area.inside(p.lng,p.lat)};
    for(const type of ['rivers','fields'])for(const row of data.valley[type]){
      if(type==='rivers'&&!inside(row[0],row[1]))continue;
      put(row[0],row[1],type,row);
    }

    // Group raw OSM stream segments into connected chains so flow ALWAYS goes strictly downhill.
    const chains=[];
    let cur=null;
    for(const seg of data.valley.streams){
      const [x,y,a,b,,big]=seg;
      if(cur&&cur.big===big&&Math.hypot(cur.pts.at(-1)[0]-x,cur.pts.at(-1)[1]-y)<2.5){
        cur.pts.push([a,b]);
      }else{
        cur={big,pts:[[x,y],[a,b]]};
        chains.push(cur);
      }
    }
    const addSpan=(x1,y1,z1,x2,y2,z2,dist,big,pinned=false)=>{
      const length=Math.hypot(x2-x1,y2-y1);
      if(length<.5)return dist;
      const n=Math.max(1,Math.ceil(length/55));
      for(let i=0;i<n;i++){
        const f0=i/n,f1=(i+1)/n;
        const u0=x1+(x2-x1)*f0,v0=y1+(y2-y1)*f0;
        const u1=x1+(x2-x1)*f1,v1=y1+(y2-y1)*f1;
        const mu=(u0+u1)*.5,mv=(v0+v1)*.5;
        if(!pinned){
          if(!inside(mu,mv))continue;
          const k=habitatAt(data,mu,mv);
          if(k===10||k===7)continue;
          // Exclude any OSM stream passing directly underneath the Ninoskhevi waterfall cliff or inside its pool
          if(Math.hypot(mu-12,mv+16)<34&&Math.hypot(mu,mv)<42)continue;
        }
        put(u0,v0,'streams',[u0,v0,u1,v1,dist+length*f0,big,(z1+(z2-z1)*f0)*ex,(z1+(z2-z1)*f1)*ex,pinned]);
      }
      return dist+length;
    };
    for(const chain of chains){
      const pts=chain.pts.map(([x,y])=>thalweg(x,y));
      const rawZ=pts.map(([x,y])=>sampleH(x,y));
      // Reverse entire chain if head is lower than tail (upstream-digitized OSM river)
      const zHead=rawZ[0],zTail=rawZ.at(-1);
      if(Number.isFinite(zHead)&&Number.isFinite(zTail)&&zHead<zTail-.2){
        pts.reverse();rawZ.reverse();
      }else if(pts.length===2&&Number.isFinite(zHead)&&Number.isFinite(zTail)&&zHead<zTail){
        pts.reverse();rawZ.reverse();
      }
      // Enforce strict monotonic non-increasing downhill elevation along every river
      const zs=rawZ.slice();
      for(let i=1;i<zs.length;i++){
        if(Number.isFinite(zs[i])&&Number.isFinite(zs[i-1])&&zs[i]>zs[i-1])zs[i]=zs[i-1];
      }
      let dist=0;
      for(let i=1;i<pts.length;i++){
        const [x1,y1]=pts[i-1],[x2,y2]=pts[i];
        const z1=Number.isFinite(zs[i-1])?zs[i-1]:heightAt(data,x1,y1);
        const z2=Number.isFinite(zs[i])?zs[i]:heightAt(data,x2,y2);
        dist=addSpan(x1,y1,z1,x2,y2,z2,dist,chain.big,false);
      }
    }
    // Ground-hugging pool outlet joining Ninoskhevi waterfall plunge pool to the downstream channel
    addSpan(-10.1,17.4,heightAt(data,-10.1,17.4),-20,22,heightAt(data,-20,22),0,1,false);
  }
  let built=false,lastFocusAt=0,la=1e9,lb=1e9,lr=-1,lm=0,lpx=1e9,lpy=1e9;
  const ringOffsets=[];
  for(let r=0;r<=15;r++){
    const ring=[];
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++)if(Math.max(Math.abs(i),Math.abs(j))===r)ring.push([i,j]);
    ringOffsets.push(ring);
  }
  function focus(data,cx,cy,z){
    const fallback=(x,y)=>heightAt(data,x,y)*area.exaggeration;
    const radius=z>=16?2:z>=14?4:z>=13?6:z>=12?7:10;
    const a=Math.floor(cx/CELL),b=Math.floor(cy/CELL);
    const mask=(z>=12?1:0)|(z>=12.5?2:0)|(z>=14?4:0)|(z>=16?8:0);
    const px=z>=16?Math.floor(cx/128):0,py=z>=16?Math.floor(cy/128):0;
    if(a===la&&b===lb&&radius===lr&&mask===lm&&px===lpx&&py===lpy)return;
    const now=performance.now();
    if(built&&(map.isEasing?.()||(map.isMoving?.()&&z>=13&&now-lastFocusAt<120)))return;
    lastFocusAt=now;
    la=a;lb=b;lr=radius;lm=mask;lpx=px;lpy=py;
    near=[];water.reset();flow.reset();vinesNear.reset();
    for(const cb of cropBatches)cb.reset();
    // Static homes are retained in one batch in tests, or frustum-culled by 640m cells in live Chrome.
    if(!built){
      if(liveCull){
        homeCells=new Map();
        for(const row of data.valley.houses){
          const [x,y]=row;
          const k=key(x,y);
          let c=homeCells.get(k);
          if(!c){c={items:[],box:new Box3(new Vector3(Infinity,Infinity,Infinity),new Vector3(-Infinity,-Infinity,-Infinity))};homeCells.set(k,c)}
          c.items.push(row);
          const gz=fallback(x,y);
          if(x-20<c.box.min.x)c.box.min.x=x-20;if(y-20<c.box.min.y)c.box.min.y=y-20;if(gz-8<c.box.min.z)c.box.min.z=gz-8;
          if(x+20>c.box.max.x)c.box.max.x=x+20;if(y+20>c.box.max.y)c.box.max.y=y+20;if(gz+12>c.box.max.z)c.box.max.z=gz+12;
        }
        homeCells=[...homeCells.values()];
      }else{
        for(const [x,y,w,h,r] of data.valley.houses)
          homes.add(x,y,w,h,Math.cos(r),Math.sin(r),fallback(x,y),.83+Math.abs((x+y)%23)*.012);
        homes.flush();
      }
      built=true;
    }
    if(z>=12)for(let r=0;r<=radius;r++)for(const [i,j] of ringOffsets[r]){
      const patch=buckets.get((b+j)*256+a+i);
      if(!patch)continue;
      if(z>=12.5)for(const [x,y,mask] of patch.rivers)
        water.add(x,y,fallback(x,y),mask,0,0,0,0);
      for(const [x,y,X,Y,d,big,z1,z2,pinned] of patch.streams)
        flow.add(x,y,X,Y,z1,z2,(pinned?-1:1)*(big?2.05:1.31),d);
      if(z<13||r>2)continue;
      for(const field of patch.fields){
        const [x,y,w,h,angle,vine,id]=field;
        if(id%2===1)near.push(field);
        if(z<14.2||r>1)continue;
        const c=Math.cos(angle),s=Math.sin(angle);
        const lush=vine&&z>=16&&Math.hypot(x-(px+.5)*128,y-(py+.5)*128)<280;
        // Distinct sculpted 3D individual-plant crops: 0=vineyard, 1=wheat, 2=corn, 3=cabbage, 4=sunflower
        const ctype=vine?0:(1+(id%4));
        const batch=lush?vinesNear:cropBatches[ctype];
        const step=vine?3.5:ctype===1?2.55:ctype===3?2.35:3.1;
        const tint=.88+(id%12)*.018;
        for(let v=-h+2;v<h-1.5;v+=step){
          if(vine&&Math.abs(v)<2.7)continue;
          const u0=x-s*v,l0=y+c*v;
          const x0=u0-c*w,y0=l0-s*w,x1=u0+c*w,y1=l0+s*w;
          if(lush){
            batch.add(x0,y0,x1,y1,fallback(x0,y0),fallback(x1,y1),tint,1.44);
          }else{
            // Split ~100m field rows into 2 realistic ~50m segments so individual plants stay crisply spaced
            const xm=(x0+x1)*.5,ym=(y0+y1)*.5;
            const z0=fallback(x0,y0),zm=fallback(xm,ym),z1=fallback(x1,y1);
            const ph=(id*.7+v*.3)%6.28;
            batch.add(x0,y0,xm,ym,z0,zm,tint,ph);
            batch.add(xm,ym,x1,y1,zm,z1,tint,ph+1.9);
          }
        }
      }
    }
    for(const cb of cropBatches)cb.flush();
    vinesNear.flush();flow.flush();water.flush();
  }
  return {
    render(renderer,camera,t,camMoved=true){
      if(!area.world?.valley)return;
      const data=area.world,z=map.getZoom();
      if(!buckets)index(data);
      if(camMoved||!built){
        const [x,y]=area.local(map.getCenter());
        focus(data,x,y,z);
      }
      zoom.value=z;
      const pe=camera.projectionMatrix.elements;
      if(camMoved||!hasHomeMat)lens.value=(renderer.domElement?.clientWidth||1024)*.5*Math.hypot(pe[0],pe[4],pe[8]);
      if(liveCull&&homeCells&&z>=11.15){
        if(camMoved||!hasHomeMat){
          for(let i=0;i<16;i++)homeMat[i]=pe[i];
          hasHomeMat=true;
          homeFrustum.setFromProjectionMatrix(camera.projectionMatrix);
          let hKey='';const vis=[];
          const fb=(x,y)=>heightAt(data,x,y)*area.exaggeration;
          for(let i=0;i<homeCells.length;i++)if(homeFrustum.intersectsBox(homeCells[i].box)){vis.push(homeCells[i]);hKey+=i+','}
          if(hKey!==lastHomeKey){
            lastHomeKey=hKey;homes.reset();
            for(let c=0;c<vis.length;c++){
              const list=vis[c].items;
              for(let j=0;j<list.length;j++){
                const [x,y,w,h,r]=list[j];
                homes.add(x,y,w,h,Math.cos(r),Math.sin(r),fb(x,y),.83+Math.abs((x+y)%23)*.012);
              }
            }
            homes.flush();
          }
        }
        homes.mesh.visible=homes.mesh.geometry.instanceCount>0;
      }else{
        homes.mesh.visible=built&&z>=11.15&&!liveCull;
      }
      clock.value=t;
      fleet(near,t,area);
      const kids=scene.children;
      for(let i=0;i<kids.length;i++)if(kids[i].visible){renderer.render(scene,camera);break}
    },
    dispose(){for(const m of scene.children){m.geometry.dispose();m.material.dispose();m.dispose?.()}}
  };
}

import {BufferGeometry,Float32BufferAttribute,Color,Vector3,Matrix4,MeshBasicMaterial,
  ShaderMaterial,DoubleSide,Mesh,Group,InstancedMesh,Points} from './vendor/three.module.min.js';

// Coordinates are local metres (east, up, south). Triangles are batched by
// material, with per-facet light baked once instead of five shadow maps.
const TAU=Math.PI*2,cos=Math.cos,sin=Math.sin;
const mix=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
const vec=p=>new Vector3(...p);
const plane=(x,y,z,w,d,t)=>[x+w*cos(t),y,z+d*sin(t)];
const palette=new Map();
function ink(c){
  if(!palette.has(c))palette.set(c,new Color(c));
  return palette.get(c);
}
class Batch {
  p=[];rgb=[];
  tri(a,b,c,tint,light=1){
    this.p.push(...a,...b,...c);
    const n=vec(b).sub(vec(a)).cross(vec(c).sub(vec(a))).normalize();
    if(n.y<0)n.negate();
    const f=light*(.70+.26*n.y+.23*n.x-.14*n.z);
    const {r,g,b:blue}=ink(tint);
    for(let i=0;i<3;i++)this.rgb.push(r*f,g*f,blue*f);
  }
  quad(a,b,c,d,t,l=1){
    this.tri(a,b,c,t,l);this.tri(a,c,d,t,l);
  }
  strip(a,b,c,l=1){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      this.quad(a[i],a[j],b[j],b[i],c,l);
    }
  }
  disk(p,ring,c,l=1){
    ring.forEach((a,i)=>this.tri(p,a,ring[(i+1)%ring.length],c,l));
  }
  beam(p,q,r,c,sides=7,tip=r){
    const dir=vec(q).sub(vec(p)).normalize();
    const a=dir.clone().cross(Math.abs(dir.y)>.9?new Vector3(1,0,0):new Vector3(0,1,0)).normalize();
    const b=dir.clone().cross(a);
    const rim=(point,size)=>Array.from({length:sides},(_,i)=>{
      const t=TAU*i/sides;
      return vec(point).addScaledVector(a,cos(t)*size).addScaledVector(b,sin(t)*size).toArray();
    });
    const x=rim(p,r),y=rim(q,tip);
    this.strip(x,y,c);this.disk(p,x,c,1.15);this.disk(q,y,c,1.15);
  }
  geometry(){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new Float32BufferAttribute(this.rgb,3));
    g.computeBoundingSphere();
    return g;
  }
}
function ring(n,fn){return Array.from({length:n},(_,i)=>fn(i*TAU/n,i))}
function randomStream(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
function boulder(b,rng,x,y,z,w,h,d,color,cap=null,n=7){
  const phase=rng()*6.28;
  const points=ring(n,t=>[cos(t+phase)*(.79+rng()*.36),sin(t+phase)*(.82+rng()*.32)]);
  const tier=(f,k,offset)=>points.map(([a,j])=>[x+(a*f+offset)*w,y+h*(k+rng()*.13),z+j*d*f]);
  const bottom=tier(.72,-.34,0),mid=tier(1,.24,0),top=tier(.6,.76,.075);
  b.strip(bottom,mid,color,.68);b.strip(mid,top,color);
  b.disk([x+.1*w,y+h,z-.14*d],top,cap||color,1.12);
}
function lawn(b,rng,w,d,c,low){
  const edge=ring(36,t=>{
    const f=.96+.05*sin(3*t)+.04*cos(7*t)+rng()*.05;
    return plane(0,-.22-rng()*.21,0,w*f,d*f,t);
  });
  const inner=edge.map(([x,,z])=>[x*.68,-.03,z*.68]);
  b.disk([0,0,0],inner,c);
  b.strip(inner,edge,c,.93);
  const lip=edge.map(([x,y,z])=>[x*1.018,y-.27-rng()*.4,z*1.018]);
  b.strip(edge,lip,low);
  b.strip(lip,lip.map(([x,y,z])=>[x*.82,y-.4-rng()*1.1,z*.84]),0x37433c);
}
function tufts(b,rng,w,d,count){
  for(let i=0;i<count;i++){
    const t=rng()*TAU,rad=.43+rng()*.44,x=cos(t)*w*rad,z=sin(t)*d*rad;
    const y=rad>.7?-.19:0;
    for(let j=-1;j<=1;j++){
      b.tri([x-.048,y,z],[x+.055,y,z+.01],[x+j*.16,y+.14+rng()*.28,z+.08],j?0x97b34e:0xc0d85c);
    }
    if(i%3===0)boulder(b,rng,x,y+.22,z,.06,.085,.06,i%2?0xffd871:0xdcaaf2,null,4);
  }
}
function trees(group,material,places,kind){
  const b=new Batch(),r=randomStream(kind+100);
  b.beam([0,-.05,0],[0,.68,0],.052,0x583e2e,7,.017);
  for(let i=0;i<7;i++){
    const t=i*2.4,f=i===6?0:.13;
    const x=cos(t)*f,z=sin(t)*f,h=.36+i*.063;
    b.beam([0,.2+i*.052,0],[x,h+.11,z],.018,0x654631,5,.008);
    const colors=kind?[0x286654,0x358458,0x61af5f,0x93ca57]:[0x155647,0x238152,0x47a157,0x87bc49];
    boulder(b,r,x,h,z,.18,.28,.18,colors[Math.floor(i/2)],colors[Math.min(3,Math.floor(i/2)+1)],6);
  }
  const mesh=new InstancedMesh(b.geometry(),material,places.length);
  places.forEach(([x,y,z,h],i)=>{
    mesh.setMatrixAt(i,new Matrix4().makeRotationY(i*2.4).scale(new Vector3(h,h,h)).setPosition(x,y,z));
    mesh.setColorAt(i,new Color().setScalar(.82+r()*.29));
  });
  group.add(mesh);
}

// Shared GPU programs. Local coordinates keep noise stable under map zoom.
export function artMaterials(){
  const time={value:0},pixels={value:1};
  const solid=new MeshBasicMaterial({vertexColors:true,side:DoubleSide});
  const water=new ShaderMaterial({
    uniforms:{time},side:DoubleSide,
    vertexShader:`
      varying vec3 p;varying vec3 info;
      attribute vec3 field;
      uniform float time;
      void main(){
        p=position;info=field;
        if(info.x>1.5)p.z+=.045*sin(time*5.+p.x*5.+p.y*4.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 p;varying vec3 info;
      uniform float time;
      float hash(vec2 a){return fract(sin(dot(a,vec2(127.1,311.7)))*43758.54);}
      float noise(vec2 a){
        vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float t=time;vec3 col;
        if(info.x>1.5){
          float foam=noise(vec2(14.*p.x,p.y*1.8+t*6.));
          float band=noise(vec2(5.*p.x,.35*p.y+t*1.7));
          col=mix(vec3(.015,.59,.65),vec3(.77,1.,.99),.18+band*.55+foam*.32);
          col+=.28*smoothstep(.7,.97,foam)+.23*smoothstep(.72,1.,abs(info.z));
        }else{
          float factor=info.x>.5?1.:.044;
          vec2 q=p.xz*factor;
          float waves=noise(vec2(q.x*.62+t*.16,q.y*4.-t*.55))*.65+
            .35*noise(vec2(q.x*2.3-t*.38,q.y*12.+t*.85));
          vec3 deep=info.x>.5?vec3(.01,.34,.40):vec3(.07,.12,.42);
          vec3 shallows=info.x>.5?vec3(.06,.83,.74):vec3(.09,.74,.88);
          col=mix(deep,shallows,pow(info.y,3.))+.065*waves;
          float sky=smoothstep(.33,.9,.52-.042*q.y+waves*.48-.2);
          col=mix(col,vec3(.52,.72,.99),sky*.42);
          col+=.46*smoothstep(.65,.84,waves)+.13*smoothstep(.95,.99,info.y);
          if(info.x>.5){
            float dist=length(vec2(p.x,p.z-.86))+.11*waves;
            float wave=fract(dist*.66-t*.55);
            col+=.54*(1.-smoothstep(.02,.093,abs(wave-.5)))*(1.-smoothstep(.85,2.8,dist));
            col+=.39*(1.-smoothstep(.3,1.38,dist));
          }
        }
        gl_FragColor=vec4(col,1.);
      }`
  });
  const haze=new ShaderMaterial({
    uniforms:{time,pixels},transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time,pixels;attribute vec3 params;
      varying float alpha,kind;
      void main(){
        kind=params.x;float seed=params.y;
        float t=fract(seed+time*(kind>2.5?.18:kind>1.5?.6:.09));
        vec3 pos=position;
        float d=params.z;
        alpha=sin(t*3.1415926);
        if(kind>3.5){alpha=.67+.12*sin(time*4.+seed); }
        else if(kind>2.5){
          pos+=vec3(t*t*2.+.28*t*sin(seed*15.+time),4.3*t,t*.55);d*=.64+t*1.9;alpha*=.48;
        }else if(kind>1.5){
          pos+=vec3(sin(seed*29.)*t*.62,t*1.65,t*t*1.25);d*=.5+t;alpha*=.65;
        }else{
          pos+=vec3((t-.5)*d,.15*d*sin(t*3.14),.14*d*t);alpha*=.17;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
        gl_PointSize=clamp(pixels*d/max(gl_Position.w,.0001),1.,180.);
      }`,
    fragmentShader:`
      varying float alpha,kind;
      void main(){
        vec2 q=2.*gl_PointCoord-1.;
        if(kind<1.5)q.y*=2.5;
        float f=max(0.,1.-length(q));
        vec3 tint=kind>3.5?vec3(1.,.59,.13):kind>2.5?vec3(.86,.89,.88):vec3(.82,.95,1.);
        gl_FragColor=vec4(tint,alpha*f*f);
      }`
  });
  const flag=new ShaderMaterial({
    uniforms:{time},side:DoubleSide,
    vertexShader:`
      varying vec2 v;uniform float time;
      void main(){vec3 p=position;v=uv;
        p.z+=v.x*.18*sin(time*3.9-v.x*5.8);p.y+=v.x*.055*cos(time*3.2-v.x*5.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`
      varying vec2 v;void main(){
        vec3 c=mix(vec3(.91,.22,.12),vec3(1.,.82,.28),step(.39,v.y)*step(v.y,.59));
        gl_FragColor=vec4(c,1.);}`
  });
  return {solid,water,haze,flag,time,pixels};
}
export const lakeEdge=[[-107,-164],[15,-184],[172,-237],[159,-205],[146,-151],[141,-141],[150,-111],[147,-86],[130,-70],[101,-50],[86,-15],[73,12],[48,39],[43,60],[23,77],[14,89],[-6,100],[-21,131],[-41,159],[-62,179],[-96,187],[-130,175],[-161,152],[-169,126],[-137,-4],[-125,-59],[-113,-89],[-104,-148]];
function waterSurface(group,mat,w,d,z,kind,rings){
  const p=[],field=[],idx=[],n=kind?56:lakeEdge.length;
  for(let i=0;i<=rings;i++){
    const f=i/rings;
    for(let j=0;j<n;j++){
      const t=TAU*j/n;
      const k=f*(1+.07*cos(3*t)+.045*sin(5*t)+.033*sin(t*8));
      if(kind)p.push(w*k*cos(t),.035,z+d*k*sin(t));
      else p.push(f*lakeEdge[j][0],0,f*lakeEdge[j][1]);
      field.push(kind,f,0);
      if(i>0){
        const a=(i-1)*n+j,b=(i-1)*n+(j+1)%n;
        idx.push(a,b,a+n,a+n,b,b+n);
      }
    }
  }
  if(kind===1){
    // Each row is sampled from the same ribbon topology as Ninoskhevi.
    const start=p.length/3;
    const rows=[[6.035,-1.3,1.14],[5.96,-.52,1.2],[5.66,-.16,1.23],
      [4.7,.13,1.08],[3.1,.29,1.02],[1.3,.53,1.21],[.035,.88,1.57]];
    rows.forEach(([y,south,size],i)=>{
      for(let j=0;j<=12;j++){
        const u=j/6-1,a=start+i*13+j;
        p.push(u*size,y,south+.075*sin(14*u));field.push(2,0,u);
        if(i&&j)idx.push(a-14,a-13,a,a-14,a,a-1);
      }
    });
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(p,3));
  g.setAttribute('field',new Float32BufferAttribute(field,3));g.setIndex(idx);
  const mesh=new Mesh(g,mat.water);mesh.userData.fx=true;group.add(mesh);
}
function cottage(b,d,r,x,z,w,h,depth,style,emit){
  const eco=style===2,timber=style===1?0x9a6544:0x9b5932;
  const roof=style===1?0x54667a:eco?0x276060:0x9b4731;
  const s=w*.5,f=depth*.5,eaves=h,ridge=h+w*(eco?.26:.42);
  const pt=(u,y,v)=>[x+u,y,z+v];
  const log=(a,q,size,c=timber)=>d.beam(pt(...a),pt(...q),size,c,6);
  // Hewn boards across the gables, knotted timber sides, layered stone sill.
  for(const side of [-1,1]){
    const face=side*f;
    b.quad(pt(-s,0,face),pt(s,0,face),pt(s,eaves,face),pt(-s,eaves,face),timber);
    b.tri(pt(-s,eaves,face),pt(0,ridge,face),pt(s,eaves,face),0x603822);
    b.quad(pt(s*side,0,-f),pt(s*side,0,f),pt(s*side,h,f),pt(s*side,h,-f),0x693f28);
    for(let y=.7;y<h;y+=.31){
      log([-s-.08,y,face],[s+.08,y,face],.16,y%1<.5?0x92502c:0xba7543);
      log([s*side,y,-f-.09],[s*side,y,f+.09],.154,0x895739);
    }
    for(let u=-s;u<s;u+=.62){
      boulder(d,r,x+u,.08,z+face,.47,.64,.32,0x878579,null,5);
    }
    for(let v=-f;v<=f;v+=.69)boulder(d,r,x+side*s,.04,z+v,.43,.61,.5,0x646d69,null,5);
    for(let u=-s;u<=s;u+=.37){
      const limit=ridge-(ridge-h)*Math.abs(u/s);
      log([u,h,face],[u,Math.max(h+.05,limit),face],.16,0x975632);
    }
    const front=f+.86,back=-f-.72;
    const roofPoint=(t,v,a=0)=>pt(side*t*(s+.67),ridge+.24-t*(ridge-h+.42)+a,v);
    b.quad(roofPoint(0,back),roofPoint(0,front),roofPoint(1,front),roofPoint(1,back),roof);
    for(let i=0;i<12;i++){
      const v=back+(front-back)*i/12,q=v+(front-back)/12;
      d.quad(roofPoint(0,v,.035),roofPoint(0,q,.035),roofPoint(1,q,.035),roofPoint(1,v,.035),roof,.81+r()*.5);
      d.beam(roofPoint(0,v,.07),roofPoint(1,v,.07),.046,0x522f29,5);
    }
    for(const v of [back,front])d.beam(roofPoint(0,v,.07),roofPoint(1,v,.07),.125,0xe3ac65);
    d.beam(roofPoint(1,back),roofPoint(1,front),.11,0x522e20);
    log([s*side,0,f+.18],[s*side,h,f+.18],.15,0x512e21);
    log([0,h-.03,f+.2],[side*s,h-.03,f+.2],.12,0x623421);
    const center=s*side*.58;
    const pane=(u,v,base,top,wide,glass)=>{
      d.quad(pt(u-wide,base,v),pt(u+wide,base,v),pt(u+wide,top,v),pt(u-wide,top,v),glass,1.7);
      for(const t of [-1,0,1])log([u+wide*t,base-.06,v+.034],[u+wide*t,top+.03,v+.034],.074,0x4d3024);
      for(const y of [base,top,(base+top)/2])log([u-wide-.09,y,v+.07],[u+wide+.09,y,v+.07],.065,0x623421);
    };
    pane(center,f+.22,eco?.56:1.07,h-.46,s*(eco?.35:.234),eco?0x57b3ad:0xffb138);
    if(!eco)emit(...pt(center,h*.56,f+.35),4,2.7);
    if(eco){
      for(let v=-f+.4;v<f-.6;v+=1.33){
        const p=side*(s+.2);
        d.quad(pt(p,.59,v),pt(p,.59,v+1.24),pt(p,h-.4,v+1.24),pt(p,h-.4,v),0x69bab4);
        log([p,.43,v],[p,h-.36,v],.081);
      }
    }
  }
  d.beam(pt(0,ridge+.34,-f-.74),pt(0,ridge+.34,f+.87),.14,0x5e3830);
  d.quad(pt(-.7,.18,f+.25),pt(.7,.18,f+.25),pt(.7,2.54,f+.25),pt(-.7,2.54,f+.25),0x41241c);
  for(let i=0;i<5;i++)log([-.56+i*.28,.24,f+.28],[-.56+i*.28,2.48,f+.28],.137,0x704326);
  for(let j=0;j<3;j++){
    const y=.44-.14*j,st=f+.4+j*.34;
    d.quad(pt(-1,y,st),pt(1,y,st),pt(1,y,st+.35),pt(-1,y,st+.35),0xd59c61);
    log([-1,y-.05,st+.34],[1,y-.05,st+.34],.075,0x734229);
  }
  if(!eco){
    log([0,h+.15,f+.26],[0,ridge-.65,f+.26],.38,0xe5a149);
    for(let i=0;i<7;i++)boulder(d,r,x+.51*s,ridge-1.95+i*.43,z-1,.54,.55,.5,0x615e5b,null,6);
    log([.51*s,ridge+1,-1],[.51*s,ridge+1.23,-1],.43,0x393534);
    if(!style)for(let i=0;i<14;i++)emit(...pt(.51*s,ridge+1.21,-1),3,1.75);
  }
}
function timberSign(b,x,z,y=0){
  b.beam([x,y-.3,z],[x,y+2.55,z],.095,0x623727);
  for(const [a,h] of [[1,1.94],[-1,1.46]]){
    const p=(u,v)=>[x+a*u,y+h+v,z+.12];
    b.quad(p(-.48,0),p(-.48,.36),p(.81,.36),p(.81,0),0xd6924a);
    b.tri(p(.81,-.05),p(.81,.41),p(1.11,.18),0xf3bd62);
    b.beam(p(-.23,.18),p(.56,.18),.036,0xffe79b,4);
  }
}
function build(id,mat){
  const group=new Group(),b=new Batch(),d=new Batch(),r=randomStream(33452+id);
  const mist=[],param=[];
  const emit=(x,y,z,kind,diameter)=>{mist.push(x,y,z);param.push(kind,r(),diameter)};
  const rock=(...a)=>boulder(d,r,...a);
  if(id===0){
    // Local metre offsets of the Georgian shoreline from the z14 water polygon,
    // cut at Lagodekhi's northern boundary. No second lake beneath the model.
    const shore=lakeEdge.map(([x,z])=>[x,-.36,z]);
    function bank(scale,tall){
      return shore.map(([x,,z],i)=>{
        const k=i<3?1:scale+.024*(r()-.5);
        return [x*k,tall(i),z*k];
      });
    }
    const ledge=bank(1.055,i=>2+3*r()),wall=bank(1.185,i=>7+r()*9+((i<9||i>21)?19+17*r():0));
    const outer=bank(1.27,()=>-13-r()*13);
    b.strip(shore,ledge,0x526372);b.strip(ledge,wall,0x32394f);b.strip(wall,outer,0x262737);
    b.disk([0,-10,0],shore,0x184067);
    waterSurface(group,mat,0,0,0,0,9);
    for(let i=0;i<shore.length;i++){
      const j=(i+1)%shore.length;
      const count=Math.max(2,Math.ceil(vec(shore[i]).distanceTo(vec(shore[j]))/15));
      for(let k=0;k<count;k++){
        const [x,y,z]=mix(wall[i],wall[j],k/count);
        const high=y>23&&i!==0&&i!==1;
        if(high||r()<.43){
          boulder(b,r,x,y-11,z,11+r()*14,r()*22+9,9+r()*13,0x424758,high&&r()>.33?0xe8f1fe:0x62637a,6);
        }
        if(high&&r()>.25)d.tri(mix(wall[i],wall[j],k/count),mix(wall[i],wall[j],(k+1)/count),
          mix(mix(ledge[i],ledge[j],k/count),[x,y,z],.48*r()+.21),0xd3e7f3);
        for(let v=0;v<4;v++){
          const a=mix(mix(shore[i],shore[j],(k+r())/count),[x,y,z],r()*.25);
          rock(a[0],a[1]-1,a[2],2+r()*6,1+r()*6,2+r()*4,[0x3d454f,0x606577,0x242e42,0x686d87][v]);
        }
      }
    }
    for(let i=0;i<23;i++)emit((r()-.55)*218,4+r()*6,(r()-.58)*300,1,42+r()*65);
  }else if(id===1){
    lawn(b,r,9,7,0x42643a,0x284937);
    for(const s of [-1,1]){
      for(let i=0;i<9;i++){
        const z=i*.88-4.6,x=s*(2.5+r()*1.5+Math.max(z,0)*.8);
        boulder(b,r,x,-.3,z,1.45+r(),Math.max(1,5.4-z*.55)*(.8+r()*.33),1.63,0x344749,0x698c3a);
      }
      for(let j=0;j<12;j++){
        const y=r()*5.6;rock(s*(1.68+r()*.9),y,-.81,.58+r()*.35,.6+r()*.7,.89,0x293a3a,0x568d3a);
      }
    }
    for(let i=-2;i<=2;i++)boulder(b,r,i*1.02,-.28,-2.05,1.48,6.2+r()*.25,1.61,0x314646,0x72a23f);
    const lip=ring(38,t=>plane(0,.01,1.6,3.35,2.6,t));
    b.disk([0,.02,1.6],lip,0x038c94);
    waterSurface(group,mat,3.5,2.8,1.6,1,5);
    for(const [x,,z] of lip)if(z>0)rock(x,-.13,z,.52+r()*.27,.28+r()*.64,.58,0x394e51,r()>.47?0x618830:null);
    for(let i=0;i<30;i++)emit((r()-.5)*2.7,.17,.87+r()*.36,2,.62+r()*1.5);
    tufts(d,r,8,6.5,130);
    trees(group,mat.solid,[[-5,1,-3,8],[4.9,1,-2,7],[-6.6,.1,.3,6.3],[6.6,.24,.2,5.8],
      [-3.4,4.6,-4,5.8],[2.1,4.4,-4.6,4.7],[.36,4,-5,4.4],[-7.2,0,-2.7,6.1]],0);
  }else if(id===2){
    lawn(b,r,11.4,9.6,0x73933e,0x5b6636);
    cottage(b,d,r,-.9,-1.8,8.6,3.52,6.1,0,emit);
    timberSign(d,-5.82,3.5);tufts(d,r,11,9,170);
    for(let i=0;i<16;i++)rock(3.93+cos(i*TAU/16),0,3.48+sin(i*TAU/16),.28,.26+r()*.17,.3,0x797674);
    for(let i=0;i<5;i++){
      const t=i*TAU/5;
      d.beam([3.93+cos(t)*.72,.1,3.48+sin(t)*.72],[3.93,.82,3.48],.11,0x482819);
      rock(3.93+.25*cos(t),.23,3.48+.25*sin(t),.28,.43+r()*.62,.28,0xe96010,0xffbd39);
    }
    emit(3.93,.7,3.48,4,3.8);
    for(let i=0;i<22;i++)rock(8.1+r()*1.6-1,-.1,(r()-.5)*9,.58,.53+r()*.7,.73,0x76765f);
    trees(group,mat.solid,[[-7.34,0,-2.6,4.2],[-6.15,0,-4.6,3.4],[6.1,0,-4.1,3.3]],1);
  }else if(id===3){
    lawn(b,r,16.4,10.7,0x87805a,0x59594b);
    cottage(b,d,r,-4.7,-1.1,8.6,3.55,6.3,1,emit);
    for(let i=0;i<43;i++){
      const t=i*TAU/43;
      boulder(b,r,14.6*cos(t),-.68,9.4*sin(t),1.5,.98+r()*(sin(t)<0?3.5:1.2),1.39,0x686972,i%6===0?0xb5bfbb:null);
    }
    // The staggered courses leave a broken doorway and two standing corners.
    for(let side=0;side<3;side++){
      for(let j=0;j<10;j++){
        const levels=Math.floor(3+r()*2+Math.abs(j-5)*1.16);
        for(let i=0;i<levels;i++){
          if(side===2&&j>2&&j<6)continue;
          if(side===0&&j>3&&j<7&&i>=2&&i<=4)continue;
          const u=j*.94+i%2*.35;
          rock(side===1?10.6:2.04+u,.04+i*.53,side===1?-3.82+u:side===0?-3.8:4.66,
            side===1?.56:.76,.78,side===1?.73:.49,[0x79786d,0xa29981,0x5c615a][(i+j)%3],
            i===levels-1&&r()>.27?0x717f3a:null,5);
        }
      }
    }
    for(let i=0;i<12;i++){
      const t=i*Math.PI/11;
      rock(5.96+1.97*cos(t),2.74+1.85*sin(t),-3.76,.67,.86,.58,i%2?0xbdb093:0x9a927e,i%3===0?0x798950:null,6);
    }
    for(let i=0;i<42;i++)rock(2+r()*7,0,-2+r()*7,.45,.26+r()*.46,.55,0x807b67);
    tufts(d,r,15.5,10,146);
    d.beam([.75,0,2.4],[.75,6.7,2.4],.076,0x6d4b32);
    const fg=new BufferGeometry(),p=[],uv=[],ix=[];
    for(let j=0;j<=13;j++){
      const u=j/13,i=2*j;
      p.push(.75+2.42*u,6.6,2.4,.75+2.42*u,5.33+.19*u,2.4);
      uv.push(u,0,u,1);if(j)ix.push(i-2,i-1,i,i,i-1,i+1);
    }
    fg.setIndex(ix);fg.setAttribute('position',new Float32BufferAttribute(p,3));fg.setAttribute('uv',new Float32BufferAttribute(uv,2));
    const flag=new Mesh(fg,mat.flag);flag.userData.fx=true;group.add(flag);
    for(let i=0;i<13;i++)emit((r()-.5)*27,1.8+r()*5,-5+r()*6,1,11);
  }else{
    lawn(b,r,19.5,16.7,0x659744,0x415b37);
    cottage(b,d,r,0,-5,14.8,4.94,7.8,2,emit);
    const path=ring(42,t=>plane(0,.05,4.8,3.4,8.35,t));
    b.disk([0,.06,5],path,0xb99d72);
    for(let j=0;j<24;j++){
      const x=(j%2?1:-1)*2.48,z=1+Math.floor(j/2)*.96;
      rock(x,.02,z,.36,.23,.49,0x929581);
    }
    for(const s of [-1,1]){
      for(let j=0;j<2;j++){
        const x=s*(3.04+j*.52);
        b.beam([x,0,7],[x,4.24,7],.27,0x804425);
        for(let k=0;k<3;k++)rock(x,.42*k,7,.46,.55,.5,0x777973);
      }
      d.beam([s*3,2.48,7],[s*1.42,4.82,7],.16,0xb67133);
      rock(3*s,3,7.42,.26,.53,.31,0xffb12e,0xffeb85);
      emit(3*s,3.24,7.6,4,3.6);
      d.beam([3*s,3.68,7.38],[3*s,3.56,7.38],.35,0x543728);
      for(let j=0;j<6;j++)rock(s*(5.42+j*1.22),.02,-.1,.79,1+r()*.5,.7,0x2d7046,0x73af40);
    }
    for(let j=0;j<16;j++){
      const arch=(i,h,z)=>[4.46*cos(i*Math.PI/16),3.38+h+1.93*sin(i*Math.PI/16),z];
      b.beam(arch(j,0,7),arch(j+1,0,7),.38,0xa95a2f);
      d.quad(arch(j,.35,6.18),arch(j+1,.35,6.18),arch(j+1,.35,7.82),arch(j,.35,7.82),0x285448);
      d.beam(arch(j,.33,7.82),arch(j+1,.33,7.82),.094,0xe1ad59);
    }
    d.beam([-2.94,4.6,7.4],[2.94,4.6,7.4],.23,0x532c1c);
    for(let j=-1;j<=1;j++)d.tri([j*.48-.45,4.32,7.75],[j*.48,5.1-Math.abs(j)*.22,7.75],[j*.48+.45,4.32,7.75],0xffde90);
    timberSign(d,-6.1,6.8);
    for(const x of [6.2,8.6])d.beam([x,0,6],[x,3.2,6],.138,0x734024);
    d.quad([6.2,1,6],[8.6,1,6],[8.6,3,6],[6.2,3,6],0xe8ce87);
    d.quad([5.91,3,6.7],[8.92,3,6.7],[8.92,3.45,5.48],[5.91,3.45,5.48],0x375948);
    for(let j=0;j<3;j++)d.tri([6.38+j*.6,1.4,6.1],[6.97+j*.54,2.48,6.1],[7.51+j*.42,1.4,6.1],0x396955);
    trees(group,mat.solid,[-1,1].flatMap(s=>[[10*s,0,-6,8],[12*s,0,-2,6],[13*s,0,2,5.8],[11.8*s,0,6,5.1],[8.95*s,0,10,4.4]]),1);
    tufts(d,r,18,15,178);
  }
  const base=new Mesh(b.geometry(),mat.solid),detail=new Mesh(d.geometry(),mat.solid);
  detail.userData.details=true;group.add(base,detail);
  if(mist.length){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(mist,3));
    g.setAttribute('params',new Float32BufferAttribute(param,3));
    const points=new Points(g,mat.haze);points.userData.particles=true;group.add(points);
  }
  for(const m of group.children)m.frustumCulled=false;
  group.updateMatrixWorld(true);
  return group;
}
export {build};

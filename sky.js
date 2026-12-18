import {Scene,Matrix4,Vector3,InstancedMesh,ShaderMaterial,DoubleSide,BufferGeometry,
  Float32BufferAttribute,InstancedBufferAttribute,DynamicDrawUsage,Object3D} from './vendor/three.module.min.js';

const {sin,cos,PI}=Math,TAU=PI*2,clamp=x=>Math.min(1,Math.max(0,x)),ease=x=>clamp(x)**2*(3-2*clamp(x));

// Both aircraft and birds face +X. A single vertex stream includes all rigid,
// hinged and spinning parts. Lighting is baked into each triangle.
function sculpt(build){
  const points=[],paint=[],joint=[];
  function face(a,b,c,col,part=0,k=1){
    points.push(...a,...b,...c);
    for(let i=0;i<3;i++){
      paint.push((col>>16)*k/255,(col>>8&255)*k/255,(col&255)*k/255);
      joint.push(part);
    }
  }
  function quad(a,b,c,d,col,part=0,k=1){
    face(a,b,c,col,part,k);face(a,c,d,col,part,k*.945);
  }
  function shell(rings,col,part=0,n=8){
    let prev;
    for(const [x,y,z,w,h] of rings){
      const cur=[];
      for(let j=0;j<n;j++)cur.push([x,y+w*cos(j*TAU/n),z+h*sin(j*TAU/n)]);
      if(prev)for(let j=0;j<n;j++){
        const i=(j+1)%n;
        quad(prev[j],cur[j],cur[i],prev[i],col,part,.87+.18*sin((j+.5)*TAU/n)+.05*cos(j*TAU/n));
      }
      prev=cur;
    }
  }
  function pod(x,y,z,l,w,h,col,part=0,n=6){
    shell([[x-l,y,z,0,0],[x-l*.5,y,z,w*.87,h*.87],[x+l*.48,y,z,w,h],[x+l,y,z,0,0]],col,part,n);
  }
  build(shell,pod,quad,face);
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(points,3));
  geo.setAttribute('tint',new Float32BufferAttribute(paint,3));
  geo.setAttribute('joint',new Float32BufferAttribute(joint,1));
  return geo;
}

function eagle(shell,pod,quad,face){
  shell([[-.48,0,.035,.02,.03],[-.2,0,0,.11,.12],[.08,0,.02,.15,.15],[.32,0,.05,.105,.112]],0x924522);
  pod(.34,0,.098,.175,.14,.148,0xfff2ce,2,9);
  shell([[.43,0,.074,.073,.064],[.545,0,.053,.055,.059],[.61,0,.027,.027,.04],[.602,0,-.04,.007,.008]],0xffb023,2,7);
  for(const side of [-1,1]){
    pod(.449,side*.088,.132,.054,.042,.05,0x3b241e,2,7);
    pod(.479,side*.089,.132,.032,.035,.036,0x121423,2);
    pod(.503,side*.094,.146,.012,.012,.012,0xffffff,2);
    face([.466,side*.021,.166],[.476,side*.133,.207],[.355,side*.139,.158],0xffe9b3,2);
    // Tapered primaries, a contrasting band of coverts, pale tail fan.
    const a=[.18,side*.065,.054],b=[.13,side*.5,.09],c=[-.018,side*.94,.075],
          d=[-.24,side*.96,.04],e=[-.34,side*.56,.048],f=[-.23,side*.05,.06];
    quad(a,b,e,f,0xaf5a2a,1);quad(b,c,d,e,0x874121,1);
    face(a,b,[.02,side*.33,.15],0xd27c37,1);face(f,e,[.02,side*.33,.15],0x783825,1);
    for(let i=0;i<7;i++){
      const s=side*(.2+i*.112),x=-.17-.13*sin(i*.49),l=.14+.105*sin(i*.5);
      quad([x+.1,s,.076],[x+.11,s+side*.13,.082],[x-l+.06,s+side*.16,.014],
        [x-l,s+side*.022,.026],i%2?0x442836:0x58312d,1);
    }
    for(let i=0;i<5;i++){
      const s=side*(.77+.05*i),l=side*(1.08+.15*sin(i*.72));
      quad([-.27+i*.06,s,.082],[-.176+i*.06,s,.08],[-.39+i*.1,l,.02],
        [-.44+i*.1,l-side*.018,.018],i%2?0x382131:0x573637,1);
    }
    quad([-.29,0,.015],[-.3,side*.09,.026],[-.666,side*.208,.049],[-.74,0,.036],0xffdfaa);
    face([-.59,0,.046],[-.51,side*.122,.048],[-.34,0,.069],0x542721);
  }
}

function helicopter(shell,pod,quad){
  const orange=0xff661d,white=0xf6e7c5,dark=0x223746;
  shell([[-2.75,0,.19,.23,.24],[-1,0,.1,1.12,1.28],[.86,0,.08,1.24,1.23],[2.1,0,-.14,.86,.83],[2.6,0,-.36,.29,.4],[2.72,0,-.4,0,0]],orange,0,10);
  pod(1.37,0,.27,1.365,1.147,.898,0x4daeca,0,10);
  pod(-.54,0,1.065,1.55,.787,.519,white);
  pod(-.37,0,-.79,2.07,1.017,.445,white,0,8);
  shell([[-7.02,0,.97,.134,.179],[-2.14,0,.26,.415,.422]],orange);
  quad([-7,0,.8],[-7.37,0,2.35],[-6.78,0,2.29],[-6.02,0,.73],white);
  quad([-7,0,.8],[-6.72,0,.06],[-6.44,0,.09],[-6.44,0,.9],dark);
  for(const side of [-1,1]){
    const s=side;
    quad([-6.32,0,.93],[-6.43,s*1.18,.98],[-6.05,s*1.18,.98],[-5.73,0,.93],orange);
    pod(-1.74,s*.465,1.28,.55,.175,.19,dark);
    quad([-.94,s*1.145,-.04],[-.87,s*.895,.813],[.418,s*.954,.854],[.429,s*1.242,-.06],dark);
    quad([.595,s*1.237,-.06],[.56,s*.949,.844],[1.42,s*.846,.787],[1.77,s*1.042,-.034],0x245070);
    quad([-1.75,s*.913,-.411],[-1.7,s*.96,-.21],[1.77,s*1.073,-.23],[1.8,s*.989,-.48],white);
    shell([[-1.94,s*.984,-1.685,.078,.078],[1.75,s*.984,-1.685,.078,.078],[2.16,s*.984,-1.478,.067,.067]],dark,0,5);
    for(const dx of [-1,1.25])
      quad([dx,s*.975,-1.69],[dx+.168,s*.975,-1.69],[dx+.16,s*.72,-.78],[dx,s*.72,-.78],dark);
    pod(-.81,.99*s,.748,.132,.111,.105,side===1?0xffdb51:0x9effc9);
  }
  pod(0,0,1.692,.136,.136,.42,dark);
  pod(.05,0,2,.436,.436,.137,dark);
  for(let i=0;i<4;i++){
    const blade=(r,w)=>[r*cos(i*PI/2)-w*sin(i*PI/2),r*sin(i*PI/2)+w*cos(i*PI/2),2.03];
    quad(blade(.19,-.105),blade(.2,.135),blade(5.6,.2),blade(5.59,-.036),dark,3);
    quad(blade(5.15,-.046),blade(5.15,.186),blade(5.61,.2),blade(5.61,-.04),0xffd739,3);
  }
  quad([-7.85,.205,.9],[-7.85,.205,1.04],[-6.15,.205,1.04],[-6.15,.205,.9],dark,4);
  pod(-7,.222,.97,.14,.17,.15,0xfcb221);
}

const vertexShader=`
 attribute vec3 tint;
 attribute float joint;
 attribute vec3 pose;
 varying vec3 paint;
 mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
 void main(){
   vec3 p=position;
   if(joint==1.){
     float side=sign(p.y);
     p.y-=.067*side;
     p.yz=turn(pose.x*side)*p.yz;
     p.y+=.067*side;
   }else if(joint==2.){
     p-=vec3(.27,0.,.06);
     p.yz=turn(pose.y)*p.yz;
     p.xy=turn(pose.y*.59)*p.xy;
     p+=vec3(.27,0.,.06);
   }else if(joint==3.){
     p.xy=turn(pose.x)*p.xy;
   }else if(joint==4.){
     p.xz=turn(2.1*pose.x)*(p.xz-vec2(-7.,.97))+vec2(-7.,.97);
   }
   paint=tint;
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
   // MapLibre moves its near plane out as the camera rises. Keep the
   // foreground pass inside the visible depth range at its real angular size.
   if(pose.z>0.&&gl_Position.w>0.)gl_Position.z=max(gl_Position.z,(-.999+.00005*gl_Position.w)*gl_Position.w);
 }
`;
const fragmentShader='varying vec3 paint;void main(){gl_FragColor=vec4(paint,1.);}';

export function sky(map,area,motion){
  const scene=new Scene(),item=new Object3D();
  const material=new ShaderMaterial({vertexShader,fragmentShader,side:DoubleSide});
  const point=new Vector3(),inverse=new Matrix4(),basis=new Matrix4();
  const toward=new Vector3(),right=new Vector3(),up=new Vector3(),eye=new Vector3();
  function batch(build,count){
    const g=sculpt(build),m=new InstancedMesh(g,material,count);
    g.setAttribute('pose',new InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(DynamicDrawUsage));
    m.instanceMatrix.setUsage(DynamicDrawUsage);m.frustumCulled=false;
    scene.add(m);return m;
  }
  const birds=batch(eagle,54),choppers=batch(helicopter,4);
  function place(m,x,y,z,yaw,pitch,roll,phase,head=0,close=false){
    if(m.count>=m.instanceMatrix.count)return;
    item.position.set(x,y,z);
    item.rotation.set(roll,pitch,yaw,'ZYX');item.updateMatrix();
    if(close)item.matrix.premultiply(basis);
    m.setMatrixAt(m.count,item.matrix);
    m.geometry.attributes.pose.setXYZ(m.count++,phase,head,close?1:0);
  }
  function upload(m){
    m.visible=m.count>0;
    if(!m.visible)return;
    m.instanceMatrix.needsUpdate=true;
    m.geometry.attributes.pose.needsUpdate=true;
  }

  // Fixed routes. Sample terrain only when entering a flight cell or
  // after MapLibre supplies an updated DEM.
  const patrols=[[46.2708,41.8243],[46.1342,41.8089]].map(ll=>area.local(ll));
  const routes=[],flocks=[];
  let dirty=true,cx,cy,checkAt=0;
  const invalidate=()=>{dirty=true};
  map.on('groundready',invalidate);
  function routesAt(t){
    if(!dirty&&t<checkAt)return;
    checkAt=t+.4;
    const [a,b]=area.local(map.getCenter());
    const ix=Math.floor(a/220),iy=Math.floor(b/220);
    if(!dirty&&cx===ix&&cy===iy)return;
    cx=ix;cy=iy;
    flocks.length=0;
    for(let j=iy-2;j<=iy+2;j++)for(let i=ix-2;i<=ix+2;i++){
      const s=sin(i*1.37+j*7.354)*1281.35;
      const x=(i+.5)*220+48*sin(s),y=(j+.5)*220+48*cos(s);
      const p=area.coords(x,y);
      if(!area.inside(p.lng,p.lat))continue;
      const z=area.elevation(x,y);
      if(z>0)flocks.push({x,y,z:z+38+13*cos(s*9),s});
    }
    if(dirty){
      routes.length=0;
      for(const [x,y] of patrols){
        let floor=0,ok=true;
        for(let i=0;i<12;i++){
          const a=i*PI/6,X=x+860*cos(a),Y=y+465*sin(a);
          const p=area.coords(X,Y);
          if(!area.inside(p.lng,p.lat)){ok=false;break}
          floor=Math.max(floor,area.elevation(X,Y));
        }
        if(ok&&floor>0)routes.push({x,y,z:floor+176});
      }
    }
    dirty=false;
  }
  function visible(matrix,x,y,z){
    point.set(x,y,z).applyMatrix4(matrix);
    return Math.abs(point.x)<1.1&&Math.abs(point.y)<1.1&&Math.abs(point.z)<1;
  }
  function roam(matrix,t,h){
    if(h>14000)return;
    routesAt(t);
    if(h<3500)for(const f of flocks){
      const a=f.s+t*(.147+.024*sin(f.s));
      const sx=sin(a),sy=cos(a),x=f.x+56*sx,y=f.y-46*sy;
      const yaw=Math.atan2(46*sx,56*sy),z=f.z+5.5*sin(a*1.79);
      for(let j=0;j<(sin(f.s)>.22?3:1);j++){
        const offset=j===1?6:j===2?-7:0;
        const X=x-offset*sx-Math.abs(offset)*sy,Y=y+offset*sy-Math.abs(offset)*sx,Z=z+j*1.13;
        if(!visible(matrix,X,Y,Z))continue;
        const q=t+f.s+j*.654;
        place(birds,X,Y,Z,yaw,.06*cos(a),-.2+.08*cos(q),
          .1+.51*sin(q*13)*ease(1.8*sin(q*1.9)));
      }
    }
    for(let i=0;i<routes.length;i++){
      const r=routes[i],a=t*.059+i*2.7,X=r.x+860*cos(a),Y=r.y+465*sin(a),Z=r.z+15*sin(a*2);
      if(visible(matrix,X,Y,Z))
        place(choppers,X,Y,Z,Math.atan2(465*cos(a),-860*sin(a)),.09,-.18,t*29%TAU);
    }
  }

  // Capture the eye and orthonormal axes once per approach. Each flight
  // follows one path in metres, without chasing camera movements.
  let aspect=1;
  function launch(matrix){
    const p=matrix.elements,e=inverse.copy(matrix).invert().elements;
    if(!e[11])return false;
    eye.set(e[8]/e[11],e[9]/e[11],e[10]/e[11]);
    toward.set(-p[3],-p[7],-p[11]).normalize();
    right.set(p[0],p[4],p[8]);right.addScaledVector(toward,-right.dot(toward));
    up.set(p[1],p[5],p[9]);up.addScaledVector(toward,-up.dot(toward));
    aspect=up.length()/right.length();
    if(!Number.isFinite(aspect)||aspect<=0)return false;
    basis.makeBasis(toward,right.normalize(),up.normalize()).setPosition(eye);
    return true;
  }
  function visitBird(t){
    const side=Math.max(.65,aspect);
    const approach=1-ease(t/2.62),depart=ease((t-3.45)/1.28);
    const depth=(10.7+23*approach+7*depart)/Math.min(1,Math.max(.61,aspect));
    const y=side*(.94+22*approach-16*depart);
    const z=depth*(.115+.07*approach+.18*depart)+.128*sin(t*4);
    const yaw=-.48*approach-1.77*depart;
    const head=ease((t-2.14)/.54)*(1-ease((t-3.28)/.34))*.52;
    place(birds,-depth,y,z,yaw,.09-.31*depart,.33*approach-.62*depart,
      .06+(.46+.2*depart)*sin(12*t),head,true);
  }
  function flyPast(t,side){
    const d=(61+13*(t-1.8)**2)/Math.min(1,Math.max(.62,aspect));
    const y=(t-1.8)*Math.max(36,49*aspect)*side;
    const z=d*(.12+.043*cos(2*t));
    place(choppers,-d,y,z,side*(1.1+.29*t),.055,.13*side*cos(t),t*32%TAU,0,true);
  }
  let wasHigh=null,scheduled=0,started=-1,side=-1,lastTime=-1;
  function encounter(matrix,high,t){
    if(high!==wasHigh||map.isMoving()||area.narrating||area.orbiting||lastTime>=0&&t-lastTime>1.5){
      wasHigh=high;started=-1;scheduled=t+(high?3.2:1.95);
    }
    lastTime=t;
    if(t<scheduled)return;
    if(started<0){
      if(!launch(matrix))return;
      started=t;side*=-1;
    }
    const elapsed=t-started;
    if(elapsed>(high?3.6:4.73)){
      started=-1;scheduled=t+(high?34:27);
    }else if(high)flyPast(elapsed,side);
    else visitBird(elapsed);
  }
  return {
    render(renderer,camera,t){
      if(!t||motion.matches)return;
      const h=area.altitude;
      birds.count=choppers.count=0;
      roam(camera.projectionMatrix,t,h);
      encounter(camera.projectionMatrix,h>=2000,t);
      upload(birds);upload(choppers);
      if(birds.count||choppers.count)renderer.render(scene,camera);
    },
    dispose(){
      map.off('groundready',invalidate);
      birds.geometry.dispose();birds.dispose();choppers.geometry.dispose();choppers.dispose();material.dispose();
    }
  };
}


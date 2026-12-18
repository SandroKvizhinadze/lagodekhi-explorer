import {population,poseAt} from './flights.js?v=40';
import {heightAt} from './world-data.js?v=40';
import {Mesh,InstancedBufferGeometry,Quaternion,Vector2,Sphere,Frustum,Scene,Matrix4,Vector3,InstancedMesh,ShaderMaterial,DoubleSide,BufferGeometry,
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

// Distant feather silhouettes keep a subpixel wingspan legible. Each has
// the depth, wing beat, heading and world position of its actual bird.
function distantBirds(canvas){
  const geometry=new InstancedBufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
  geometry.setIndex([0,1,2,2,1,3]);
  const anchors=new InstancedBufferAttribute(new Float32Array(4096*4),4).setUsage(DynamicDrawUsage);
  const flight=new InstancedBufferAttribute(new Float32Array(4096*3),3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('centre',anchors);geometry.setAttribute('flight',flight);
  const material=new ShaderMaterial({transparent:true,depthWrite:false,
    uniforms:{size:{value:new Vector2()}},
    vertexShader:`
      attribute vec4 centre;
      attribute vec3 flight;
      uniform vec2 size;
      varying vec2 uvp;
      varying vec3 style;
      void main(){
        vec4 c=projectionMatrix*vec4(centre.xyz,1.);
        vec4 head=projectionMatrix*vec4(cos(flight.x),sin(flight.x),0.,0.);
        vec2 dir=(head.xy-head.w*c.xy/c.w)*size;
        dir/=max(length(dir),.00001);
        // The wing flex is individual, tied to the 3D model's joints.
        vec2 wing=vec2(dir.y,-dir.x);
        uvp=position.xy;
        float span=mix(5.8,3.35,smoothstep(320.,3000.,centre.w));
        vec2 offset=(wing*uvp.x+dir*uvp.y)*span;
        gl_Position=c;
        gl_Position.xy+=2.*offset*c.w/size;
        style=vec3(flight.y,flight.z,1.-smoothstep(2850.,5300.,centre.w));
      }`,
    fragmentShader:`
      varying vec2 uvp;
      varying vec3 style;
      float edge(vec2 p,vec2 a,vec2 b){
        vec2 v=b-a;
        return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));
      }
      void main(){
        vec2 p=vec2(abs(uvp.x),uvp.y);
        vec2 elbow=vec2(.39,.13+style.x*.21);
        float w=min(edge(p,vec2(0.,-.06),elbow),edge(p,elbow,vec2(.82,-.09+style.x*.58)));
        float d=min(w-.104+.055*p.x,edge(p,vec2(0.,-.24),vec2(0.,.135))-.102);
        float mask=(1.-smoothstep(-.05,.19,d))*style.z;
        vec3 color=mix(vec3(.078,.097,.095),vec3(.99,.94,.78),style.y);
        gl_FragColor=vec4(color,mask*.94);
      }`
  });
  const mesh=new Mesh(geometry,material);
  mesh.frustumCulled=false;
  return {mesh,begin(){geometry.instanceCount=0},
    add(p,b,d){
      const i=geometry.instanceCount;
      if(i>=anchors.count)return;
      anchors.setXYZW(i,p.x,p.y,p.z,d);
      flight.setXYZ(i,p.yaw,p.wing,b.id%5<2?1:0);
      geometry.instanceCount++;
    },
    upload(){
      mesh.visible=geometry.instanceCount>0;
      if(!mesh.visible)return;
      material.uniforms.size.value.set(Math.max(1,canvas.clientWidth),Math.max(1,canvas.clientHeight));
      for(const attr of [anchors,flight]){
        attr.clearUpdateRanges();attr.addUpdateRange(0,attr.itemSize*geometry.instanceCount);attr.needsUpdate=true;
      }
    },
    dispose(){geometry.dispose();material.dispose()}
  };
}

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
  const distant=distantBirds(map.getCanvas());scene.add(distant.mesh);
  const birds=batch(eagle,128),choppers=batch(helicopter,4);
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

  // Patrol centres and all flock members are created once, from the same
  // persistent elevation atlas as the trees. Culling only changes draw lists.
  const view=new Frustum(),bounds=new Sphere(),position=new Vector3(),p={};
  const home=[[46.2708,41.8243],[46.1342,41.8089]].map(ll=>area.local(ll));
  let atlas,groups=[],routes=[];
  function init(){
    if(!area.world||atlas)return;
    atlas=area.world;
    groups=population(area).flocks;
    for(const [x,y] of home){
      let floor=0,ok=true;
      for(let i=0;i<24;i++){
        const a=i*PI/12,X=x+860*cos(a),Y=y+465*sin(a);
        const ll=area.coords(X,Y);
        if(!area.inside(ll.lng,ll.lat)){ok=false;break}
        floor=Math.max(floor,heightAt(atlas,X,Y)*area.exaggeration);
      }
      if(ok&&floor>0)routes.push({x,y,z:floor+176});
    }
  }
  function visible(matrix,x,y,z){
    point.set(x,y,z).applyMatrix4(matrix);
    return Math.abs(point.x)<1.1&&Math.abs(point.y)<1.1&&Math.abs(point.z)<1;
  }
  function inFront(matrix,x,y,z){
    const a=matrix.elements;
    return a[3]*x+a[7]*y+a[11]*z+a[15]>0;
  }
  function swarm(matrix,t){
    view.setFromProjectionMatrix(matrix);
    for(const f of groups){
      bounds.center.set(f.x,f.y,f.z);bounds.radius=f.radius;
      if(position.distanceToSquared(bounds.center)>(5300+f.radius)**2||!view.intersectsSphere(bounds))continue;
      for(const b of f.members){
        if(visitor===b)continue;
        poseAt(area,f,b,t,p);
        if(!visible(matrix,p.x,p.y,p.z))continue;
        const d=Math.hypot(p.x-position.x,p.y-position.y,p.z-position.z);
        if(d<326)place(birds,p.x,p.y,p.z,p.yaw,.02,p.bank,p.wing);
        else if(d<5300)distant.add(p,b,d);
      }
    }
  }
  let rotor=0,stereo=0,rate=1;
  function engine(matrix,x,y,z,volume,speed){
    const d=Math.hypot(x-position.x,y-position.y,z-position.z);
    const gain=volume*(1-ease((d-90)/410));
    if(gain<=rotor)return;
    rotor=gain;
    point.set(x,y,z).applyMatrix4(matrix);
    stereo=Math.max(-.94,Math.min(.94,point.x*.82));rate=speed;
  }
  function patrol(matrix,t){
    for(let i=0;i<routes.length;i++){
      const r=routes[i],a=t*.059+i*2.7,X=r.x+860*cos(a),Y=r.y+465*sin(a),Z=r.z+15*sin(a*2);
      if(visible(matrix,X,Y,Z))
        place(choppers,X,Y,Z,Math.atan2(465*cos(a),-860*sin(a)),.09,-.18,t*29%TAU);
      engine(matrix,X,Y,Z,.3,1);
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
  // A visit is a temporary diversion of an actual nearby bird. Its takeoff
  // and return follow the same orbit, even if the viewer turns or leaves.
  let visitor=null,nest=null;
  function choose(){
    let best=Infinity;
    for(const f of groups){
      const d=position.distanceToSquared(point.set(f.x,f.y,f.z+f.clearance));
      if(d<best&&d<480**2){nest=f;best=d}
    }
    if(!nest)return false;
    visitor=nest.members[0];return true;
  }
  const offset=new Vector3(),rot=new Quaternion(),targetRot=new Quaternion();
  const rigid=new Matrix4(),direction=new Vector3();
  function visitBird(elapsed,t,matrix){
    poseAt(area,nest,visitor,t,p);
    const u=elapsed-3.1;
    const k=ease(elapsed/3.1)*(1-ease((u-4.73)/3.1));
    const s=clamp(u/4.73)*4.73,side=Math.max(.65,aspect);
    const approach=1-ease(s/2.62),depart=ease((s-3.45)/1.28);
    const depth=(10.7+23*approach+7*depart)/Math.min(1,Math.max(.61,aspect));
    const y=side*(.94+22*approach-16*depart);
    const z=depth*(.115+.07*approach+.18*depart)+.128*sin(s*4);
    const head=ease((s-2.14)/.54)*(1-ease((s-3.28)/.34))*.52;
    offset.set(-depth,y,z).applyMatrix4(basis);
    const x=p.x+(offset.x-p.x)*k,Y=p.y+(offset.y-p.y)*k,Z=p.z+(offset.z-p.z)*k;
    if(!inFront(matrix,x,Y,Z))return;
    const d=Math.hypot(x-position.x,Y-position.y,Z-position.z);
    if(d>=326){
      if(d<5300)distant.add({x,y:Y,z:Z,yaw:p.yaw,wing:p.wing},visitor,d);
      return;
    }
    // The basis faces away from the camera. Reuse its orientation, then
    // interpolate back onto the flock member's heading at rejoin.
    item.rotation.set(p.bank,.02,p.yaw,'ZYX');rot.copy(item.quaternion);
    item.rotation.set(.33*approach-.62*depart,.09-.31*depart,-.48*approach-1.77*depart,'ZYX');
    item.updateMatrix();rigid.multiplyMatrices(basis,item.matrix);
    if(rigid.determinant()<0)rigid.scale(direction.set(1,-1,1));
    targetRot.setFromRotationMatrix(rigid);
    item.quaternion.copy(rot.slerp(targetRot,k));item.position.set(x,Y,Z);item.updateMatrix();
    birds.setMatrixAt(birds.count,item.matrix);
    const wing=p.wing*(1-k)+k*(.06+(.46+.2*depart)*sin(12*u));
    birds.geometry.attributes.pose.setXYZ(birds.count++,wing,head,k);
  }
  function flyPast(t,side,matrix){
    const d=(61+13*(t-1.8)**2)/Math.min(1,Math.max(.62,aspect));
    const y=(t-1.8)*Math.max(36,49*aspect)*side;
    const z=d*(.12+.043*cos(2*t));
    direction.set(-d,y,z).applyMatrix4(basis);
    const {x:X,y:Y,z:Z}=direction;
    if(inFront(matrix,X,Y,Z))place(choppers,-d,y,z,side*(1.1+.29*t),.055,.13*side*cos(t),t*32%TAU,0,true);
    const envelope=ease((t+1.1)/2.75)*(1-ease((t-1.85)/2.85));
    engine(matrix,X,Y,Z,envelope,1.05-.1*ease((t-1.32)/.96));
  }
  let scheduled=0,started=-1,side=-1,high=false,wasHigh=null;
  function encounter(matrix,t){
    const aerial=area.altitude>=2000;
    if(started>=0){
      const age=t-started;
      if(age<(high?5.8:10.93)){
        if(high)flyPast(age-1.1,side,matrix);
        else visitBird(age,t,matrix);
        return;
      }
      visitor=nest=null;started=-1;scheduled=t+(high?34:27);
    }
    if(aerial!==wasHigh||map.isMoving()||area.narrating||area.orbiting){
      if(aerial!==wasHigh)scheduled=0;
      wasHigh=aerial;scheduled=Math.max(scheduled,t+(aerial?2.1:1.4));
    }
    if(t<scheduled||!launch(matrix))return;
    if(!aerial&&!choose()){scheduled=t+2;return}
    started=t;side*=-1;high=aerial;
    if(!high)visitBird(0,t,matrix);
  }
  return {
    render(renderer,camera,t){
      if(!t||motion.matches){area.rotors?.(0,0,1);return}
      init();
      birds.count=choppers.count=rotor=0;distant.begin();
      const m=camera.projectionMatrix,e=inverse.copy(m).invert().elements;
      if(!e[11])return;
      position.set(e[8]/e[11],e[9]/e[11],e[10]/e[11]);
      patrol(m,t);encounter(m,t);swarm(m,t);
      area.rotors?.(rotor,stereo,rate);
      upload(birds);upload(choppers);distant.upload();
      if(birds.count||choppers.count||distant.mesh.visible)renderer.render(scene,camera);
    },
    dispose(){
      area.rotors?.(0,0,1);distant.dispose();
      birds.geometry.dispose();birds.dispose();choppers.geometry.dispose();choppers.dispose();material.dispose();
    }
  };
}

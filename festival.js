import {Scene,BufferGeometry,Float32BufferAttribute,InstancedMesh,Mesh,Points,
  Matrix4,Color,Vector2,DoubleSide,ShaderMaterial,AdditiveBlending} from './vendor/three.module.min.js';

export const festivalSite=[46.27280244594566,41.825910436004946];
const tau=Math.PI*2,{sin,cos}=Math;
const around=(a,r,z)=>[r*cos(a),r*sin(a),z];
const circle=(n,fn)=>Array.from({length:n},(_,i)=>fn(i*tau/n,i));

// Local east/south/up coordinates. The fourth attribute selects a garment,
// a moving limb, or a vertex that follows the slope of the plaza.
class Facets {
  xyz=[];shade=[];role=0;
  face(a,b,c,hex,gain=1){
    this.xyz.push(...a,...b,...c);
    for(let i=0;i<3;i++)this.shade.push((hex>>16)*gain/255,(hex>>8&255)*gain/255,(hex&255)*gain/255,this.role);
  }
  band(a,b,tint,light=1){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length,v=(.88+.12*sin(i*tau/a.length-1.4))*light;
      this.face(a[i],a[j],b[j],tint,v);
      this.face(a[i],b[j],b[i],tint,v*.96);
    }
  }
  disk(o,rim,tint,light=1){
    rim.forEach((a,i)=>this.face(o,a,rim[(i+1)%rim.length],tint,light));
  }
  taper(x,y,z,h,r,top,tint,n=7,ratio=1){
    const rim=(w,k)=>circle(n,a=>[x+w*cos(a),y+w*ratio*sin(a),k]);
    const a=rim(r,z),b=rim(top,z+h);
    this.band(a,b,tint);this.disk([x,y,z+h],b,tint,1.07);
  }
  gem(x,y,z,r,tint,f=1,n=6){
    const edge=circle(n,a=>[x+r*cos(a),y+r*sin(a),z]);
    edge.forEach((p,i)=>{
      const q=edge[(i+1)%n],gain=1+.12*cos(i*tau/n+.6);
      this.face([x,y,z+r*f],p,q,tint,gain*1.13);
      this.face([x,y,z-r*f],q,p,tint,gain*.76);
    });
  }
  geometry(){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(this.xyz,3));
    g.setAttribute('shade',new Float32BufferAttribute(this.shade,4));
    return g;
  }
}

function square(scene,uniforms){
  let seed=2907;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const add=obj=>{obj.frustumCulled=false;scene.add(obj);return obj};
  const lights=[],colors=[];
  function lamp(p,hex,width,phase){
    lights.push(...p);
    colors.push((hex>>16)/255,(hex>>8&255)/255,(hex&255)/255,width,phase);
  }
  const fir=new Facets();
  const rim=(r,z)=>circle(64,a=>around(a,r,z));
  fir.role=1;
  fir.band(rim(10,-2.9),rim(10,.05),0x5a738b);
  fir.band(rim(10,.05),rim(9.82,.23),0x98b4cf);
  fir.disk([0,0,.23],rim(9.82,.23),0xe6f4ff);
  fir.band(rim(9.15,.232),rim(9.24,.232),0xb4cfe6);
  fir.band(rim(5.55,.235),rim(5.73,.235),0xc1d9ef);
  fir.disk([0,0,.24],rim(4.6,.24),0x90a9c3);
  fir.role=0;
  fir.taper(0,0,-.63,1.62,2.42,2.2,0x994455,20);
  fir.taper(0,0,.94,.15,2.25,2.25,0xffc36b,20);
  fir.taper(0,0,1,15,.61,.19,0x624334,12);
  const baubles=[0xff4356,0xffc14b,0x70f7ff,0xf875db,0xffedb2,0xf73948];
  for(let k=0;k<8;k++){
    const z=2.15+k*1.99,r=5.45-.56*k,n=42-k*2,phase=k*.84;
    const outline=circle(n,(a,i)=>{
      const spike=i%2===0;
      const radius=r*(spike?.97+rand()*.05:.86+rand()*.07);
      return [a+phase,radius,z+(spike?-.18:.26)+rand()*.25];
    });
    const skirt=outline.map(([a,w,h])=>around(a,w,h));
    const snow=outline.map(([a,w,h])=>around(a,w*.97,h+.12+rand()*.22));
    const mid=outline.map(([a,w,h])=>around(a,w*.61,z+1.43+(h-z)*.43));
    const top=outline.map(([a])=>around(a,k===7?.07:r*.20,z+(k===7?2.54:3.36)));
    fir.disk([0,0,z+.28],skirt,0x093a38);
    fir.band(skirt,snow,k%2?0x1e785b:0x15694e);
    fir.band(snow,mid,k%2?0x2f9b71:0x26a075);
    fir.band(mid,top,0x14664f);
    for(let i=0;i<n;i+=2){
      const j=(i+1)%n,l=(i+n-1)%n;
      const [a,w,h]=outline[i];
      const peak=around(a,w*.78,h+.89+rand()*.28);
      fir.face(snow[l],peak,snow[i],0xe2f8ff);
      fir.face(snow[i],peak,snow[j],0xb4d6e6);
      if(i%4===0){
        const p=around(a,w+.018,h-.19);
        fir.gem(...p,.19+rand()*.07,baubles[(i/4+k)%6],1.14,8);
        fir.taper(p[0],p[1],h-.05,.22,.047,.032,0xffd779,4);
      }
    }
    // Twin drooping golden strands follow the contour of each tier.
    const count=24+4*(7-k),loops=4+Math.floor((7-k)/2);
    const cord=(offset)=>circle(count,a=>{
      const dip=.33*(1+cos(loops*a+phase));
      return around(a+phase,r*(.74+dip*.23)+.14,z+1.30-dip+offset);
    });
    const line=cord(0);
    fir.band(line,cord(.065),0xffcc6b,1.22);
    line.forEach((p,i)=>{
      const hue=i%3===0?baubles[(k+i/3)%6]:0xffe2a1;
      lamp(p,hue,i%3===0?1.5:1.06,rand()*tau);
      fir.gem(...p,.105,hue,1,4);
    });
  }
  // Two faceted star faces make the topper legible on a full orbit.
  for(const angle of [.2,Math.PI*.5+.2]){
    const star=circle(10,(a,i)=>{
      const r=i%2?.72:1.64;
      return [cos(angle)*r*sin(a),sin(angle)*r*sin(a),19.58+r*cos(a)];
    });
    for(const side of [-1,1]){
      const pole=[-sin(angle)*side*.46,cos(angle)*side*.46,19.58];
      star.forEach((p,i)=>fir.face(p,star[(i+1)%10],pole,i%2?0xffcd42:0xfff6a1,1.12));
      lamp(pole,0xffc457,5.4,0);
    }
    star.forEach((p,i)=>{if(i%2===0)lamp(p,0xffce5c,1.75,0)});
  }

  const fragmentShader='varying vec3 ink;void main(){gl_FragColor=vec4(ink,1.);}';
  add(new Mesh(fir.geometry(),new ShaderMaterial({uniforms,side:DoubleSide,fragmentShader,
    vertexShader:`
      attribute vec4 shade; varying vec3 ink; uniform vec2 grade;
      void main(){
        vec3 p=position;
        p.z+=shade.w*dot(grade,p.xy);
        ink=shade.xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`
  })));

  // One shared winter outfit with per-person size, coat, hat, phase and gesture.
  const person=new Facets();
  person.disk([0,0,.009],circle(9,a=>around(a,.33,.009)),0xb6cbdf);
  person.role=1;
  for(const side of [-1,1]){
    person.taper(side*.126,0,.04,.67,.081,.11,0x293556);
    person.taper(side*.126,-.038,.01,.135,.098,.094,0x463846,6,1.51);
  }
  person.role=2;
  person.taper(0,0,.51,.65,.292,.233,0xffffff,8,.84);
  person.taper(0,0,1.16,.095,.233,.15,0xffffff,8);
  person.role=1;
  person.taper(0,0,1.16,.13,.245,.24,0xffdb85,8);
  person.taper(0,-.01,1.25,.31,.158,.201,0xe7ae8a,8);
  for(const side of [-1,1])person.gem(side*.078,-.168,1.43,.029,0x312339);
  person.taper(0,0,1.53,.074,.232,.229,0xfff9e2,9);
  person.role=2;
  person.taper(0,0,1.59,.16,.221,.119,0xffffff,9);
  person.role=1;
  person.gem(0,0,1.78,.096,0xfff9f7);
  for(const side of [-1,1]){
    person.role=side*3;
    person.taper(side*.232,0,.62,.53,.081,.105,0xffffff);
    person.gem(side*.232,0,.61,.108,0xffe6b0);
  }
  const coats=[0xc52f51,0xee7b2b,0x683baa,0x18969d,0x245b95,0x8d345e,0xefba34,0x307454];
  const crowd=add(new InstancedMesh(person.geometry(),new ShaderMaterial({
    uniforms,side:DoubleSide,fragmentShader,
    vertexShader:`
      uniform vec2 grade; uniform float tick;
      attribute vec4 shade; varying vec3 ink;
      void main(){
        vec3 p=position;
        float seed=float(gl_InstanceID)*2.39;
        float beat=tick*(3.65+.55*sin(seed))+seed;
        if(abs(shade.w)>2.5){
          float s=sign(shade.w);
          float a=s*(1.87+.75*sin(beat+s*1.8)+.49*cos(seed*s+1.));
          vec2 pivot=vec2(s*.232,1.12);
          p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*(p.xz-pivot)+pivot;
        }
        if(shade.w!=0.){
          p.x+=.045*p.z*sin(beat*.7);
          p.z+=pow(max(0.,sin(beat)),3.)*(.12+.1*sin(seed));
        }
        vec4 at=instanceMatrix*vec4(p,1.);
        at.z+=dot(grade,at.xy);
        ink=shade.xyz*(abs(shade.w)>1.5?instanceColor:vec3(1.));
        gl_Position=projectionMatrix*modelViewMatrix*at;
      }`
  }),48));
  const model=new Matrix4(),paint=new Color();
  for(let i=0;i<48;i++){
    const a=tau*(Math.floor(i/3)/16)+(i%3-1)*.137;
    const [x,y]=around(a,6.58+rand()*2.07,0);
    const size=i%3===1?.63+rand()*.15:.89+rand()*.14;
    model.makeScale(size,size,size);
    model.premultiply(new Matrix4().makeRotationZ(a-Math.PI*.5+(rand()-.5)*.91));
    model.setPosition(x,y,.24);
    crowd.setMatrixAt(i,model);
    paint.setHex(coats[Math.floor(rand()*coats.length)]).convertLinearToSRGB();
    crowd.setColorAt(i,paint);
  }
  const glow=new BufferGeometry();
  glow.setAttribute('position',new Float32BufferAttribute(lights,3));
  const rgba=[],phases=[];
  for(let i=0;i<colors.length;i+=5){rgba.push(...colors.slice(i,i+4));phases.push(colors[i+4])}
  glow.setAttribute('hue',new Float32BufferAttribute(rgba,4));
  glow.setAttribute('phase',new Float32BufferAttribute(phases,1));
  add(new Points(glow,new ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:AdditiveBlending,
    vertexShader:`
      uniform float tick,lens; attribute vec4 hue; attribute float phase; varying vec3 tint;
      void main(){
        vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);
        float size=lens*hue.w/max(.001,p.w);
        gl_PointSize=clamp(size,1.,110.);
        p.z-=.000015*p.w;
        gl_Position=p;
        tint=hue.rgb*(.78+.22*sin(phase+tick*3.1))*min(1.,size*.41);
      }`,
    fragmentShader:`varying vec3 tint; void main(){
      vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q);
      gl_FragColor=vec4(tint,(exp(-5.*d)*.44+exp(-38.*d)*.84)*(1.-smoothstep(.65,1.,d)));
    }`
  })));
  const snow=[],flakes=new BufferGeometry();
  for(let i=0;i<1550;i++)snow.push(...around(rand()*tau,32*Math.sqrt(rand()),34*rand()),rand());
  flakes.setAttribute('seed',new Float32BufferAttribute(snow,4));
  flakes.setAttribute('position',new Float32BufferAttribute(new Float32Array(snow.length/4*3),3));
  add(new Points(flakes,new ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float tick,lens; uniform vec2 grade; attribute vec4 seed;
      varying float opacity;
      void main(){
        vec3 p=seed.xyz;
        p.z=mod(p.z-tick*(1.52+seed.w*1.42),34.);
        p.xy+=vec2(1.32*sin(tick*.89+seed.y),cos(tick*.77+seed.x));
        float fade=smoothstep(0.,1.2,p.z)*(1.-smoothstep(27.,34.,p.z));
        p.z+=dot(grade,p.xy);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        float size=lens*(.093+.19*seed.w)/max(.01,gl_Position.w);
        gl_PointSize=clamp(size,1.,6.);
        opacity=.88*fade*min(1.,size)*(1.-smoothstep(19.,32.,length(p.xy)));
      }`,
    fragmentShader:`varying float opacity;void main(){
      vec2 q=gl_PointCoord-.5;
      gl_FragColor=vec4(.9,.965,1.,opacity*(1.-smoothstep(.025,.25,dot(q,q))));
    }`
  })));
}

export function festival(map,area,motion){
  const scene=new Scene(),[x,y]=area.local(festivalSite);
  const meter=ll=>maplibregl.MercatorCoordinate.fromLngLat(ll).meterInMercatorCoordinateUnits();
  const unit=meter(area.coords(0,0)),factor=meter(festivalSite)/unit;
  const east=area.coords(x+8,y),south=area.coords(x,y+8);
  const edge=circle(16,a=>[10*cos(a),10*sin(a),area.coords(x+10*cos(a),y+10*sin(a))]);
  const uniforms={grade:{value:new Vector2()},tick:{value:0},lens:{value:1}};
  let dirty=true,lastZ=0,zoom=-1;
  const invalidate=e=>{if(e.sourceId==='relief')dirty=true};
  map.on('sourcedata',invalidate);
  return {
    render(renderer,camera,t){
      const z=map.getZoom();
      if(z<12.5)return;
      if(dirty||Math.floor(z)!==zoom){
        const value=map.queryTerrainElevation(festivalSite);
        if(!value)return;
        lastZ=value*factor;
        const dx=((map.queryTerrainElevation(east)||value)*meter(east)/unit-lastZ)/8;
        const dy=((map.queryTerrainElevation(south)||value)*meter(south)/unit-lastZ)/8;
        uniforms.grade.value.set(dx,dy).clampLength(0,.28);
        // Keep the entire plaza on the uphill side of the DEM triangles.
        let lift=.13;
        for(const [u,v,p] of edge){
          const h=map.queryTerrainElevation(p);
          if(!h)continue;
          lift=Math.max(lift,h*meter(p)/unit-lastZ-u*uniforms.grade.value.x-v*uniforms.grade.value.y+.18);
        }
        scene.position.set(x,y,lastZ+Math.min(2.4,lift));
        zoom=Math.floor(z);dirty=false;
      }
      const m=camera.projectionMatrix.elements;
      const w=m[3]*x+m[7]*y+m[11]*lastZ+m[15];
      const r=Math.hypot(m[0],m[4],m[8]),s=Math.hypot(m[1],m[5],m[9]);
      if(w< -40||Math.abs(m[0]*x+m[4]*y+m[8]*lastZ+m[12])>w+46*(r+1)||
        Math.abs(m[1]*x+m[5]*y+m[9]*lastZ+m[13])>w+46*(s+1))return;
      if(!scene.children.length)square(scene,uniforms);
      uniforms.tick.value=motion?.matches?0:t;
      uniforms.lens.value=r*renderer.domElement.width*.5;
      renderer.render(scene,camera);
    },
    dispose(){
      map.off('sourcedata',invalidate);
      for(const m of scene.children){m.geometry.dispose();m.material.dispose();m.dispose?.()}
    }
  };
}

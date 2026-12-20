import {terrainSurface,surfaceShader} from './surface.js?v=59';
import {BackSide,Box3,BoxGeometry,BufferAttribute,BufferGeometry,Camera,Color,DoubleSide,
  Float32BufferAttribute,Frustum,InstancedMesh,InstancedBufferAttribute,InstancedBufferGeometry,
  Matrix4,Mesh,MeshBasicMaterial,Object3D,Points,Scene,ShaderMaterial,Sphere,Vector3} from './vendor/three.module.min.js';
import {BLOCK,loadWorld,heightAt,seed,groundSamples,inPlot} from './world-data.js?v=41';

// Never read the viewport's vector tiles for stationary objects. All meshes use
// the same fixed map coordinates, including the low-cost distant crowns.
function createShapes(){
  const shapes={};
  function shape(name,build){
    const p=[],c=[];
    function triangle(a,b,d,rgb,f){
      p.push(...a,...b,...d);
      for(let i=0;i<3;i++)c.push(...rgb.map(v=>v*f));
    }
    function crown(z,r,h,count,rgb,tip=0,angle=0){
      const point=(i,k,l)=>[k*Math.cos(angle+i*2*Math.PI/count),k*Math.sin(angle+i*2*Math.PI/count),l];
      for(let i=0;i<count;i++){
        const a=point(i,r,z),b=point(i+1,r,z),u=point(i,tip,z+h),v=point(i+1,tip,z+h);
        const f=.83+.21*Math.sin((i+.5)*2*Math.PI/count+angle-2.2);
        triangle(a,b,u,rgb,f);
        if(tip){triangle(u,b,v,rgb,f);triangle(u,v,[0,0,z+h*1.12],rgb,1.08)}
        if(z>.02)triangle(b,a,[0,0,Math.max(0,z-h*.42)],rgb,.53);
      }
    }
    build(crown,triangle);
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(p,3));
    g.setAttribute('tint',new Float32BufferAttribute(c,3));
    shapes[name]=g;
  }
  shape('pine',ring=>{
    ring(.17,.255,.48,6,[.09,.36,.27]);
    ring(.39,.206,.415,6,[.15,.48,.32],0,.47);
    ring(.6,.145,.4,6,[.31,.64,.38],0,.88);
  });
  shape('oak',ring=>{
    ring(.28,.29,.38,6,[.17,.43,.26],.24);
    ring(.58,.26,.34,6,[.36,.61,.28],.1,.36);
  });
  // Broad-leaf lowland crowns: a branching trunk and staggered overlapping lobes.
  shape('grove',(ring,tri)=>{
    ring(-.095,.047,.66,5,[.34,.206,.102],.028);
    function lobe(x,y,z,r,depth,hue,rot){
      function v(k,rho,lift){
        const a=rot+Math.PI*.4*k;
        return [x+Math.cos(a)*r*rho,y+Math.sin(a)*r*rho,z+depth*lift];
      }
      for(let i=0;i<5;i++){
        const a=v(i,1,0),b=v(i+1,1,0),d=v(i,.61,.72),e=v(i+1,.61,.72);
        const light=.84+.17*Math.sin(i*1.256+rot-2.1);
        tri(a,b,d,hue,light);tri(d,b,e,hue,light*.94);
        tri(d,e,[x,y,z+depth],hue,1.1);tri(b,a,[x,y,z-depth*.8],hue,.62*light);
      }
    }
    lobe(0,0,.675,.304,.34,[.33,.59,.21],.27);
    lobe(.194,-.108,.55,.236,.252,[.24,.51,.25],.71);
    lobe(-.162,-.108,.58,.261,.243,[.47,.66,.26],0);
    lobe(.015,.193,.547,.24,.237,[.17,.45,.205],.34);
  });
  shape('tuft',(ring,tri)=>{
    for(let i=0;i<5;i++){
      const a=i*2.4,x=Math.cos(a)*.28,y=Math.sin(a)*.28;
      tri([x-.13,y-.052,-.07],[x+.1,y+.02,-.07],[x*1.75,y*1.6,.34+.11*(i%3)],[.56,.78,.29],.84+.09*(i%4));
    }
  });
  shape('stone',ring=>ring(.10,.8,.6,5,[.49,.52,.43],.46));
  shape('grass',(ring,tri)=>{
    tri([-.46,0,-.08],[-.14,0,-.08],[-.61,.12,.79],[.51,.71,.28],1);
    tri([-.18,-.04,-.08],[.15,.01,-.08],[.1,0,1.05],[.68,.81,.34],1);
    tri([.04,-.1,-.08],[.32,.09,-.08],[.54,-.2,.64],[.32,.62,.25],1);
  });
  shape('flower',ring=>ring(.92,.19,.18,4,[1,.72,.26],.12));
  return shapes;
}

// A single physical instance record is (east, south, up, size) in metres.
function makeMesh(base,records,material){
  const geometry=new InstancedBufferGeometry();
  geometry.setAttribute('position',base.attributes.position);
  geometry.setAttribute('tint',base.attributes.tint);
  geometry.setAttribute('anchor',new InstancedBufferAttribute(new Float32Array(records),4));
  geometry.instanceCount=records.length/4;
  const mesh=new Mesh(geometry,material);
  mesh.frustumCulled=false;
  return mesh;
}

function topSidesBox(){
  const g=new BoxGeometry(),pos=g.attributes.position,idx=g.index.array,keep=[];
  for(let i=0;i<idx.length;i+=3){
    if(pos.getZ(idx[i])<-.49&&pos.getZ(idx[i+1])<-.49&&pos.getZ(idx[i+2])<-.49)continue;
    keep.push(idx[i],idx[i+1],idx[i+2]);
  }
  g.setIndex(keep);
  return g;
}

function addBuildings(data,scale,scene,surface,uniforms,live){
  const a=data.buildings;
  // MapLibre's Y-flipped Mercator projection reverses winding on closed boxes:
  // BackSide renders all 4 outer walls + roof with hardware backface culling ON (50% less fillrate),
  // and topSidesBox() omits the underground bottom face (-17% vertex invocations).
  const geo=live?topSidesBox():new BoxGeometry(),material=new MeshBasicMaterial({side:BackSide});
  const obj=new Object3D(),color=new Color(),roofs=[0xb06145,0x964e3b,0x537678,0xd58b59,0x758f87];
  // In live browser mode, partition buildings into 500m frustum-culled spatial chunks so
  // zoomed-in town views skip ~90% of off-screen building triangles (305k -> ~25k tris!).
  if(live){
    const CELL=500,buckets=new Map();
    for(let i=0;i<a.length;i+=5){
      const x=a[i],y=a[i+1],w=a[i+2],d=a[i+3],angle=a[i+4];
      if(data.valley&&Math.hypot(x-411.057,y-7972.012)<10)continue;
      if(data.plots?.some(p=>p.id==='meteo'&&Math.hypot(x-p.x,y-p.y)<23||
        p.id==='demidov'&&Math.hypot(x-p.x,y-p.y)<25))continue;
      const k=Math.floor(x/CELL)+Math.floor(y/CELL)*1024;
      let b=buckets.get(k);
      if(!b){b=[];buckets.set(k,b)}
      b.push([x,y,w,d,angle]);
    }
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,surface.uniforms,{lens:uniforms.lens});
      shader.vertexShader=surfaceShader+'\nattribute vec3 originalBase;\nuniform float lens;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvec4 bBase=projectionMatrix*modelViewMatrix*vec4(originalBase,1.);\nif(bBase.w>0.&&lens/bBase.w>=.32&&abs(bBase.x)<=bBase.w*1.35&&abs(bBase.y)<=bBase.w*1.35)transformed.z+=(floorAt(originalBase.xy,originalBase.z)-originalBase.z)/instanceMatrix[2].z;');
    };
    const chunks=[];
    for(const list of buckets.values()){
      const g=geo.clone();
      const ground=new InstancedBufferAttribute(new Float32Array(list.length*9),3);
      g.setAttribute('originalBase',ground);
      const homes=new InstancedMesh(g,material,list.length*3);
      let n=0;
      const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
      const put=(x,y,z,w,d,h,rotation,tint)=>{
        obj.position.set(x,y,z);obj.scale.set(w,d,h);obj.rotation.z=rotation;obj.updateMatrix();
        homes.setMatrixAt(n,obj.matrix);homes.setColorAt(n++,color.set(tint));
      };
      for(const [x,y,w,d,angle] of list){
        const z=heightAt(data,x,y)*scale,h=Math.min(16,4.5+Math.sqrt(w*d)*.15);
        if(x-w<min.x)min.x=x-w;if(y-d<min.y)min.y=y-d;if(z-4<min.z)min.z=z-4;
        if(x+w>max.x)max.x=x+w;if(y+d>max.y)max.y=y+d;if(z+h+4>max.z)max.z=z+h+4;
        for(let j=n;j<n+3;j++)ground.setXYZ(j,x,y,z);
        const roof=roofs[Math.abs(Math.round(x+y))%5];
        put(x,y,z+h*.42,w,d,h*1.16,angle,0xb7af92);
        put(x,y,z+h,w*1.06,d*1.05,h*.22,angle,roof);
        put(x-Math.sin(angle)*d*.21,y+Math.cos(angle)*d*.21,z+h*1.08,w*1.04,d*.55,h*.14,angle,color.set(roof).multiplyScalar(.65).getHex());
      }
      homes.count=n;homes.computeBoundingSphere();homes.frustumCulled=false;
      homes.userData.box=new Box3(min,max);
      scene.add(homes);chunks.push(homes);
    }
    geo.dispose();
    return {isGroup:true,chunks,material};
  }
  const ground=new InstancedBufferAttribute(new Float32Array(a.length/5*9),3);
  geo.setAttribute('originalBase',ground);
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,surface.uniforms,{lens:uniforms.lens});
    shader.vertexShader=surfaceShader+'\nattribute vec3 originalBase;\nuniform float lens;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvec4 bBase=projectionMatrix*modelViewMatrix*vec4(originalBase,1.);\nif(bBase.w>0.&&lens/bBase.w>=.32&&abs(bBase.x)<=bBase.w*1.35&&abs(bBase.y)<=bBase.w*1.35)transformed.z+=(floorAt(originalBase.xy,originalBase.z)-originalBase.z)/instanceMatrix[2].z;');
  };
  const homes=new InstancedMesh(geo,material,a.length/5*3);
  let n=0;
  function put(x,y,z,w,d,h,rotation,tint){
    obj.position.set(x,y,z);obj.scale.set(w,d,h);obj.rotation.z=rotation;obj.updateMatrix();
    homes.setMatrixAt(n,obj.matrix);homes.setColorAt(n++,color.set(tint));
  }
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
  for(let i=0;i<a.length;i+=5){
    const x=a[i],y=a[i+1],w=a[i+2],d=a[i+3],angle=a[i+4];
    if(data.valley&&Math.hypot(x-411.057,y-7972.012)<10)continue;
    // The surveyed alpine buildings have detailed timber-and-stone meshes.
    if(data.plots?.some(p=>p.id==='meteo'&&Math.hypot(x-p.x,y-p.y)<23||
      p.id==='demidov'&&Math.hypot(x-p.x,y-p.y)<25))continue;
    const z=heightAt(data,x,y)*scale,h=Math.min(16,4.5+Math.sqrt(w*d)*.15);
    if(x-w<min.x)min.x=x-w;if(y-d<min.y)min.y=y-d;if(z-4<min.z)min.z=z-4;
    if(x+w>max.x)max.x=x+w;if(y+d>max.y)max.y=y+d;if(z+h+4>max.z)max.z=z+h+4;
    for(let j=n;j<n+3;j++)ground.setXYZ(j,x,y,z);
    const roof=roofs[Math.abs(Math.round(x+y))%5];
    put(x,y,z+h*.42,w,d,h*1.16,angle,0xb7af92);
    put(x,y,z+h,w*1.06,d*1.05,h*.22,angle,roof);
    put(x-Math.sin(angle)*d*.21,y+Math.cos(angle)*d*.21,z+h*1.08,w*1.04,d*.55,h*.14,angle,color.set(roof).multiplyScalar(.65).getHex());
  }
  homes.count=n;homes.computeBoundingSphere();
  homes.userData.box=n?new Box3(min,max):null;
  scene.add(homes);
  return homes;
}

function detailMaterial(uniforms,ground,wind=true){
  return new ShaderMaterial({
    uniforms,transparent:true,side:DoubleSide,forceSinglePass:true,
    vertexShader:surfaceShader+`
      attribute vec4 anchor;
      attribute vec3 tint;
      uniform float clock, lens;
      varying vec4 shade;
      void main(){
        vec4 approx=projectionMatrix*vec4(anchor.xyz,1.);
        float ppm=lens/max(approx.w,.00001);
        float opacity=${ground?'smoothstep(.38,.78,ppm)':'smoothstep(.42,.56,ppm)'};
        if(approx.w<=0.||opacity<.003||abs(approx.x)>approx.w*1.18||abs(approx.y)>approx.w*1.18){
          gl_Position=vec4(2.,2.,2.,1.);shade=vec4(0.);return;
        }
        vec3 root=vec3(anchor.xy,floorAt(anchor.xy,anchor.z));
        float m=fract(anchor.x*.17371+anchor.y*.1371);
        float angle=m*6.283;
        float s=sin(angle),c=cos(angle);
        vec3 local=position;
        local.xy=mat2(c,-s,s,c)*local.xy;
        ${wind?'local.x+=position.z*position.z*.009*sin(clock+angle);':''}
        gl_Position=projectionMatrix*vec4(root+local*anchor.w,1.);
        shade=vec4(tint*(.83+.32*m),opacity);
      }`,
    fragmentShader:`varying vec4 shade;
      void main(){if(shade.a<.003)discard;gl_FragColor=shade;}`
  });
}

function canopyMaterial(uniforms){
  return new ShaderMaterial({
    uniforms,transparent:true,depthWrite:true,
    vertexShader:surfaceShader+`
      uniform float lens,ratio,pointBoost;
      attribute float crown;
      varying vec3 tone;
      varying float alpha;
      void main(){
        vec3 raw=vec3(position.xy,position.z*.25);
        vec4 base=projectionMatrix*vec4(raw,1.);
        if(base.w<=0.||abs(base.x)>base.w*1.08||abs(base.y)>base.w*1.12){
          gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;alpha=0.;return;
        }
        float ppm=lens/base.w;
        if(ppm>=.56){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;alpha=0.;return;}
        vec3 root=ppm>=.38?vec3(raw.xy,floorAt(raw.xy,raw.z)):raw;
        float q=fract(raw.x*.17371+raw.y*.1371);
        float height=10.+14.*crown;
        gl_Position=projectionMatrix*vec4(root+vec3(0.,0.,height*.51),1.);
        float size=ppm*ratio*height*.58*pointBoost;
        gl_PointSize=max(pointBoost>1.1?1.8:1.,size);
        alpha=min(1.,size*size)*(1.-smoothstep(.42,.56,ppm));
        tone=mix(vec3(.08,.31,.23),vec3(.37,.57,.22),q*q);
      }`,
    fragmentShader:`
      varying vec3 tone;
      varying float alpha;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=dot(p,p);
        if(d>1.||alpha<.003)discard;
        gl_FragColor=vec4(tone*(1.14-.29*p.x-.15*p.y-.21*d),alpha);
      }`
  });
}

function bounds(data,cell,scale){
  const x=cell.x,y=cell.y;
  let min=Infinity,max=-Infinity;
  for(let i=0;i<=BLOCK;i+=24)for(let j=0;j<=BLOCK;j+=24){
    const z=heightAt(data,x+i,y+j)*scale;
    min=Math.min(min,z);max=Math.max(max,z);
  }
  return new Box3(new Vector3(x-10,y-10,min-64),new Vector3(x+BLOCK+10,y+BLOCK+10,max+85));
}

export function woodland(map,origin,motion,area,preparedWorld){
  const scene=new Scene(),camera=new Camera(),unit=origin.meterInMercatorCoordinateUnits();
  const world=new Matrix4().makeTranslation(origin.x,origin.y,0).scale({x:unit,y:unit,z:unit});
  const scale=area.exaggeration,frustum=new Frustum();
  const sizes={rocho:[8,7],meteo:[10,9],demidov:[15,10]};
  const plots=(area.quests||[]).filter(q=>sizes[q.id]).map(q=>{
    const [x,y]=area.local(q.ll),[w,d]=sizes[q.id];
    return {id:q.id,x,y,w,d};
  });
  plots.push({id:'ninoskhevi',x:7,y:-13,w:43,d:42});
  const surface=terrainSurface(map,origin);
  const uniforms={...surface.uniforms,lens:{value:1},ratio:{value:1},clock:{value:0},pointBoost:{value:1}};
  const shapes=createShapes(),leaf=detailMaterial(uniforms,false),soil=detailMaterial(uniforms,true),
    rock=detailMaterial(uniforms,true,false),far=canopyMaterial(uniforms);
  const batches=[],resident=new Set();
  let farLodMesh=null,midLodMeshes=null;
  let worker,data,positions,crowns,buildings,disposed=false,frame=0,lastView,pendingMeshes=false,warmQueue=[];
  let lastWidth=0;
  const materialize=(entry,components,mat)=>{
    entry.meshes=[];
    for(const [shape,list] of Object.entries(components)){
      if(!list.length)continue;
      const mesh=makeMesh(shapes[shape],list,shape==='stone'?rock:mat);
      entry.meshes.push(mesh);scene.add(mesh);
    }
    resident.add(entry);
  };
  const inBorder=(x,y)=>{if(!area.inside||!area.coords)return true;const p=area.coords(x,y);return area.inside(p.lng,p.lat)};
  const standAllInside=box=>{
    if(!box||!area.inside||!area.coords)return true;
    const {min,max}=box;
    return inBorder(min.x,min.y)&&inBorder(max.x,min.y)&&inBorder(min.x,max.y)&&inBorder(max.x,max.y);
  };
  function detailedTrees(stand){
    const pine=[],oak=[],grove=[],p=data.points;
    const check=!standAllInside(stand.box);
    for(let i=stand.start;i<stand.end;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2]/4;
      if(check&&!inBorder(x,y))continue;
      const h=10+14*data.heights8[i/3]/255;
      if(i>=stand.orchard||z<740*scale){
        grove.push(x,y,z,i>=stand.orchard?h*.62:h);continue;
      }
      ((seed(x,y)>>>16)<42000?pine:oak).push(x,y,z,h);
    }
    materialize(stand,{pine,oak,grove},leaf);
  }
  function ground(cell){
    const stone=[],grass=[],flower=[],tuft=[];
    const check=!standAllInside(cell.box);
    groundSamples(data,cell,(x,y,r,meadow)=>{
      if(inPlot(plots,x,y)||(check&&!inBorder(x,y)))return;
      const z=heightAt(data,x,y)*scale;
      const size=.44+.95*((r&255)/255);
      if(z>2250*scale){if((r&31)<3)stone.push(x,y,z,size);return}
      if(meadow){tuft.push(x,y,z,size);if(r>44000)flower.push(x,y,z,size*.82)}
      else if(r<11500)stone.push(x,y,z,size);
      else{
        grass.push(x,y,z,size);
        if(r>57700)flower.push(x,y,z,size);
      }
    });
    materialize(cell,{stone,grass,flower,tuft},soil);
  }
  function init(d){
    if(disposed)return;
    data=d;
    area.world=d;area.soundUpdate?.()
    positions=new BufferAttribute(data.points,3);
    crowns=new BufferAttribute(data.heights8,1,true);
    for(const stand of data.stands){
      stand.box=new Box3();
      for(const cell of stand.cells){
        cell.box=bounds(data,cell,scale);
        stand.box.union(cell.box);
      }
    }
    buildings=addBuildings(data,scale,scene,surface,uniforms,typeof map.getZoom==='function');
    // Build compact overview & mid-zoom canopy LODs (same lush full-coverage forest
    // visually with 7x fewer GL_POINTS on ANGLE/D3D11 integrated GPUs like Intel UHD).
    if(typeof map.getZoom==='function'){
      const makeLod=stride=>{
        const total=Math.floor((data.points.length/3)/stride);
        const pos=new Float32Array(total*3),cr=new Uint8Array(total);
        const src=data.points,sc=data.heights8;
        for(let i=0,j=0;i<total;i++,j+=stride){
          pos[i*3]=src[j*3];pos[i*3+1]=src[j*3+1];pos[i*3+2]=src[j*3+2];
          cr[i]=sc[j];
        }
        const g=new BufferGeometry();
        g.setAttribute('position',new BufferAttribute(pos,3));
        g.setAttribute('crown',new BufferAttribute(cr,1,true));
        g.boundingSphere=new Sphere(new Vector3(),60000);
        const m=new Points(g,far);m.frustumCulled=false;m.visible=false;
        scene.add(m);return m;
      };
      farLodMesh=makeLod(7); // ~364k points at overview (7x faster!)
      // Partition mid-zoom LOD (~850k points) into 6km spatial chunks for fast frustum culling!
      const MID_CELL=6000,midMap=new Map(),src=data.points,sc=data.heights8,nPts=src.length/3;
      for(let j=0;j<nPts;j+=3){
        const x=src[j*3],y=src[j*3+1],z=src[j*3+2];
        const k=Math.floor(x/MID_CELL)+Math.floor(y/MID_CELL)*256;
        let b=midMap.get(k);
        if(!b){b={p:[],c:[],min:new Vector3(Infinity,Infinity,Infinity),max:new Vector3(-Infinity,-Infinity,-Infinity)};midMap.set(k,b)}
        b.p.push(x,y,z);b.c.push(sc[j]);
        const wz=z*.25;
        if(x<b.min.x)b.min.x=x;if(y<b.min.y)b.min.y=y;if(wz-20<b.min.z)b.min.z=wz-20;
        if(x>b.max.x)b.max.x=x;if(y>b.max.y)b.max.y=y;if(wz+40>b.max.z)b.max.z=wz+40;
      }
      midLodMeshes=[];
      for(const b of midMap.values()){
        const g=new BufferGeometry();
        g.setAttribute('position',new BufferAttribute(new Float32Array(b.p),3));
        g.setAttribute('crown',new BufferAttribute(new Uint8Array(b.c),1,true));
        g.boundingSphere=new Sphere(new Vector3(),60000);
        const m=new Points(g,far);m.frustumCulled=false;m.visible=false;
        m.userData.box=new Box3(b.min,b.max);
        scene.add(m);midLodMeshes.push(m);
      }
    }
    map.fire?.("groundready");
    map.triggerRepaint();
  }
  let retries=0;
  function fallback(){
    worker?.terminate();worker=null;
    if(disposed)return;
    loadWorld(scale,plots).then(init).catch(e=>{
      if(disposed)return;
      if(retries++<3){setTimeout(fallback,400*retries);return}
      console.error('Landscape data unavailable',e);
    });
  }
  if(preparedWorld)init(preparedWorld);
  else try{
    worker=new Worker(new URL('./world-data.js?v=41',import.meta.url),{type:'module'});
    worker.onmessage=e=>{
      if(e.data.error){fallback();return}
      worker.terminate();worker=null;init(e.data);
    };
    worker.onerror=fallback;
    worker.postMessage({exaggeration:scale,plots});
  }catch{fallback()}

  // Adjacent ranges share one immutable position buffer. Only draw commands
  // change as the frustum moves. No sampling, generation, or reordering here.
  function range(slot,start,end){
    if(!batches[slot]){
      const geo=new BufferGeometry();
      geo.setAttribute('position',positions);
      geo.setAttribute('crown',crowns);
      // Already culled by stand. Avoid scanning the whole region to sort each range.
      geo.boundingSphere=new Sphere(new Vector3(),60000);
      const mesh=new Points(geo,far);
      mesh.frustumCulled=false;
      batches.push(mesh);scene.add(mesh);
    }
    const m=batches[slot];m.visible=true;
    m.geometry.setDrawRange(start/3,(end-start)/3);
  }
  function release(entry){
    for(const m of entry.meshes){scene.remove(m);m.geometry.dispose()}
    entry.meshes=null;resident.delete(entry);
  }
  function updateView(){
    frame++;
    pendingMeshes=false;
    const easing=!!map.isEasing?.();
    const live=typeof map.getZoom==='function';
    const zoom=live?map.getZoom():99;
    const deadline=live?performance.now()+(easing?1.6:map.isMoving?.()?2.4:3.6):Infinity;
    let builtTrees=0,builtGround=0;
    const matrix=camera.projectionMatrix,e=matrix.elements;
    frustum.setFromProjectionMatrix(matrix);
    const lens=uniforms.lens.value=lastWidth*.5*Math.hypot(e[0],e[4],e[8]);
    function closest(box){
      const {min:a,max:b}=box;
      return e[15]+e[3]*(e[3]>0?a.x:b.x)+e[7]*(e[7]>0?a.y:b.y)+e[11]*(e[11]>0?a.z:b.z);
    }
    function farthest(box){
      const {min:a,max:b}=box;
      return e[15]+e[3]*(e[3]>0?b.x:a.x)+e[7]*(e[7]>0?b.y:a.y)+e[11]*(e[11]>0?b.z:a.z);
    }
    if(live&&buildings){
      if(buildings.isGroup){
        const show=zoom>=11.2;
        for(let i=0;i<buildings.chunks.length;i++){
          const ch=buildings.chunks[i];
          ch.visible=show&&frustum.intersectsBox(ch.userData.box);
        }
      }else if(buildings.userData.box){
        buildings.visible=zoom>=11.2&&frustum.intersectsBox(buildings.userData.box);
      }
    }
    const useFar=live&&farLodMesh&&zoom<11.35;
    const useMid=live&&midLodMeshes&&!useFar&&zoom<12.35;
    if(farLodMesh)farLodMesh.visible=useFar;
    if(midLodMeshes){
      for(let i=0;i<midLodMeshes.length;i++){
        const m=midLodMeshes[i];
        m.visible=useMid&&frustum.intersectsBox(m.userData.box);
      }
    }
    uniforms.pointBoost.value=useFar?1.95:useMid?1.42:1;
    if(useFar||useMid){
      for(let i=0;i<batches.length;i++)batches[i].visible=false;
      for(const entry of resident)for(const mesh of entry.meshes)mesh.visible=false;
      return;
    }
    let first=-1,last=0,slot=0;
    for(const s of data.stands){
      if(!frustum.intersectsBox(s.box))continue;
      const nearReady=!!s.meshes&&farthest(s.box)<lens/.58;
      if(s.end>s.start&&(!live||!nearReady)){
        if(first<0)first=s.start;
        if(s.start>last+2048&&last>first){range(slot++,first,last);first=s.start}
        last=s.end;
      }
      // Prepare the near representation outside its fade band. The far pass
      // references every same root until the detailed mesh is fully opaque.
      if(closest(s.box)>lens/.41)continue;
      if(s.end>s.start){
        if(!s.meshes){
          if(builtTrees>0&&performance.now()>deadline){pendingMeshes=true;continue}
          detailedTrees(s);builtTrees++;
        }
        s.used=frame;
      }
      for(const cell of s.cells){
        if(closest(cell.box)>lens/.37||!frustum.intersectsBox(cell.box))continue;
        if(!cell.meshes){
          if(easing||(builtGround>0&&performance.now()>deadline)){pendingMeshes=true;continue}
          ground(cell);builtGround++;
        }
        cell.used=frame;
      }
    }
    if(first>=0&&last>first)range(slot++,first,last);
    for(;slot<batches.length;slot++)batches[slot].visible=false;
    for(const entry of resident){
      const visible=entry.used===frame;
      for(const mesh of entry.meshes)mesh.visible=visible;
      // Offscreen GPU buffers can be released. The catalogue itself is never evicted.
      if(!visible&&resident.size>160&&frame-entry.used>60)release(entry);
    }
  }

  function warmAt(ll){
    if(!data||!area.local)return;
    const [tx,ty]=area.local(ll);
    warmQueue=[];
    for(const s of data.stands){
      const b=s.box;
      if(!b||tx<b.min.x-320||tx>b.max.x+320||ty<b.min.y-320||ty>b.max.y+320)continue;
      if(s.end>s.start&&!s.meshes)warmQueue.push({kind:'tree',entry:s});
      for(const c of s.cells){
        if(!c.meshes&&tx>=c.box.min.x-190&&tx<=c.box.max.x+190&&ty>=c.box.min.y-190&&ty<=c.box.max.y+190){
          warmQueue.push({kind:'ground',entry:c});
        }
      }
    }
    if(warmQueue.length)map.triggerRepaint?.();
  }
  function stepWarm(){
    if(!warmQueue.length)return;
    const deadline=performance.now()+2.6;
    let built=0;
    while(warmQueue.length&&(built===0||performance.now()<deadline)){
      const item=warmQueue.shift();
      if(item.entry.meshes)continue;
      if(item.kind==='tree')detailedTrees(item.entry);
      else ground(item.entry);
      item.entry.used=frame+2;
      built++;
    }
  }
  return {
    surface,
    warmAt,
    pending(){return !data||pendingMeshes||warmQueue.length>0},
    render(renderer,matrix,version){
      if(!data)return;
      const key=version!==undefined?version:matrix;
      if(!map.getZoom||map.getZoom()>=12.2)surface.update(key);
      stepWarm();
      const canvas=renderer.domElement;
      if(resident.size)uniforms.clock.value=motion.matches?0:performance.now()*.0016;
      uniforms.ratio.value=canvas.width/Math.max(1,canvas.clientWidth);
      if(lastView!==key||lastWidth!==canvas.clientWidth||pendingMeshes){
        lastView=key;lastWidth=canvas.clientWidth;
        camera.projectionMatrix.fromArray(matrix).multiply(world);
        updateView();
      }
      renderer.render(scene,camera);
    },
    dispose(){
      surface.dispose();disposed=true;worker?.terminate();
      for(const entry of resident)release(entry);
      for(const m of batches)m.geometry.dispose();
      if(farLodMesh)farLodMesh.geometry.dispose();
      if(midLodMeshes)for(const m of midLodMeshes)m.geometry.dispose();
      if(buildings){
        if(buildings.isGroup){
          for(const ch of buildings.chunks){ch.dispose();ch.geometry.dispose()}
          buildings.material.dispose();
        }else{buildings.dispose();buildings.geometry.dispose();buildings.material.dispose()}
      }
      for(const g of Object.values(shapes))g.dispose();
      far.dispose();leaf.dispose();soil.dispose();rock.dispose();
    }
  };
}

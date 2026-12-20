import {sky} from './sky.js?v=81';
import {clouds} from './clouds.js?v=81';
import {festival} from './festival.js?v=52';
import {countryside} from './countryside.js?v=82';
import {livingValley} from './living-valley.js?v=82';
import {bridges} from './bridges.js?v=77';
import {trails3d} from './trails3d.js?v=78';
import {visibility} from './visibility.js?v=41';
import {landmarks} from './landmarks.js?v=74';
import {activity} from './life.js?v=81';
import {woodland} from './forest.js?v=81';
import {
  AmbientLight, BufferAttribute, BufferGeometry, ConeGeometry, DirectionalLight,
  DoubleSide, Group, HemisphereLight, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, Camera, Vector3, Matrix4, Scene, InstancedMesh, TorusGeometry, WebGLRenderer,
} from './vendor/three.module.min.js';

const curtain = [
  [-.42,2.99,-.57, .48,2.99,-.57],
  [-.46,2.83,-.02, .50,2.84,-.02],
  [-.42,2.42,.18, .46,2.40,.18],
  [-.39,1.55,.33, .42,1.55,.33],
  [-.38,.67,.67, .40,.67,.67],
  [-.62,.32,.92, .55,.32,.92],
];

// The marker and the rendered water share the same geometry and perspective.
export function projectCrest(projection,halfWidth,halfHeight,point=new Vector3()){
  const lip=curtain[0],foot=curtain.at(-1);
  point.set((lip[0]+lip[3])/2,lip[1],lip[2]).applyMatrix4(projection);
  const x=halfWidth*(1+point.x),y=halfHeight*(1-point.y);
  function distanceTo(a,b,c){
    point.set(a,b,c).applyMatrix4(projection);
    return Math.hypot(x-halfWidth*(1+point.x),y-halfHeight*(1-point.y));
  }
  // Looking up the gorge can foreshorten the cascade. Its width still counts.
  const length=distanceTo((foot[0]+foot[3])/2,foot[1],foot[2]);
  const width=2*distanceTo(lip[0],lip[1],lip[2]);
  const t=Math.max(0,Math.min(1,(Math.max(length,2*width)-12)/14));
  return {x,y,opacity:1-t*t*(3-2*t)};
}
export function waterfallTransform(origin){
  // In the model the water drops from y=2.99 to y=0.32.
  const scale=origin.meterInMercatorCoordinateUnits()*68/(2.99-.32);
  const basis = new Matrix4()
    .scale({ x: scale, y: -scale, z: scale })
    .multiply(new Matrix4().makeRotationX(Math.PI/2))
    .multiply(new Matrix4().makeRotationY(-.59))
    .multiply(new Matrix4().makeTranslation(0, -.35, -.86));
  return new Matrix4().makeTranslation(origin.x,origin.y,origin.z).multiply(basis);
}
export function mountWaterfall(map,origin,motion,area){
  const scene=new Scene(), camera=new Camera();
  const modelMatrix=waterfallTransform(origin);
  const anchor=new Vector3(),pt=new Vector3(),corners=[];
  for(const x of [-1.9,1.9])for(const y of [0,3.55])for(const z of [-1.4,1.6])corners.push(new Vector3(x,y,z));
  let inView=false,span=0;
  function projectModel(matrix){
    const w=canvas.clientWidth*.5,h=canvas.clientHeight*.5;
    camera.projectionMatrix.fromArray(matrix).multiply(modelMatrix);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    anchor.set(0,.35,.86).applyMatrix4(camera.projectionMatrix);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const v of corners){
      pt.copy(v).applyMatrix4(camera.projectionMatrix);
      const x=w*(1+pt.x),y=h*(1-pt.y);
      left=Math.min(x,left);right=Math.max(x,right);
      top=Math.min(y,top);bottom=Math.max(y,bottom);
    }
    span=Math.max(right-left,bottom-top);
    inView=camera.projectionMatrix.elements[15]>0&&anchor.z>=-1&&right>=-40&&left<=2*w+40&&bottom>=-40&&top<=2*h+40;
    if(inView)area.projectFalls(w*(1+anchor.x),h*(1-anchor.y),top,bottom,left,right,
      projectCrest(camera.projectionMatrix,w,h,pt));
    else area.projectFalls(-1000,-1000,-1000,-1000,-1000,-1000);
  }
  scene.add(new HemisphereLight(0xdaf9ff, 0x343d26, 2.25), new AmbientLight(0xd5edd1, .36));
  const sun = new DirectionalLight(0xffecc7, 2.35);
  sun.position.set(-4, 7, 5);
  scene.add(sun);
  const edgeLight = new DirectionalLight(0x6bf4e6, .65);
  edgeLight.position.set(3, 3, -4);
  scene.add(edgeLight);

  const island = new Group();
  scene.add(island);
  const stone = new IcosahedronGeometry(1, 0);
  const cliff = new IcosahedronGeometry(1, 1);
  const pine = new ConeGeometry(1, 1, 5);
  const rockMaterials = [0x526366, 0x627574, 0x364b4c, 0x71827b]
    .map(color => new MeshStandardMaterial({ color, flatShading: true, roughness: .88 }));
  const greens = [0x8cae4b, 0x557738, 0x365e3b, 0x749752]
    .map(color => new MeshStandardMaterial({ color, flatShading: true }));
  const surfaceMaterial = new MeshStandardMaterial({
    color: 0x51e4d9, emissive: 0x0f9692, emissiveIntensity: .55, roughness: .48, side: DoubleSide,
  });
  const foamMaterial = new MeshBasicMaterial({ color: 0xc6fff0 });

  const fixed=new Map(), placement=new Object3D();
  const matte=new MeshStandardMaterial({flatShading:true,roughness:.88});
  function piece(geometry, material, position, scale, angle = 0) {
    if(geometry===pine||geometry===cliff||geometry===stone){
      let batch=fixed.get(geometry);
      if(!batch){
        batch=new InstancedMesh(geometry,matte,16);batch.count=0;
        fixed.set(geometry,batch);island.add(batch);
      }
      placement.position.set(...position);placement.scale.set(...scale);
      placement.rotation.y=angle;placement.updateMatrix();
      batch.setMatrixAt(batch.count,placement.matrix);
      batch.setColorAt(batch.count++,material.color);
      return;
    }
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.rotation.y = angle;
    island.add(mesh);
    return mesh;
  }

  // Taper the pool toward the downstream waterway. The outer fan
  // disappears under the graded stream bed, with no vertical wall.
  const basin=new BufferGeometry(),bed=[],indices=[],hues=[];
  for(const [radius,hue,level] of [[0,[.025,.31,.36],.352],[.6,[.05,.56,.6],.351],[.91,[.18,.75,.71],.347],[1,[.19,.48,.46],.323]]){
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24,r=radius*(1+.078*Math.sin(a*3)+.045*Math.cos(a*7)+.045*Math.sin(a*11));
      const k=bed.length/3,j=k+(i===47?-47:1);
      bed.push(.05+r*Math.cos(a)*1.16,level,.78+r*Math.sin(a)*.87);
      hues.push(...hue);
      if(radius)indices.push(k-48,k,j,j,j-48,k-48);
    }
  }
  basin.setAttribute('position',new BufferAttribute(new Float32Array(bed),3));
  basin.setAttribute('color',new BufferAttribute(new Float32Array(hues),3));basin.setIndex(indices);
  piece(basin,new MeshBasicMaterial({vertexColors:true,side:DoubleSide}),[0,0,0],[1,1,1]);
  const columns = [
    [-1.17,.80,-.35,.67,.92,.63,2],
    [-.96,1.67,-.57,.62,1.37,.66,0],
    [-.66,2.30,-.70,.64,1.03,.65,1],
    [.25,1.62,-.68,1.03,1.65,.69,0],
    [.90,1.07,-.31,.65,1.12,.62,2],
    [.86,1.85,-.70,.57,.95,.50,1],
    [.20,2.78,-.94,.85,.56,.58,3],
    [-1.28,.31,.25,.61,.50,.58,3],
    [1.31,.36,.43,.49,.55,.48,2],
    [-.86,.30,1.28,.49,.36,.40,0],
    [1.14,.22,1.19,.37,.30,.33,1],
  ];
  columns.forEach(([x,y,z,w,h,d,m], index) =>
    piece(index < 7 ? cliff : stone, rockMaterials[m], [x,y,z], [w,h,d], index * .86)
  );
  piece(stone, greens[0], [-.8,2.97,-.70], [.65,.25,.55], .3);
  piece(stone, greens[1], [.69,2.53,-.83], [.59,.24,.52], .6);
  piece(stone, greens[0], [-1.22,1.63,-.26], [.44,.15,.38], .7);
  piece(stone, greens[3], [1.14,1.18,-.06], [.40,.17,.31], .1);
  piece(stone, greens[1], [-1.32,.70,.59], [.40,.18,.30], .6);
  piece(stone, greens[0], [1.35,.65,.75], [.29,.14,.29], .85);

  for (const [x,y,z,size] of [[-.99,3.08,-.84,.52],[-.62,3.07,-.96,.44],[.85,2.67,-.92,.46],[-1.32,1.72,-.28,.36],[1.20,1.25,-.12,.33]]) {
    piece(pine, greens[2], [x,y+size*.37,z], [size*.33,size*.85,size*.33], .28);
    piece(pine, greens[3], [x,y+size*.66,z], [size*.25,size*.65,size*.25], .18);
  }

  const waterfall = new BufferGeometry();
  waterfall.setAttribute('position', new BufferAttribute(new Float32Array(curtain.flat()), 3));
  const faces = [];
  for (let t = 0; t < curtain.length - 1; t += 1) {
    const v = t * 2;
    faces.push(v, v+1, v+2, v+1, v+3, v+2);
  }
  waterfall.setIndex(faces);
  waterfall.computeVertexNormals();
  piece(waterfall, surfaceMaterial, [0,0,0], [1,1,1]);

  const streaks = new InstancedMesh(new IcosahedronGeometry(1,0), foamMaterial, 18);
  const spray = new InstancedMesh(new IcosahedronGeometry(1,0), foamMaterial, 14);
  streaks.frustumCulled = false;
  spray.frustumCulled = false;
  island.add(streaks, spray);
  const ripples = [0,1].map(() => {
    const wave = piece(new TorusGeometry(1,.025,4,24), new MeshBasicMaterial({
      color: 0xa1fff2, transparent: true, opacity: .45, depthWrite: false,
    }), [.07,.363,.86], [1,1,1]);
    wave.rotation.x = -Math.PI/2;
    return wave;
  });
  const transform = new Object3D();
  function animateWater(seconds) {
    for (let i = 0; i < streaks.count; i += 1) {
      const t = (seconds*.89 + i*.371) % 1;
      const x = -.35 + (i*37 % 83)*.0084;
      const segment = Math.min(curtain.length-2, Math.floor(t*(curtain.length-1)));
      const along = t*(curtain.length-1)-segment;
      const a = curtain[segment], b = curtain[segment+1];
      transform.position.set(x, a[1]+(b[1]-a[1])*along, a[2]+(b[2]-a[2])*along+.047);
      transform.scale.set(.023,.045+Math.sin(Math.PI*t)*.15,.018);
      transform.updateMatrix();
      streaks.setMatrixAt(i,transform.matrix);
    }
    for (let i = 0; i < spray.count; i += 1) {
      const t = (seconds*1.13 + i*.413) % 1;
      const angle = i*2.39996;
      transform.position.set(Math.cos(angle)*(.13+t*.62),.37+.33*Math.sin(Math.PI*t),.87+Math.sin(angle)*(.15+t*.39));
      transform.scale.setScalar(.035+.046*Math.sin(Math.PI*t));
      transform.updateMatrix();
      spray.setMatrixAt(i,transform.matrix);
    }
    streaks.instanceMatrix.needsUpdate = true;
    spray.instanceMatrix.needsUpdate = true;
    for (const [index, ripple] of ripples.entries()) {
      const t = (seconds*.7 + index*.5) % 1;
      ripple.scale.set(.16+t*.94,.09+t*.43,1);
      ripple.material.opacity = (1-t)*.58;
    }
  }
  animateWater(0);


  const forest=woodland(map,origin,motion,area),life=activity(map,origin,area);
  area.warmForest=forest.warmAt;
  const flying=sky(map,area,motion),cloudDeck=clouds(map,area,motion),holiday=festival(map,area,motion);
  const valley=countryside(map,area,forest.surface),living=livingValley(map,area,forest.surface),crossings=bridges(map,area,forest.surface),paths3d=trails3d(map,area,forest.surface);
  const localCamera=new Camera(),metre=origin.meterInMercatorCoordinateUnits();
  const localToMap=new Matrix4().makeTranslation(origin.x,origin.y,0).scale({x:metre,y:metre,z:metre});
  const canvas=map.getCanvas();
  let renderer,occlusion,refresh=true;
  const legend=landmarks(map,area,canvas);
  const density=[.48,.6,.75,.88,1];
  const baseDpr=Math.min(1.5,devicePixelRatio||1);
  const dprSteps=baseDpr>1.25?[1,1.25,baseDpr]:baseDpr>1?[1,baseDpr]:[baseDpr];
  let dprIdx=dprSteps.length-1,lowStreak=0,highStreak=0;
  let tier=3,matrix=new Float64Array(16),hasMatrix=false,viewId=0,width=0,height=0,frames=0,started=0,fast=0;
  const counter=document.querySelector('#fps');
  let show=localStorage.getItem('fps')==='1';
  function display(rate){
    if(!counter)return;
    counter.setAttribute('aria-pressed',String(show));
    counter.textContent=show?(rate??'··')+' FPS':'FPS';
    counter.dataset.low=String(show&&rate!=null&&rate<40);
  }
  display();if(counter)counter.onclick=()=>{show=!show;localStorage.setItem('fps',show?'1':'0');display();request()};
  function sample(now){
    if(!started){started=now;frames=0}

    if(now-started>=1000){
      const rate=Math.round(frames*1000/(now-started));
      display(rate);frames=0;started=now;
      fast=rate>54?fast+1:0;
      if(rate<43&&rate>2&&tier>0){tier--}
      else if(fast>=6&&tier<4){fast=0;tier++}
      // Dynamic Adaptive Resolution Scaling (DRS): maintain locked 60 FPS on mobile/integrated GPUs
      if(dprSteps.length>1){
        if(rate<48&&rate>4){
          highStreak=0;
          if(++lowStreak>=2&&dprIdx>0){lowStreak=0;map.setPixelRatio(dprSteps[--dprIdx])}
        }else if(rate>=57){
          lowStreak=0;
          if(++highStreak>=5&&dprIdx<dprSteps.length-1){highStreak=0;map.setPixelRatio(dprSteps[++dprIdx])}
        }else{lowStreak=0;highStreak=0}
      }
    }
    frames++;
  }
  function request(){if(!document.hidden)map.triggerRepaint()}
  function resume(){started=0;request()}
  document.addEventListener('visibilitychange',resume);
  motion.addEventListener('change',resume);

  // MapLibre draws its DEM first. Render into that same framebuffer while the
  // 3D depth range and projection are still active. Never clear between scenes.
  map.addLayer({
    id:'ninoskhevi-waterfall',type:'custom',renderingMode:'3d',
    onAdd(map,gl){
      renderer=new WebGLRenderer({canvas,context:gl});
      renderer.autoClear=false;
      occlusion=visibility(gl);
      map.on("groundready",occlusion.invalidate);
    },
    render(gl,options){
      if(!canvas.clientWidth||!canvas.clientHeight||gl.isContextLost())return;
      const now=performance.now(),seconds=motion.matches?0:now*.001;
      const next=options.defaultProjectionData.mainMatrix;
      const resized=width!==canvas.width||height!==canvas.height;
      let moved=resized||!hasMatrix;
      if(!moved)for(let i=0;i<16;i++)if(next[i]!==matrix[i]){moved=true;break}
      if(moved||refresh){
        width=canvas.width;height=canvas.height;
        if(moved){for(let i=0;i<16;i++)matrix[i]=next[i];hasMatrix=true;viewId++}
        refresh=false;
        localCamera.projectionMatrix.fromArray(matrix).multiply(localToMap);
        const center=map.getCenter(),[cx,cy]=area.local(center),p=localCamera.projectionMatrix.elements;
        const h=map.getCameraTargetElevation()*maplibregl.MercatorCoordinate.fromLngLat(center).meterInMercatorCoordinateUnits()/metre;
        area.altitude=Math.abs(p[3]*cx+p[7]*cy+p[11]*h+p[15])/Math.hypot(p[3],p[7],p[11]);
        projectModel(matrix);
        legend.project(matrix);
      }
      renderer.resetState();
      renderer.setViewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      occlusion.begin(moved,true);
      forest.render(renderer,matrix,viewId);
      valley.render(renderer,localCamera,seconds);
      living.render(renderer,localCamera,seconds);
      crossings.render(renderer,localCamera);
      paths3d.render(renderer,localCamera);
      holiday.render(renderer,localCamera,seconds);
      life.render(renderer,matrix,seconds,density[tier]);
      legend.render(renderer,seconds,occlusion);
      if(inView){if(span>=18)animateWater(seconds);occlusion.draw(renderer,scene,camera,area,span)}
      flying.render(renderer,localCamera,seconds,moved);
      cloudDeck.render(renderer,localCamera,now*.001,moved);
      refresh=occlusion.changed();
      legend.drawLights(renderer,seconds);
      sample(now);
      if(!motion.matches||map.getZoom()<14.2||refresh||moved||occlusion.waiting()||forest.pending())request();
    },
    onRemove(){
      document.removeEventListener('visibilitychange',resume);
      motion.removeEventListener('change',resume);
      scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();o.geometry?.dispose();o.material?.dispose()});
      map.off("groundready",occlusion.invalidate);
      flying.dispose();cloudDeck.dispose();holiday.dispose();paths3d.dispose();crossings.dispose();living.dispose();valley.dispose();
      occlusion.dispose();legend.dispose();life.dispose();forest.dispose();renderer.dispose();
    }
  });
}

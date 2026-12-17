import {makeCatalog,seed,visitTrees} from './tree-catalog.js?v=25';
import {DoubleSide,Scene,Camera,Matrix4,InstancedMesh,MeshLambertMaterial,MeshBasicMaterial,Color,Object3D,ConeGeometry,IcosahedronGeometry,PlaneGeometry,CanvasTexture,HemisphereLight,DirectionalLight} from './vendor/three.module.min.js';

// Local axes in metres, x east, y south, z up. Grid keys stay fixed across pans.
export function woodland(map,origin,motion,area){
  let quality=1,generatedZoom=-1;const scene=new Scene(),camera=new Camera(),unit=origin.meterInMercatorCoordinateUnits();
  const world=new Matrix4().makeTranslation(origin.x,origin.y,0).scale({x:unit,y:unit,z:unit});
  const light=new DirectionalLight(0xffefc1,2.1);
  light.position.set(-5,-3,7);
  scene.add(light,new HemisphereLight(0xfffbe4,0x87bdcd,2.15));
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
  const stamp=document.createElement('canvas');stamp.width=stamp.height=64;
  const brush=stamp.getContext('2d'),grad=brush.createRadialGradient(32,32,0,32,32,32);
  grad.addColorStop(0,'white');grad.addColorStop(.52,'#ffffff99');grad.addColorStop(1,'#fff0');
  brush.fillStyle=grad;brush.fillRect(0,0,64,64);
  const soft=new CanvasTexture(stamp);
  const clock={value:0},groups=[];
  function batch(geo,max,lod,wind=0,flat=false){
    const material=flat?new MeshBasicMaterial({side:DoubleSide,map:soft,depthWrite:false}):new MeshLambertMaterial({flatShading:true});
    material.transparent=true;
    if(wind){
      material.customProgramCacheKey=()=>String(wind);
      material.onBeforeCompile=shader=>{
        shader.uniforms.breeze=clock;
        shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',
         '#include <begin_vertex>\ntransformed.x += '+wind.toFixed(3)+'*(position.y+.5)*sin(breeze+instanceMatrix[3].x*.2+instanceMatrix[3].y*.13);');
      };
    }
    const mesh=new InstancedMesh(geo,material,max);
    mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=flat?-1:0;
    scene.add(mesh);groups.push({mesh,lod,flat});
    return mesh;
  }
  const shadow=batch(new PlaneGeometry(),7200,5,0,true);
  const pine=batch(new ConeGeometry(1,1,7),34500,5,.035);
  const crown=batch(new IcosahedronGeometry(1,0),22000,5,.022);
  const rocks=batch(new IcosahedronGeometry(1,0),4000,14.8);
  const turf=batch(new PlaneGeometry(),6800,16.2,0,true);
  turf.renderOrder=-2;
  const blades=batch(new ConeGeometry(1,1,4),16500,16,.21);
  const flowers=batch(new IcosahedronGeometry(1,0),3000,16.45,.05);
  const obj=new Object3D(),color=new Color();
  let ground=0;
  function put(mesh,x,y,z,w,h,d,tint,a=0,b=0){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    obj.position.set(x,y,z+ground);obj.rotation.set(a,0,b,'ZXY');obj.scale.set(w,h,d);obj.updateMatrix();
    mesh.setMatrixAt(mesh.count,obj.matrix);mesh.setColorAt(mesh.count++,color.set(tint));
  }
  const hash=(x,y)=>{
    let n=Math.imul(x,374761393)+Math.imul(y,668265263)|0;
    n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
  };
  function rebuild(){
    const z=map.getZoom();

    const px=512*2**z*unit,b=map.getBounds();
    const [cx,cy]=area.local(map.getCenter());
    const [left,top]=area.local(b.getNorthWest()),[right,bottom]=area.local(b.getSouthEast());
    const cap=map.getContainer().clientWidth/px*2.2,reach=map.getContainer().clientHeight/px*3;
    const x0=Math.max(left,cx-cap,-30600),y0=Math.max(top,cy-reach,-14000);
    const W=(Math.min(right,cx+cap,15000)-x0)*px,H=(Math.min(bottom,cy+reach,30500)-y0)*px;
    if(W<=0||H<=0)return;

    const ratio=Math.min(1,1/px,1400/W,1300/H);
    canvas.width=Math.ceil(W*ratio);canvas.height=Math.ceil(H*ratio);
    ctx.scale(ratio,ratio);
    const features=map.queryRenderedFeatures({layers:['landcover','streams','water','roads','buildings','trail-line','outside']});
    function draw(coords){
      if(!coords.length)return;
      if(Array.isArray(coords[0][0])){for(const part of coords)draw(part);return}
      coords.forEach((ll,i)=>{const [x,y]=area.local(ll);i?ctx.lineTo((x-x0)*px,(y-y0)*px):ctx.moveTo((x-x0)*px,(y-y0)*px)});
    }
    for(const f of features.reverse()){
      const id=f.layer.id;
      ctx.beginPath();draw(f.geometry.coordinates);
      if(id==='landcover'){
        ctx.fillStyle=['wood','forest'].includes(f.properties.class)?'#00ff00':'#ff0000';
        ctx.fill('evenodd');
      }else if(['roads','streams','trail-line'].includes(id)){
        ctx.strokeStyle='black';ctx.lineWidth=px*(id==='trail-line'?9:11);ctx.lineCap='round';ctx.stroke();
      }else{ctx.fillStyle='black';ctx.fill('evenodd')}
    }
    generatedZoom=z;const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    for(const {mesh} of groups)mesh.count=0;
    // Vector tiles decide whether a stored location is forest, never its coordinates.
    function landAt(x,y){
      const sx=(x-x0)*px,sy=(y-y0)*px;
      if(sx<0||sx>=W||sy<0||sy>=H)return 0;
      const off=4*(Math.floor(sx*ratio)+Math.floor(sy*ratio)*canvas.width);
      const type=pixels[off+1]>145?2:pixels[off]>145?1:0;
      if(!type)return 0;
      const p=area.coords(x,y);
      return area.inside(p.lng,p.lat)?type:0;
    }
    function tree(x,y){
      if(landAt(x,y)!==2||Math.hypot(x-7,y+26)<31)return;
      ground=area.elevation(x,y);
      if(!Number.isFinite(ground))return;
      const r0=seed(x,y),r1=seed(y,-x);
      const h=10+14*(r0&255)/255,r=h*(.20+.085*((r0>>>8)&255)/255);
      const b=(r1&65535)*Math.PI/32768,t=r1>>>16;
      const conifer=(r0>>>16)<42000;
      if(z>=14)put(shadow,x+r*.45,y+r*.15,.1,r*4,r*2.9,1,0x041c20,0,.37);
      if(conifer){
        const colors=t<28000?[0x125249,0x20765b,0x51a365]:t<54000?[0x13473e,0x206955,0x398a68]:[0x416f36,0x669a39,0xa0c84a];
        for(let l=0;l<3;l++){
          const radius=r*(1-l*.23);
          put(pine,x,y,h*(.30+l*.22),radius,h*.52,radius,colors[l],Math.PI/2,b+l);
        }
      }else{
        const colors=t<32768?[0x27603d,0x54933e,0x9dbd46]:[0x15574c,0x298466,0x5bb571];
        for(let n=0;n<3;n++)put(crown,x+Math.cos(b+n*2)*r*.52,y+Math.sin(b+n*2)*r*.54,h*.4+n*r*.44,r,r*.92,r*1.23,colors[n],.4,b+n);
      }
    }
    if(catalog)visitTrees(catalog,x0,y0,x0+W/px,y0+H/px,Math.round(14500*quality),tree);

    // Ground details have a separate, fixed grid. Skip cells for LOD.
    if(z>14.8){
      const step=2.6;
      const spacing=Math.max(8,Math.sqrt(W*H/10500))/quality;
      const stride=2**Math.max(0,Math.ceil(Math.log2(spacing/(px*step))));
      for(let u=Math.floor(x0/(step*stride))*stride;u*step<x0+W/px;u+=stride)
      for(let v=Math.floor(y0/(step*stride))*stride;v*step<y0+H/px;v+=stride){
        const x=(u+hash(u,v))*step,y=(v+hash(v,u+31))*step;
        if(!landAt(x,y))continue;
        const size=hash(u-15,v+14),b=hash(v-806,u)*6.28;
        ground=area.elevation(x,y);
        if(z>16.2)put(turf,x,y,.04,step*4,step*3,1,[0x838643,0x90754b,0x295f43,0x98af58][Math.floor(size*4)],0,b);
        if(size<.19){
          const r=.24+hash(u+631,v)*1.22;
          put(rocks,x,y,r*.46,r,r*.75,r*.76,size<.07?0x819150:0x868878,.3,b);
        }else if(z>15.8){
          for(let n=-1;n<=1;n++)put(blades,x+n*.23,y,.29,.18,.58+size,.17,n?0x82ac48:0xbad959,.65,b+n*.5);
          if(size>.81)put(flowers,x,y-.45,.91,.22,.22,.22,size>.94?0xff9076:size>.87?0xffdf61:0xfff3cb);
        }
      }
    }
    for(const {mesh} of groups){
      mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      if(mesh.count){mesh.computeBoundingSphere();mesh.frustumCulled=true}
      for(const [attr,n] of [[mesh.instanceMatrix,16],[mesh.instanceColor,3]])if(attr&&mesh.count){attr.clearUpdateRanges();attr.addUpdateRange(0,mesh.count*n)}
    }
    map.triggerRepaint();
  }
  let timer,settle;
  let catalog,worker;
  const ring=area.ring.map(ll=>area.local(ll));
  function ready(data){
    worker?.terminate();
    worker=null;
    catalog=data;
    queue();
  }
  try{
    worker=new Worker(new URL('./tree-catalog.js?v=25',import.meta.url),{type:'module'});
    worker.onmessage=e=>ready(e.data);
    worker.onerror=()=>ready(makeCatalog(ring));
    worker.postMessage(ring);
  }catch{ready(makeCatalog(ring))}

  function settled(){clearTimeout(settle);settle=setTimeout(queue,420)}
  function queue(){if(!timer)timer=setTimeout(()=>{timer=null;if(!map.isMoving()||Math.abs(map.getZoom()-generatedZoom)>.78)rebuild()},115)}
  function onZoom(){if(Math.abs(map.getZoom()-generatedZoom)>.6)queue()}
  map.on('zoom',onZoom);
  map.on('moveend',settled);map.on('moveend',queue);map.on('resize',queue);
  function data(e){if(e.sourceId==='basemap'&&e.isSourceLoaded&&!map.isMoving())queue()}
  map.on('sourcedata',data);map.on('groundready',queue);queue();
  return {
    render(renderer,matrix,q){

      if(q!==quality){quality=q;queue()}
      clock.value=motion.matches?0:performance.now()*.0016;
      camera.projectionMatrix.fromArray(matrix).multiply(world);
      for(const {mesh,lod,flat} of groups){
        mesh.material.opacity=Math.min(1,Math.max(0,(map.getZoom()-lod)/1.4))*(mesh===turf?.27:flat?.55:1);
        mesh.visible=mesh.count>0&&mesh.material.opacity>.01;
      }
      renderer.render(scene,camera);
    },
    dispose(){worker?.terminate();catalog=null;clearTimeout(settle);clearTimeout(timer);map.off('moveend',settled);map.off('zoom',onZoom);map.off('moveend',queue);map.off('resize',queue);map.off('sourcedata',data);map.off('groundready',queue);soft.dispose();for(const {mesh} of groups){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose()}}
  }
}

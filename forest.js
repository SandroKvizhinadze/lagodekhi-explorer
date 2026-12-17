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
  const pine=batch(new ConeGeometry(1,1,7),19000,5,.035);
  const crown=batch(new IcosahedronGeometry(1,0),13000,5,.022);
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
    const center={x:-x0*px,y:-y0*px};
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
        ctx.strokeStyle='black';ctx.lineWidth=Math.max(z<13?2:6,px*(id==='trail-line'?9:11));ctx.lineCap='round';ctx.stroke();
      }else{ctx.fillStyle='black';ctx.fill('evenodd')}
    }
    generatedZoom=z;const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    for(const {mesh} of groups)mesh.count=0;
    function scatter(step,trees){
      const spacing=Math.max(trees?(z<13.5?4.4:7):8,Math.sqrt(W*H/(trees?16800:10500)))/(trees&&z<13.5?Math.max(.8,quality):quality);
      const stride=2**Math.max(0,Math.ceil(Math.log2(spacing/(px*step))));
      const grid=step*stride;
      for(let i=Math.floor(-center.x/(grid*px));i<=(W-center.x)/(grid*px)+1;i++)
      for(let j=Math.floor(-center.y/(grid*px));j<=(H-center.y)/(grid*px)+1;j++){
        let u=i*stride,v=j*stride;
        // Pick one stable child per quadtree node.
        for(let half=stride/2;half>=1;half/=2){
          const quadrant=Math.floor(hash(u+half,v-half)*4);
          u+=half*(quadrant&1);v+=half*(quadrant>>1);
        }
        let k=0;
        const rnd=()=>hash(u+1234+37*k++,v-581);
        const x=(u+rnd()*.95)*step,y=(v+rnd()*.95)*step;
        const sx=center.x+x*px,sy=center.y+y*px;
        if(sx<0||sx>=W||sy<0||sy>=H)continue;
        const off=4*(Math.floor(sx*ratio)+Math.floor(sy*ratio)*canvas.width);
        const wood=pixels[off+1]>145,land=wood||pixels[off]>145;
        if(!land||(trees&&Math.hypot(x-7,y+26)<31)||(trees&&!wood))continue;
        const ll=new maplibregl.MercatorCoordinate(origin.x+x*unit,origin.y+y*unit).toLngLat();
        if(!area.inside(ll.lng,ll.lat))continue;
        const size=rnd(),b=rnd()*6.28;
        ground=area.elevation(x,y);
        if(!Number.isFinite(ground))continue;
        if(trees){
          if(z>13.5&&size<.14)continue;
          if(z<13.5){
            const r=grid*(.43+size*.31);
            const shade=rnd();
            const color=shade<.3?0x23654e:shade<.62?0x327951:shade<.88?0x4a8b50:0x6ca34c;
            put(crown,x,y,r*.14,r,r*.96,r*(.47+size*.32),color,.08,b);
            if(z>9.1&&size>.36)put(pine,x,y,r*.61,r*.47,r*1.36,r*.47,shade>.55?0x538c49:0x1b654a,Math.PI/2,b);
            continue;
          }
          const h=(7+size*11)*Math.max(1,Math.min(grid*.066,1.8/px)),r=h*(.2+rnd()*.085);
          put(shadow,x+r*.45,y+r*.15,.1,r*4,r*2.9,1,0x041c20,0,.37);
          if(rnd()<.64){
            const t=rnd();
            for(let l=0;l<3;l++){
              const radius=r*(1-l*.23);
              put(pine,x,y,h*(.32+l*.22),radius,h*.53,radius,
                (t<.43?[0x125249,0x20765b,0x51a365]:t<.83?[0x13473e,0x206955,0x398a68]:[0x416f36,0x669a39,0xa0c84a])[l],Math.PI/2,b+l);
            }
          }else{
            const tone=rnd()<.5?[0x27603d,0x54933e,0x9dbd46]:[0x15574c,0x298466,0x5bb571];
            for(let n=0;n<3;n++)put(crown,x+Math.cos(b+n*2)*r*.52,y+Math.sin(b+n*2)*r*.54,h*.4+n*r*.44,r,r*.92,r*1.23,tone[n],.4,b+n);
          }
        }else{
          if(z>16.2)put(turf,x,y,.04,step*4,step*3,1,[0x838643,0x90754b,0x295f43,0x98af58][Math.floor(size*4)],0,b);
          if(size<.19){
            const r=.24+rnd()*1.22;
            put(rocks,x,y,r*.46,r,r*.75,r*.76,size<.07?0x819150:0x868878,.3,b);
          }else if(z>15.8){
            for(let n=-1;n<=1;n++)put(blades,x+n*.23,y,.29,.18,.58+size,.17,n?0x82ac48:0xbad959,.65,b+n*.5);
            if(size>.81)put(flowers,x,y-.45,.91,.22,.22,.22,size>.94?0xff9076:size>.87?0xffdf61:0xfff3cb);
          }
        }
      }
    }
    scatter(10,true);if(z>14)scatter(2.6,false);
    for(const {mesh} of groups){
      mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      if(mesh.count){mesh.computeBoundingSphere();mesh.frustumCulled=true}
      for(const [attr,n] of [[mesh.instanceMatrix,16],[mesh.instanceColor,3]])if(attr&&mesh.count){attr.clearUpdateRanges();attr.addUpdateRange(0,mesh.count*n)}
    }
    map.triggerRepaint();
  }
  let timer,settle;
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
      const delta=Math.abs(map.getZoom()-generatedZoom);
      if(delta>=2.2)return;
      const fade=Math.min(1,(2.2-delta)*.9);

      clock.value=motion.matches?0:performance.now()*.0016;
      camera.projectionMatrix.fromArray(matrix).multiply(world);
      for(const {mesh,lod,flat} of groups){
        mesh.material.opacity=fade*Math.min(1,Math.max(0,(map.getZoom()-lod)/1.4))*(mesh===turf?.27:flat?.55:1);
        mesh.visible=mesh.count>0&&mesh.material.opacity>.01;
      }
      renderer.render(scene,camera);
    },
    dispose(){clearTimeout(settle);clearTimeout(timer);map.off('moveend',settled);map.off('zoom',onZoom);map.off('moveend',queue);map.off('resize',queue);map.off('sourcedata',data);map.off('groundready',queue);soft.dispose();for(const {mesh} of groups){mesh.dispose();mesh.geometry.dispose();mesh.material.dispose()}}
  }
}

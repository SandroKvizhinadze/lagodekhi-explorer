import {Points,BufferGeometry,BufferAttribute,DynamicDrawUsage,ShaderMaterial,AdditiveBlending,Camera,Scene,Raycaster,Matrix4,Vector3} from './vendor/three.module.min.js';
import {artMaterials,build} from './dioramas.js?v=74';

export function transform(origin){
  const unit=origin.meterInMercatorCoordinateUnits();
  return new Matrix4().makeTranslation(origin.x,origin.y,origin.z)
    .scale({x:unit,y:-unit,z:unit}).multiply(new Matrix4().makeRotationX(Math.PI/2));
}

// Screen-space point sprites share one material and one draw call. Only these
// screen-space controls are intentionally outside the world depth test.
export function markerLights(quests){
  const scene=new Scene(),camera=new Camera();
  const geometry=new BufferGeometry();
  const centers=new BufferAttribute(new Float32Array(quests.length*3),3).setUsage(DynamicDrawUsage);
  const intensity=new BufferAttribute(new Float32Array(quests.length),1).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position',centers);
  geometry.setAttribute('intensity',intensity);
  const material=new ShaderMaterial({
    transparent:true,blending:AdditiveBlending,depthTest:false,depthWrite:false,
    vertexShader:`
      attribute float intensity;
      varying float strength;
      void main(){
        strength=intensity;
        gl_Position=vec4(position.xy,0.,1.);
        gl_PointSize=position.z;
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r2=dot(p,p);
        float falloff=exp(-3.85*r2)*(1.-smoothstep(.45,1.,r2));
        vec3 violet=mix(vec3(.75294,.51765,.98824),vec3(.57647,.2,.91765),smoothstep(0.,.42,r2));
        vec3 light=strength<0.?vec3(.46,.92,.52):violet;
        gl_FragColor=vec4(light,falloff*abs(strength));
      }`
  });
  const points=new Points(geometry,material);
  points.frustumCulled=false;
  scene.add(points);
  return {
    render(renderer,seconds,w,h){
      if(!w||!h)return;
      const ratio=renderer.domElement.width/(2*w);
      let n=0;
      for(const q of quests){
        if(q.el.hidden)continue;
        const phase=q.index*1.26;
        const dy=1.1*Math.sin(seconds*1.04+phase);
        const pulse=.74+.075*Math.sin(seconds*.88+phase);
        // The glyph and glow share this clock, including reduced-motion mode.
        q.el.firstElementChild.style.translate='0 '+dy.toFixed(2)+'px';
        centers.setXYZ(n,q.orbX/w-1,1-(q.orbY+dy)/h,q.diameter*ratio);
        intensity.setX(n++,(q.markerAlpha??1)*(q.date?-.54*pulse:pulse));
      }
      if(!n)return;
      geometry.setDrawRange(0,n);
      centers.needsUpdate=intensity.needsUpdate=true;
      renderer.render(scene,camera);
    },
    dispose(){geometry.dispose();material.dispose()}
  };
}

// One projection per location, only recomputed when MapLibre actually draws.
// All landmarks reuse the existing renderer and the same four materials.
export function landmarks(map,area,canvas){
  const lights=markerLights(area.quests);
  const materials=artMaterials(),ray=new Raycaster(),pt=new Vector3();
  const models=area.quests.map((q,id)=>{
    const origin=maplibregl.MercatorCoordinate.fromLngLat(q.ll,q.elevation*area.exaggeration);
    const matrix=transform(origin),scene=new Scene(),camera=new Camera();
    const group=build(id,materials);
    scene.add(group);
    return {q,matrix,scene,camera,group};
  });
  let active=[],w=0,h=0;
  const view=new Matrix4();
  function project(matrix){
    w=canvas.clientWidth/2;h=canvas.clientHeight/2;
    if(!w||!h)return;
    active.length=0;
    view.fromArray(matrix);
    const e=matrix;
    const focal=w*Math.hypot(e[0],e[4],e[8]);
    for(const model of models){
      const {q,camera,group}=model;
      const proj=camera.projectionMatrix.multiplyMatrices(view,model.matrix);
      const unit=model.matrix.elements[0];
      const depth=proj.elements[15];
      const span=q.span*focal*unit/Math.max(.000001,depth);
      pt.set(0,0,0).applyMatrix4(proj);
      const x=w*(1+pt.x),y=h*(1-pt.y),pad=span*.9+50;
      q.visible=depth>0&&pt.z>=-1&&x>-pad&&x<w*2+pad&&y>-pad&&y<h*2+pad;
      if(!q.visible)continue;
      pt.set(0,q.top,0).applyMatrix4(proj);
      q.sx=x;q.sy=y;q.spanPx=span;
      q.ax=w*(1+pt.x);q.ay=Math.min(y-span*(q.index===0?.44:q.index===3?.32:.23),h*(1-pt.y));
      model.depth=depth;model.lens=focal*unit;
      for(const mesh of group.children){
        const tag=mesh.userData;
        mesh.visible=tag.particles?span>58:tag.fx?span>13:tag.details?span>20:true;
      }
      active.push(model);
    }
    active.sort((a,b)=>b.depth-a.depth);
    area.arrangeQuests(w*2,h*2);
  }
  function clicked(e){
    const {x,y}=e.point;
    if(!w||!h)return;
    for(let i=active.length-1;i>=0;i--){
      const {q,camera,group}=active[i];
      if(q.occluded||Math.hypot(x-q.sx,y-q.sy)>Math.max(13,q.spanPx*1.1))continue;
      const inv=camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      const a=new Vector3(x/w-1,1-y/h,-1).applyMatrix4(inv);
      const b=new Vector3(x/w-1,1-y/h,1).applyMatrix4(inv);
      ray.set(a,b.sub(a).normalize());
      if(q.spanPx<23||ray.intersectObjects(group.children.filter(o=>o.visible&&!o.isPoints),false).length){
        q.open();return;
      }
    }
  }
  map.on('click',clicked);
  return {
    project,
    render(renderer,seconds,occlusion){
      for(const {scene,camera,q,lens} of active){
        if(q.spanPx>=13){
          materials.time.value=seconds;
          materials.pixels.value=lens*canvas.width/(2*w);
          materials.haze.uniformsNeedUpdate=true;
        }
        occlusion.draw(renderer,scene,camera,q,q.spanPx);
      }
    },
    drawLights(renderer,seconds){lights.render(renderer,seconds,w,h)},
    dispose(){
      lights.dispose();
      map.off('click',clicked);
      for(const m of models)for(const mesh of m.group.children){
        mesh.geometry.dispose();if(mesh.isInstancedMesh)mesh.dispose();
      }
      for(const material of Object.values(materials))if(material.isMaterial)material.dispose();
    }
  };
}

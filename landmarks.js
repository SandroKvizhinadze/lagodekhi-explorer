import {Camera,Scene,Raycaster,Matrix4,Vector3} from './vendor/three.module.min.js';
import {artMaterials,build} from './dioramas.js?v=34';

export function transform(origin){
  const unit=origin.meterInMercatorCoordinateUnits();
  return new Matrix4().makeTranslation(origin.x,origin.y,origin.z)
    .scale({x:unit,y:-unit,z:unit}).multiply(new Matrix4().makeRotationX(Math.PI/2));
}

// One projection per location, only recomputed when MapLibre actually draws.
// All landmarks reuse the existing renderer and the same four materials.
export function landmarks(map,area,canvas){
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
      q.visible=depth>0&&pt.z<=1&&x>-pad&&x<w*2+pad&&y>-pad&&y<h*2+pad;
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
      if(Math.hypot(x-q.sx,y-q.sy)>Math.max(13,q.spanPx*1.1))continue;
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
    render(renderer,seconds){
      for(const {scene,camera,q,lens} of active){
        if(q.spanPx>=13){
          materials.time.value=seconds;
          materials.pixels.value=lens*canvas.width/(2*w);
          materials.haze.uniformsNeedUpdate=true;
        }
        renderer.clearDepth();
        renderer.render(scene,camera);
      }
    },
    dispose(){
      map.off('click',clicked);
      for(const m of models)for(const mesh of m.group.children){
        mesh.geometry.dispose();if(mesh.isInstancedMesh)mesh.dispose();
      }
      for(const material of Object.values(materials))if(material.isMaterial)material.dispose();
    }
  };
}

// Use the result of the actual model draw to gate its DOM control and hit
// target. Poll asynchronously and reuse the answer until the view or DEM changes.
export function visibility(gl){
  const pending=new Map(),checked=new WeakMap();
  let changed=false,revision=0,overview=false,waiting=false;
  function begin(moved,wide){
    if(moved||wide!==overview)revision++;
    overview=wide;waiting=false;
  }
  function draw(renderer,scene,camera,target,span){
    // At regional scale even a visible landmark can have no rasterized pixel.
    // The overview keeps its discovery controls, never exempting 3D geometry.
    const test=!overview&&span>=4;
    let prior=pending.get(target);
    function apply(hidden){
      if(hidden!==!!target.occluded){target.occluded=hidden;changed=true}
    }
    if(prior&&(!test||gl.getQueryParameter(prior.query,gl.QUERY_RESULT_AVAILABLE))){
      if(test){
        apply(!gl.getQueryParameter(prior.query,gl.QUERY_RESULT));
        checked.set(target,prior.revision);
      }
      gl.deleteQuery(prior.query);pending.delete(target);prior=null;
    }
    if(!test)apply(false);
    if(prior)waiting=true;
    if(prior||!test||checked.get(target)===revision){renderer.render(scene,camera);return}
    const query=gl.createQuery();
    if(!query){renderer.render(scene,camera);return}
    gl.beginQuery(gl.ANY_SAMPLES_PASSED,query);
    try{renderer.render(scene,camera)}
    finally{gl.endQuery(gl.ANY_SAMPLES_PASSED);pending.set(target,{query,revision});waiting=true}
  }
  return {draw,begin,invalidate(){revision++},waiting(){return waiting},
    changed(){const dirty=changed;changed=false;return dirty},
    dispose(){for(const {query} of pending.values())gl.deleteQuery(query);pending.clear()}};
}

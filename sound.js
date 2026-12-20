import {heightAt} from './world-data.js?v=41';
import {fieldRecordings} from './wildsounds.js?v=90';
// Each land-cover cell contributes to more than one listening area.
// Compact smooth kernels give adjacent camera positions continuous weights.
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
export function surroundings(area,center,zoom){
  const weights={grove:0,woods:0,tractor:0,brook:0,wild:0,rural:0};
  if(zoom<=11.7||!area.world?.valley)return weights;
  const data=area.world,[x,y]=area.local(center);
  const a=Math.round((x-data.left)/8),b=Math.round((y-data.top)/8);
  const width=data.cols*24,grid=data.valley.grid;
  let sum=0,fields=0,water=0,trees=0,town=0;
  for(let i=a-15;i<=a+15;i++){
    if(i<0||i>=width)continue;
    const dx=(i*8+data.left-x)/116;
    for(let j=b-15;j<=b+15;j++){
      const dy=(j*8+data.top-y)/116;
      const d=1-dx*dx-dy*dy;
      if(d<=0)continue;
      const w=d*d*d,code=grid[j*width+i];
      sum+=w;
      if(code===2)trees+=w;
      if(code===5||code===10)water+=w;
      if(code===4||code===8)town+=w;
      if(code===3||code===6)fields+=w;
    }
  }
  if(!sum)return weights;
  const focus=smooth((zoom-11.7)/4.9);
  const lowlands=1-smooth((heightAt(data,x,y)-600)/140);
  const forest=trees/sum,quiet=1-.91*smooth(town/sum*2.2);
  const deep=smooth((forest-.58)/.36);
  weights.grove=focus*(.06+.84*smooth(forest*2.3))*(1-.82*deep)*quiet;
  weights.woods=focus*deep;
  weights.brook=focus*smooth(water/sum*5);
  weights.tractor=focus*smooth((fields/sum-.06)/.77)*quiet;
  weights.wild=deep*focus;
  const [u,v]=area.local([46.275,41.825]);
  weights.rural=lowlands*smooth((Math.hypot(x-u,y-v)-2400)/1100)*focus*smooth(town/sum*1.9);
  return weights;
}

export function landscape(area,places,center,zoom){
  const blend=surroundings(area,center,zoom);
  blend.cascade=0;blend.shore=0;
  for(const site of places){
    const lake=site.kind==='lake',birds=site.kind==='birds';
    if(birds&&site.high)continue;
    const k=lake?'shore':birds?'grove':'cascade';
    const amount=smooth((zoom-(lake?11.3:12))/4.5)*smooth(1-center.distanceTo(site.point)/(lake?880:birds?315:550));
    blend[k]+=amount*(1-blend[k]);
  }
  blend.brook*=(1-.84*blend.cascade)*(1-.96*blend.shore);
  blend.wild*=1-Math.max(blend.cascade,blend.shore,blend.grove);
  return blend;
}

export function soundscape(map,falls,area){
  const button=document.querySelector('#audio');
  const places=[{ll:falls,id:'ninoskhevi'},...area.quests].map(q=>({
    point:maplibregl.LngLat.convert(q.ll),high:q.elevation>2200,
    kind:q.id==='lake'?'lake':['ninoskhevi','rocho'].includes(q.id)?'falls':'birds'
  }));
  let ctx,player,muted=button?localStorage.getItem('falls-muted')==='1':false;
  function init(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context){if(button)button.hidden=true;return}
    ctx=new Context();
    player=fieldRecordings(ctx);
    area.rotors=player.rotors;
  }
  function update(){
    if(!ctx)return;
    player.mix(landscape(area,places,map.getCenter(),map.getZoom()),muted||document.hidden,!!area.narrating);
  }
  function unlock(){
    if(muted)return;
    try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
    if(!ctx)init();
    if(ctx&&ctx.state!=='running')ctx.resume().then(update).catch(()=>{});
    update();
  }
  function label(){
    if(!button)return;
    button.setAttribute('aria-pressed',String(muted));
    button.title=muted?'ხმის ჩართვა':'ხმის გამორთვა';
    button.setAttribute('aria-label',button.title);
  }
  const events=['click','keydown','pointerdown','touchstart','touchend'];
  const gesture=()=>{if(ctx?.state!=='running')unlock()};
  if(button)button.onclick=()=>{muted=!muted;localStorage.setItem('falls-muted',+muted);label();unlock();update()};
  for(const event of events)window.addEventListener(event,gesture,{passive:true,capture:true});
  document.addEventListener('visibilitychange',update);
  area.soundUpdate=update;
  let moveTimer=0;
  const onMove=()=>{if(!moveTimer)moveTimer=setTimeout(()=>{moveTimer=0;update()},160)};
  map.on('move',onMove);map.on('moveend',update);label();
  map.once('remove',()=>{
    clearTimeout(moveTimer);
    area.rotors=null;area.soundUpdate=null;player?.dispose();ctx?.close();
    for(const event of events)window.removeEventListener(event,gesture,true);
    document.removeEventListener('visibilitychange',update);
    map.off('move',onMove);map.off('moveend',update);
  });
}

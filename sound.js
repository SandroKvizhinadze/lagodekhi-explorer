import {fieldRecordings} from './wildsounds.js?v=40';
import {habitatAt} from './world-data.js?v=40';
import {festivalSite} from './festival.js?v=40';

export function localMix(area,center,zoom){
  if(zoom<12.5||!area.local)return {kind:'',level:0};
  const [x,y]=area.local(center),[a,b]=area.local(festivalSite);
  const spread=Math.min(1,(zoom-12.5)/3.15);
  const party=Math.hypot(x-a,y-b);
  if(party<126)return {kind:'party',level:spread*Math.min(1,(126-party)/94)};
  const data=area.world;
  if(!data?.valley)return {kind:'',level:0};
  let stream=Infinity,woods=0,dense=0,village=0,fields=0,closest=Infinity;
  for(let i=-7;i<=7;i++)for(let j=-7;j<=7;j++){
    const code=habitatAt(data,x+i*8,y+j*8),d=i*i+j*j;
    if(code===5||code===10)stream=Math.min(stream,d);
    if(d>42)continue;
    if(code===2){woods++;closest=Math.min(closest,d)}
    if(code===4||code===8)village++;
    if(code===3||code===6)fields++;
  }
  if(stream<42)return {kind:'stream',level:spread*(1-Math.sqrt(stream)*.118)};
  if(woods>51){
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)
      if(habitatAt(data,x+i*53,y+j*53)===2)dense++;
  }
  if(woods>92&&dense>=39)return {kind:'wild',level:spread*.88};
  if(village>32)return {kind:'village',level:spread*Math.min(.94,village/71)};
  if(fields>42)return {kind:'field',level:spread*Math.min(.88,fields/90)};
  if(closest<32)return {kind:'birds',level:spread*(1-Math.sqrt(closest)/6)};
  return {kind:'',level:0};
}

// Each site selects one sound habitat. The same mix is used during an orbit.
export function habitat(places,center,zoom){
  let kind='',level=0,point;
  for(const site of places){
    const d=center.distanceTo(site.point);
    const lake=site.kind==='lake';
    const near=Math.max(0,1-d/(lake?780:460));
    const focus=Math.min(1,Math.max(0,(zoom-(lake?11.8:12.5))/3.4));
    const value=focus**2*near**1.55;
    if(value>level){kind=site.kind;level=value;point=site.point}
  }
  return {kind,level,point};
}
export function soundscape(map,falls,area){
  const button=document.querySelector('#audio');
  const places=[{ll:falls,id:'ninoskhevi'},...area.quests].map(q=>({
    point:maplibregl.LngLat.convert(q.ll),
    kind:q.id==='lake'?'lake':['ninoskhevi','rocho'].includes(q.id)?'falls':'birds'
  }));
  let ctx,player,muted=localStorage.getItem('falls-muted')==='1';
  function init(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context){button.hidden=true;return}
    ctx=new Context();
    player=fieldRecordings(ctx);
    area.rotors=player.rotors;
  }
  function update(){
    if(!ctx)return;
    let {kind,level,point}=habitat(places,map.getCenter(),map.getZoom());
    if(level<.095){
      const local=localMix(area,map.getCenter(),map.getZoom());
      if(local.level>level){kind=local.kind;level=local.level;point=null}
    }
    const x=point&&level?Math.max(-.72,Math.min(.72,(map.project(point).x/map.getContainer().clientWidth-.5)*1.25)):0;
    player.mix(kind,level,x,muted||document.hidden,!!area.narrating);
  }
  function unlock(){
    if(muted)return;
    if(!ctx)init();
    if(ctx&&ctx.state!=='running')ctx.resume().then(update).catch(()=>{});
    update();
  }
  function label(){
    button.setAttribute('aria-pressed',String(muted));
    button.title=muted?'ხმის ჩართვა':'ხმის გამორთვა';
    button.setAttribute('aria-label',button.title);
  }
  const events=['click','keydown','pointerdown','touchend'];
  const gesture=()=>{if(ctx?.state!=='running')unlock()};
  button.onclick=()=>{muted=!muted;localStorage.setItem('falls-muted',+muted);label();unlock();update()};
  for(const event of events)window.addEventListener(event,gesture,{passive:true});
  document.addEventListener('visibilitychange',update);
  area.soundUpdate=update;
  map.on('move',update);label();
  map.once('remove',()=>{
    area.rotors=null;area.soundUpdate=null;player?.dispose();ctx?.close();
    for(const event of events)window.removeEventListener(event,gesture);
    document.removeEventListener('visibilitychange',update);
    map.off('move',update);
  });
}

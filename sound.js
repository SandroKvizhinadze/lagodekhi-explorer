import {wildSounds} from './wildsounds.js?v=39';
import {habitatAt} from './world-data.js?v=39';
import {festivalSite} from './festival.js?v=39';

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
  let extra,ctx,noise,master,pan,timer,active='',muted=localStorage.getItem('falls-muted')==='1';
  const channels={};
  const random=(a,b)=>a+(b-a)*Math.random();
  function layer(bus,hz,level,rate,depth,q=.6){
    const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),mix=ctx.createGain();
    src.buffer=noise;src.loop=true;
    filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q;
    mix.gain.value=level;
    const lfo=ctx.createOscillator(),amount=ctx.createGain();
    amount.gain.value=level*depth;lfo.frequency.value=rate;
    lfo.connect(amount).connect(mix.gain);lfo.start();
    src.connect(filter).connect(mix).connect(bus);src.start(0,random(0,4));
  }
  function voice(bus,start,duration,notes,gain,position){
    const tone=ctx.createOscillator(),volume=ctx.createGain();
    const p=ctx.createStereoPanner?.();
    if(p)p.pan.value=position;
    tone.frequency.value=notes[0];
    notes.forEach((hz,i)=>tone.frequency.exponentialRampToValueAtTime(hz,start+i*duration/(notes.length-1)));
    volume.gain.setValueAtTime(.00001,start);
    volume.gain.exponentialRampToValueAtTime(gain,start+duration*.18);
    volume.gain.exponentialRampToValueAtTime(.00001,start+duration);
    tone.connect(volume);
    if(p)volume.connect(p).connect(bus);else volume.connect(bus);
    tone.start(start);tone.stop(start+duration+.01);
  }
  function accents(){
    if(!active||!ctx||ctx.state!=='running')return;
    const t=ctx.currentTime+.05,side=random(-.72,.72);
    if(active!=='birds'&&active!=='lake'){const delay=extra(active);if(delay)timer=setTimeout(accents,delay);return}
    if(active==='birds'){
      const base=random(1450,2460),speed=random(.75,1.23);
      const phrase=Math.random()<.5?
        [[1,1.34,1.5,1.15],[1.1,1.21,1.46,.96],[1.23,1.19,.97,.86]]:
        [[1.4,1.2,1,1.25,1.43],[1.46,1.34,1.25,1.04]];
      let delay=0;
      for(const shape of phrase){
        const len=random(.15,.28)*speed,notes=shape.map(n=>n*base);
        voice(channels.birds,t+delay,len,notes,.044,side);
        voice(channels.birds,t+delay+.065,len*1.18,notes,.008,-side*.44);
        voice(channels.birds,t+delay,len*.85,notes.map(h=>h*2),.004,side);
        delay+=len*.82+random(.034,.14);
      }
      timer=setTimeout(accents,random(1550,4150));
    }else if(active==='lake'){
      for(let i=0;i<4;i++){
        const f=random(240,740);
        voice(channels.lake,t+random(.01,.54),random(.045,.14),[f,f*1.26,f*1.41],random(.002,.008),side);
      }
      timer=setTimeout(accents,random(1200,3700));
    }
  }
  function init(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context){button.hidden=true;return}
    ctx=new Context();
    master=ctx.createGain();pan=ctx.createStereoPanner?.();
    if(pan)master.connect(pan).connect(ctx.destination);else master.connect(ctx.destination);
    noise=ctx.createBuffer(2,Math.round(ctx.sampleRate*5),ctx.sampleRate);
    for(let c=0;c<2;c++){
      const data=noise.getChannelData(c);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }
    for(const key of ['lake','birds','falls','party','wild','stream','village','field']){
      const bus=channels[key]=ctx.createGain();bus.gain.value=0;bus.connect(master);
    }
    extra=wildSounds(ctx,noise,channels,layer,voice);
    for(const [hz,level,rate] of [[145,.52,.12],[750,.24,.27],[4100,.085,.39]])
      layer(channels.falls,hz,level,rate,.11);
    // Two slow swells and a fine, irregular shoreline wash.
    layer(channels.lake,220,.16,.18,.66);
    layer(channels.lake,530,.094,.23,.79);
    layer(channels.lake,1350,.053,.29,.76);
    layer(channels.lake,3220,.028,.32,.9);
    layer(channels.birds,500,.044,.14,.35);
    layer(channels.birds,2700,.014,.24,.38);
  }
  let lastLevel=-1,lastPan=null,lastKind='';
  function update(){
    if(!ctx)return;
    let {kind,level,point}=habitat(places,map.getCenter(),map.getZoom());
    if(level<.095){
      const local=localMix(area,map.getCenter(),map.getZoom());
      if(local.level>level){kind=local.kind;level=local.level;point=map.getCenter()}
    }
    if(muted||document.hidden){kind='';level=0}
    if(area.narrating)level*=.15;
    const t=ctx.currentTime;
    if(lastKind!==kind||Math.abs(level-lastLevel)>.002||(level===0&&lastLevel!==0)){
      for(const [k,bus] of Object.entries(channels)){
        const gain=bus.gain,target=k===kind?level:0;
        gain.cancelScheduledValues(t);
        gain.setTargetAtTime(target,t,muted?.016:.18);
        if(!target)gain.setValueAtTime(0,t+(muted?.14:1.6));
      }
      lastLevel=level;lastKind=kind;
    }
    const next=level>.003?kind:'';
    if(next!==active){
      clearTimeout(timer);active=next;
      if(next&&next!=='falls')timer=setTimeout(accents,200);
    }
    if(pan&&point&&level){
      const x=Math.max(-.72,Math.min(.72,(map.project(point).x/map.getContainer().clientWidth-.5)*1.25));
      if(lastPan===null||Math.abs(x-lastPan)>.014){
        pan.pan.setTargetAtTime(x,t,.18);lastPan=x;
      }
    }
  }
  function unlock(){
    if(muted)return;
    if(!ctx)init();
    if(ctx&&ctx.state!=='running')ctx.resume().then(()=>{clearTimeout(timer);active='';update()}).catch(()=>{});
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
    clearTimeout(timer);ctx?.close();
    for(const event of events)window.removeEventListener(event,gesture);
    document.removeEventListener('visibilitychange',update);
    map.off('move',update);
  });
}

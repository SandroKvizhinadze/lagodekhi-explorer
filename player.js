const svg=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
const play=svg('M7 4.5 19 12 7 19.5Z'),pause=svg('M6.5 5h3v14h-3zM14.5 5h3v14h-3z');
export const timeText=t=>Number.isFinite(t)?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'0:00';
export function storyAngle(start,elapsed,duration){
  return start+360*Math.min(1,Math.max(0,Number.isFinite(duration)&&duration>0?elapsed/duration:0));
}
export function player(row,audio,map,area,onClose){
  const box=document.createElement('div');
  box.className='narrator';box.hidden=true;
  const bars=Array.from({length:56},(_,i)=>{
    const h=4+Math.abs(Math.sin(i*.32)*Math.cos(i*.143)*14+Math.cos(i*1.8)*5);
    return '<rect x="'+i*4+'" y="'+(13-h/2)+'" width="2.3" rx="1.15" height="'+h+'"/>';
  }).join('');
  const shape='<svg viewBox="0 0 224 26" preserveAspectRatio="none" aria-hidden="true">'+bars+'</svg>';
  box.innerHTML=`
    <button type="button" class="voice-toggle" aria-label="მოსმენა">${play}</button>
    <div class="record">
      <div class="waveform">${shape}${shape}
        <input type="range" min="0" max="1000" step="1" value="0" aria-label="ჩანაწერის პოზიცია">
      </div>
      <div class="timings"><time>0:00</time><time>0:00</time></div>
    </div>
    <button type="button" class="turn" aria-label="კამერის ბრუნვა" title="კამერის ბრუნვა">
      ${svg('M18 7c-1.7-1-3.8-1.5-6-1.5C6.4 5.5 2 8.3 2 12s4.4 6.5 10 6.5S22 15.7 22 12M18 3v4h-4')}360°
    </button>
    <button type="button" class="voice-close" title="მოსმენის დასრულება" aria-label="მოსმენის დასრულება">${svg('M6 6l12 12M6 18 18 6')}</button>`;
  row.prepend(box);
  const [toggle,,turn,close]=box.children;
  const scrub=box.querySelector('input'),[elapsed,total]=box.querySelectorAll('time');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let place,enabled=false,start=0,frame=0,running=false,centered=false,view,previousPadding;
  function progress(){
    const {currentTime:t,duration:d}=audio;
    const pct=d>0&&Number.isFinite(d)?Math.min(1,t/d):0;
    scrub.disabled=!(d>0&&Number.isFinite(d));
    scrub.value=Math.round(1000*pct);
    scrub.setAttribute('aria-valuetext',timeText(t)+' / '+timeText(d));
    box.style.setProperty('--progress',pct*100+'%');
    elapsed.textContent=timeText(t);total.textContent=timeText(d);
  }
  function rotation(value){
    enabled=value;
    turn.setAttribute('aria-pressed',String(enabled));
    if(!enabled){centered=false;stopCamera()}
  }
  function stopCamera(){
    cancelAnimationFrame(frame);frame=0;
    if(area.orbiting){area.orbiting=false;map.fire('groundready')}
  }
  function frameView(){
    const card=row.parentElement,w=map.getContainer().clientWidth,h=map.getContainer().clientHeight;
    const wide=h<490&&w>600;
    const left=wide?card.offsetWidth:0,bottom=wide?0:Math.min(h*.44,card.offsetHeight+18);
    const space=Math.max(90,Math.min((w-left)*.68,(h-bottom)*.63,490));
    const units=maplibregl.MercatorCoordinate.fromLngLat(place.ll).meterInMercatorCoordinateUnits();
    const zoom=Math.min(19,Math.log2(space/(512*place.span*units)));
    return {center:place.ll,zoom,pitch:place.id==='lake'?34:place.id==='rocho'?32:38,
      padding:{left,right:0,top:0,bottom:Math.round(bottom*(place.id==='ninoskhevi'?.53:1))},
      elevation:place.elevation*area.exaggeration};
  }
  function tick(){
    frame=0;
    if(!enabled||!running||box.hidden||document.hidden)return;
    if(!centered){
      map.stop();map.setCenterClampedToGround(true);
      previousPadding??={...map.getPadding()};
      view=frameView();centered=true;
    }
    area.orbiting=true;
    const bearing=storyAngle(start,audio.currentTime,audio.duration);
    map.jumpTo({...view,bearing});
    frame=requestAnimationFrame(tick);
  }
  function begin(){
    if(!frame&&enabled&&running)frame=requestAnimationFrame(tick);
  }
  function state(playing){
    if(box.hidden)return;
    running=playing;area.narrating=playing;area.soundUpdate?.();
    toggle.innerHTML=playing?pause:play;
    toggle.setAttribute('aria-label',playing?'პაუზა':'მოსმენა');
    if(playing)begin();else stopCamera();
  }
  function reset(){
    if(box.hidden)return;
    state(false);box.hidden=true;
    row.parentElement.classList.remove('listening');
    centered=false;place=null;
    if(previousPadding){map.jumpTo({padding:previousPadding});previousPadding=null}
  }
  function open(target){
    place=target;
    row.parentElement.classList.add('listening');
    box.hidden=false;centered=false;start=map.getBearing();
    rotation(!reduced.matches);progress();
  }
  function interrupt(){if(!box.hidden&&enabled)rotation(false)}
  const stage=map.getCanvas();
  for(const event of ['pointerdown','wheel','keydown','touchstart'])stage.addEventListener(event,interrupt,{passive:true});
  map.on('movestart',e=>{if(e.originalEvent)interrupt()});
  map.on('resize',()=>{centered=false});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();else begin()});
  turn.onclick=()=>{
    if(enabled)return rotation(false);
    start=map.getBearing()-storyAngle(0,audio.currentTime,audio.duration);
    rotation(true);begin();
  };
  toggle.onclick=()=>{if(audio.paused)audio.play().catch(()=>state(false));else audio.pause()};
  close.onclick=onClose;
  scrub.oninput=()=>{
    if(Number.isFinite(audio.duration)){audio.currentTime=audio.duration*Number(scrub.value)/1000;progress()}
  };
  for(const event of ['durationchange','timeupdate','loadedmetadata'])audio.addEventListener(event,progress);
  audio.onplaying=()=>state(true);
  audio.onpause=audio.onwaiting=()=>state(false);
  audio.onended=()=>{
    if(box.hidden)return;
    if(centered&&enabled&&!document.hidden)map.jumpTo({...view,bearing:start});
    state(false);progress();
  };
  return {open,reset};
}

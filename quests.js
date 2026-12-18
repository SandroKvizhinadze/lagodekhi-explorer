// The marker order matches the DEM and OSM snapshot in treks.json.
export const places=[
  {id:'lake',title:'შავკლდის ტბა',name:'Black Rock Lake',top:58,span:480,icon:'M2 14l7-10 6 8 3-4 4 6M6 9l3 1 2-2M3 17q2 2 5 0t5 0t5 0t4 0M5 21h14'},
  {id:'rocho',title:'როჭოს ჩანჩქერი',name:'Rocho Waterfall',top:10,span:19,icon:'M3 4h8q6 0 6 6v4M4 8h6q3 0 3 4v3M8 12v3M2 18q3 2 5 0t5 0t5 0t5 0'},
  {id:'meteo',title:'მეტეოს ტურისტული თავშესაფარი',name:'Meteo Hut',top:12,span:23,icon:'M2 12L12 3l10 9M5 10v10h14V10M10 20v-7h4v7M17 6V3h2v5'},
  {id:'demidov',title:'პრინც ელიმ დემიდოვის ბინა',name:'Demidov Shelter',top:9,span:34,icon:'M3 20h18M5 19V8l4 2V6l4 2v11M13 14h6v5M10 7V2l9 2-9 2'},
  {id:'reserve',title:'ლაგოდეხის ნაკრძალის ვიზიტორთა ცენტრი',name:'Lagodekhi Reserve Visitor Center',top:17,span:40,icon:'M3 20V9q9-12 18 0v11M7 20v-9q5-7 10 0v9M12 16v-3m0-3h.01'}
];
const svg=(d,c='')=>'<svg viewBox="0 0 24 24" aria-hidden="true" class="'+c+'"><path d="'+d+'"/></svg>';
const crown=svg('M3 6l5 6 4-8 4 8 5-6-2 11H5L3 6ZM5 20h14');
const lock=svg('M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3m-4 5v2');
const tick=svg('M4 12l5 5L20 6');
const routeIcon=svg('M7 17h10a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h10M5 15a2 2 0 1 0 .01 4A2 2 0 0 0 5 15ZM19 3a2 2 0 1 0 .01 4A2 2 0 0 0 19 3Z');
const pinIcon=svg('M18 9c0 5-6 11-6 11S6 14 6 9a6 6 0 1 1 12 0ZM12 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4');
function marker(q){
  const el=document.createElement('button');
  el.className='quest-marker';el.type='button';el.hidden=true;
  el.setAttribute('aria-controls','quest-card');
  el.setAttribute('aria-expanded','false');
  el.innerHTML=`<span class="q-link"></span><span class="q-flame">
    <svg viewBox="0 0 48 56" aria-hidden="true">
      <defs>
        <linearGradient id="violet-${q.id}" x2=".24" y2="1">
          <stop stop-color="#ffedff"/><stop offset=".18" stop-color="#F0ABFC"/>
          <stop offset=".55" stop-color="#C084FC"/><stop offset="1" stop-color="#7E22CE"/>
        </linearGradient>
        <radialGradient id="orb-${q.id}">
          <stop stop-color="#ffe6ff"/><stop offset=".27" stop-color="#ee9bff" stop-opacity=".9"/>
          <stop offset="1" stop-color="#a324fd" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <g class="q-motes" fill="#f4d1ff"><circle cx="7" cy="34" r="1.25"/><circle cx="40" cy="17" r="1.2"/><circle cx="37" cy="39" r="1"/><circle cx="12" cy="10" r=".85"/></g>
      <g class="q-glyph" fill="url(#violet-${q.id})" stroke="#1E0B36" stroke-width="3.4" paint-order="stroke">
        <path class="q-locked" d="M12.9 16.4C13.3 9.7 18.3 6 25 6 32 6 36.2 9.8 36.2 15.1 36.2 20.3 32.6 22.9 29.5 25.1 27.2 26.9 26.6 28.1 26.4 30.4H21C20.4 26.1 22 23.7 24.9 21 27.4 18.8 28.9 17.5 28.9 15.1 28.9 12.8 27.3 11.5 24.7 11.5 21.6 11.5 20 13.8 20.1 16.5L16.6 19.6ZM23.7 32.6 28.3 37.2 23.7 42 19 37.2Z"/>
        <g class="q-won"><path d="M24 43C20 38 10 28 10 19a14 14 0 1 1 28 0c0 9-10 19-14 24Z" fill="#a6f486"/><path d="m17.5 19 4.7 4.6 8.3-9" fill="none" stroke="#193727" stroke-width="4"/></g>
      </g>
    </svg></span>
    <svg class="q-halo" viewBox="0 0 48 14" aria-hidden="true">
      <ellipse cx="24" cy="7" rx="24" ry="7" fill="url(#orb-${q.id})"/>
      <ellipse cx="24" cy="7" rx="14.9" ry="3.5" stroke="#e5adff" stroke-width="1.3"/>
      <ellipse cx="24" cy="7" rx="9.9" ry="2.1" stroke="#fbddff" stroke-width=".75"/>
    </svg>`;
  return el;
}

// Separate overlapping glyphs at overview zoom. The ring always stays at
// the projected landmark, even when the question mark needs extra room.
export function layout(list,width,height,obstacles){
  const occupied=obstacles.slice(),small=width<550;
  const halos=list.filter(q=>q.visible);
  for(const q of list){
    const el=q.el;
    el.hidden=!q.visible||q.ax<0||q.ax>width||q.ay<0||q.ay>height+48;
    if(el.hidden)continue;
    const scale=Math.min(1,(small?.68:.8)+Math.min(1,q.spanPx/120)*.22);
    const size=scale*49,base=q.ay-26*scale;
    let winner,score=Infinity;
    for(const [u,v] of [[0,0],[-.42,0],[.42,0],[-.8,0],[.8,0],[0,-.95],[-.76,-.78],[.76,-.78],[-1.35,0],[1.35,0],[0,-1.78],[-1.55,-1.08],[1.55,-1.08],[-1,-1.8],[1,-1.8]]){
      const x=Math.min(width-21,Math.max(21,q.ax+u*size)),y=Math.min(height-22,Math.max(23,base+v*size));
      let bad=Math.hypot(x-q.ax,y-base);
      if((x>width-79&&y<234)||(x<282&&y<76)||(x<104&&y<124))bad+=160;
      for(const [a,b,r] of occupied){
        bad+=Math.max(0,(size*.5+r)-Math.hypot(a-x,(b-y)*.86))*9;
      }
      for(const other of halos){
        if(other!==q)bad+=Math.max(0,19-Math.hypot(other.ax-x,(other.ay-y)*1.45))*6;
      }
      if(bad<score){winner=[x,y];score=bad}
      if(bad===0)break;
    }
    const [x,y]=winner;occupied.push([x,y,size*.51]);
    const dx=q.ax-x,dy=q.ay-y;
    el.style.transform='translate3d('+(x-22)+'px,'+(y-22)+'px,0)';
    el.style.setProperty('--size',scale);
    el.style.setProperty('--dx',dx+'px');el.style.setProperty('--dy',dy+'px');
    el.style.setProperty('--angle',Math.atan2(-dx,dy)+'rad');
    el.style.setProperty('--len',Math.hypot(dx,dy)+'px');
  }
}
function makeCard(){
  const el=document.createElement('section');
  el.id='quest-card';el.hidden=true;el.setAttribute('aria-labelledby','quest-name');
  el.innerHTML=`
    <div class="quest-head">
      <div class="quest-icon"></div>
      <div class="quest-titles"><h2 id="quest-name"></h2><p class="q-english" lang="en"></p></div>
      <button class="q-close" type="button" aria-label="დახურვა">${svg('M6 6l12 12M6 18 18 6')}</button>
    </div>
    <div class="q-stats">
      <span lang="en">${crown} Legendary</span>
      <span>${svg('m2 19 8-15 5 10 3-5 4 10H2Zm5-9 3 2 2-2')}<b id="q-height"></b></span>
      <span>${routeIcon}<b id="q-length"></b></span>
    </div>
    <p class="q-note" hidden></p>
    <div class="q-wall" aria-live="polite">
      <div class="q-avatars" aria-hidden="true"><i></i><i></i><i></i></div>
      <span class="q-wall-title"></span>
    </div>
    <div class="q-actions">
      <button type="button" class="q-route" aria-pressed="false"></button>
      <button type="button" class="q-check"></button>
    </div>`;
  document.querySelector('.info').append(el);
  return el;
}
export function createQuests(map,area,region,data,motion,resetBase){
  const stage=map.getContainer(),card=makeCard(),$=s=>card.querySelector(s);
  const routeButton=$('.q-route'),check=$('.q-check'),note=$('.q-note');
  const list=data.map((item,i)=>({...item,...places[i],index:i}));
  let selected=null,showing=false,serial=0;
  const original=region.trail.geometry.coordinates;
  function setSource(track){
    map.getSource('trail').setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:track}});
    map.getSource('start').setData({type:'Feature',properties:{},geometry:{type:'Point',coordinates:track[0]}});
  }
  function route(visible){
    showing=visible;
    for(const id of ['trail-line','trail-halo','trailhead'])map.setLayoutProperty(id,'visibility',visible?'visible':'none');
    routeButton.innerHTML=routeIcon+(visible?'ბილიკის დამალვა':'ბილიკის ჩვენება');
    routeButton.setAttribute('aria-pressed',String(visible));
    if(visible)setSource(selected.trail);
  }
  function hide(){
    if(!selected)return;
    serial++;unpin();selected.el.setAttribute('aria-expanded','false');
    route(false);setSource(original);
    selected=null;card.hidden=true;
    map.setPaintProperty('trail-line','line-color','#dcfa91');
  }
  function state(q){
    q.el.classList.toggle('conquered',!!q.date);
    q.el.setAttribute('aria-label',q.date?q.title+' · დაპყრობილია':'ლეგენდარული ადგილი '+(q.index+1));
    if(selected!==q)return;
    card.classList.toggle('won',!!q.date);
    $('.q-wall-title').innerHTML=q.date?tick+'შენ · '+new Date(q.date).toLocaleDateString('en-GB')+' · დემო':lock+'დამპყრობელთა კედელი';
    check.innerHTML=q.date?svg('M3 4v6h6M3 10a9 9 0 1 1 1 7')+'დემოს გაუქმება':pinIcon+'ჩექინი · დემო';
    check.setAttribute('aria-pressed',String(!!q.date));
  }
  const neutral={top:0,left:0,bottom:0,right:0};
  function unpin(){
    area.flight=null;
    map.setCenterClampedToGround(true);
    if(map.getPadding().bottom||map.getPadding().left)map.jumpTo({padding:neutral});
  }
  function visit(q){
    const token=++serial;
    map.stop();
    const space=Math.min(stage.clientWidth*.73,Math.max(128,(stage.clientHeight-card.offsetHeight)*.75),425);
    const units=maplibregl.MercatorCoordinate.fromLngLat(q.ll).meterInMercatorCoordinateUnits();
    const zoom=Math.min(19,Math.log2(space/(512*q.span*units)));
    const wide=innerHeight<490&&innerWidth>600;
    const padding={...neutral,left:wide?card.offsetWidth:0,bottom:wide?0:Math.round(Math.min(card.offsetHeight*.86,stage.clientHeight*.38))};
    const target={center:q.ll,zoom,pitch:q.index===0?37:43,bearing:q.index===1?-8:17,padding};
    // Keep the optical center on the exact DEM sample. An offset center can
    // fall onto a different ridge and displace the camera by hundreds of metres.
    map.setCenterClampedToGround(false);
    const startZoom=map.getZoom(),startPitch=map.getPitch(),startElevation=map.getCameraTargetElevation();
    const elevation=q.elevation*area.exaggeration;
    // Terrain tiles may lag the flight. Follow MapLibre's own easing progress
    // with the known DEM height, including the final high-zoom frames.
    const pad=wide?'left':'bottom',from=map.getPadding()[pad],delta=padding[pad]-from;
    if(delta>1)area.flight=tr=>{
      const t=Math.min(1,Math.max(0,(tr.padding[pad]-from)/delta));
      const h=1-(1-t)**3;
      return {elevation:startElevation+(elevation-startElevation)*h,
        pitch:startPitch+(target.pitch-startPitch)*t,zoom:startZoom+(zoom-startZoom)*t};
    };
    const align=()=>{
      area.flight=null;
      if(token!==serial||selected!==q||showing)return;
      map.jumpTo({...target,elevation});
      map.setCenterClampedToGround(true);
    };
    if(motion.matches){align();return}
    map.once('moveend',()=>{
      area.flight=null;
      if(token===serial&&selected===q&&!showing&&map.getCenter().distanceTo(maplibregl.LngLat.convert(q.ll))<3)
        requestAnimationFrame(align);
      else map.setCenterClampedToGround(true);
    });
    map.easeTo({...target,duration:1140});
  }
  function trailView(q){
    serial++;unpin();
    const box=new maplibregl.LngLatBounds(q.ll,q.ll);
    for(const p of q.trail)box.extend(p);
    const landscape=innerHeight<490&&innerWidth>600;
    const padding={top:104,left:landscape?card.offsetWidth+34:25,right:74,bottom:landscape?44:Math.min(card.offsetHeight+51,innerHeight*.55)};
    map.fitBounds(box,{padding,pitch:0,bearing:0,linear:true,duration:motion.matches?0:800,maxZoom:15});
  }
  function open(q){
    hide();resetBase();selected=q;
    q.el.setAttribute('aria-expanded','true');
    card.hidden=false;
    $('.quest-icon').innerHTML=svg(q.icon);
    $('#quest-name').textContent=q.title;
    $('.q-english').textContent=q.name;
    $('#q-height').textContent=Math.round(q.elevation)+' მ';
    $('#q-length').textContent=q.km.toLocaleString('ka-GE')+' კმ';
    note.hidden=q.index!==4;
    note.textContent=q.index===4?'ქალაქიდან გზა ნაკრძალის შესასვლელამდე მიდის. მოდელი შესასვლელიდან დაახლოებით 850 მ-შია.':'';
    map.setPaintProperty('trail-line','line-color','#ebbdff');
    route(false);state(q);visit(q);
  }
  for(const q of list){
    q.key='lagodekhi:checkin-demo:'+q.id;
    try{q.date=Number(localStorage.getItem(q.key))||0}catch{q.date=0}
    q.el=marker(q);stage.append(q.el);state(q);
    q.open=()=>open(q);
    q.el.onclick=q.open;
    q.el.style.setProperty('--lag',(-q.index*.49)+'s');
  }
  check.onclick=()=>{
    const q=selected;
    q.date=q.date?0:Date.now();
    try{if(q.date)localStorage.setItem(q.key,String(q.date));else localStorage.removeItem(q.key)}catch{}
    state(q);
  };
  routeButton.onclick=()=>{
    route(!showing);
    if(showing)trailView(selected);else visit(selected);
  };
  $('.q-close').onclick=()=>{map.stop();hide()};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selected)hide()});
  area.quests=list;
  area.arrangeQuests=(width,height)=>{
    const busy=[];
    const gold=area.gold;
    if(gold)busy.push([gold.x,gold.y-24,22]);
    layout(list,width,height,busy);
  };
  map.on('resize',()=>{
    if(!selected)return;
    const q=selected;
    if(showing)trailView(q);
    else visit(q);
  });
  return {hide,active:()=>!!selected};
}

import {story} from './stories.js?v=42';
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
function marker(){
  const el=document.createElement('button');
  el.className='quest-marker';el.type='button';el.hidden=true;
  el.setAttribute('aria-controls','quest-card');
  el.setAttribute('aria-expanded','false');
  el.innerHTML=`<svg viewBox="0 0 20 20" aria-hidden="true">
    <g class="q-locked">
      <path d="M6.3 6.35C6.6 4.35 8.05 3 10.22 3c2.2 0 3.61 1.27 3.61 3.19 0 3.02-3.92 3.39-3.92 6.16"/>
      <circle cx="9.91" cy="15.95" r="1.17" fill="currentColor" stroke="none"/>
    </g>
    <g class="q-won">
      <path d="M10 18.6C7.2 15.7 3.2 12 3.2 8.25a6.8 6.8 0 1 1 13.6 0c0 3.75-4 7.45-6.8 10.35Z" fill="#bdfba3" stroke="none"/>
      <path d="m6.75 8.3 2.16 2.16 4.28-4.4" stroke="#1d462e" stroke-width="1.85"/>
    </g>
  </svg>`;
  return el;
}

// The 44px button is independent of the smaller icon and its feathered glow.
// Shift only crowded markers, keeping one shared center for both layers.
export function layout(list,width,height,obstacles){
  const occupied=obstacles.slice();
  for(const q of list){
    const el=q.el;
    const t=Math.max(0,Math.min(1,(q.spanPx-43)/44));
    q.markerAlpha=1-t*t*(3-2*t);
    el.style.opacity=q.markerAlpha;
    el.hidden=!q.markerAlpha||!!q.occluded||!q.visible||q.ax<0||q.ax>width||q.ay<0||q.ay>height+20;
    if(el.hidden)continue;
    const detail=Math.min(1,q.spanPx/120);
    const size=width<550?30:33,base=q.ay-13-4*detail;
    let winner,score=Infinity;
    for(const [u,v] of [[0,0],[-.42,0],[.42,0],[-.8,0],[.8,0],[0,-.95],[-.76,-.78],[.76,-.78],[-1.35,0],[1.35,0],[0,-1.78],[-1.55,-1.08],[1.55,-1.08],[-1,-1.8],[1,-1.8]]){
      const x=Math.min(width-22,Math.max(22,q.ax+u*size)),y=Math.min(height-23,Math.max(23,base+v*size));
      let bad=Math.hypot(x-q.ax,y-base);
      if((x>width-79&&y<234)||(x<282&&y<76)||(x<104&&y<124))bad+=160;
      for(const [a,b,r] of occupied)bad+=Math.max(0,size*.5+r-Math.hypot(a-x,b-y))*9;
      if(bad<score){winner=[x,y];score=bad}
      if(!bad)break;
    }
    const [x,y]=winner;occupied.push([x,y,size*.5]);
    q.orbX=x;q.orbY=y;q.diameter=36+6*detail;
    el.style.transform='translate3d('+(x-22)+'px,'+(y-22)+'px,0)';
    el.style.setProperty('--glyph',(17+3*detail)+'px');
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
  const recording=story(card,map,area);
  let selected=null,showing=false,serial=0;
  let cancelAlignment=()=>{};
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
    serial++;recording.stop();unpin();selected.el.setAttribute('aria-expanded','false');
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
    cancelAlignment();
    area.flight=null;
    map.setCenterClampedToGround(true);
    if(map.getPadding().bottom||map.getPadding().left)map.jumpTo({padding:neutral});
  }
  function visit(q){
    cancelAlignment();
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
    // A coarse DEM may trigger MapLibre's camera collision correction while
    // approaching a gorge. Realign once after the ground under the site loads.
    // Never override a manual pan, zoom, or rotation.
    const interrupt=e=>{if(e.originalEvent)cancelAlignment()};
    const settled=()=>{
      if(token!==serial||map.isMoving()||selected!==q||showing)return;
      const ground=map.queryTerrainElevation(q.ll);
      if(ground==null||Math.abs(ground-elevation)>2)return;
      cancelAlignment();
      if(Math.abs(map.getZoom()-zoom)>.2||Math.abs(map.getPitch()-target.pitch)>4)align();
    };
    const timeout=setTimeout(()=>cancelAlignment(),10000);
    cancelAlignment=()=>{
      clearTimeout(timeout);map.off('groundready',settled);map.off('movestart',interrupt);
      cancelAlignment=()=>{};
    };
    map.on('movestart',interrupt);map.on('groundready',settled);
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
    hide();resetBase();selected=q;recording.show(q.id,q,()=>{serial++;cancelAlignment();area.flight=null;route(false)});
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
    q.el=marker();stage.append(q.el);state(q);
    q.open=()=>open(q);
    q.el.onclick=q.open;
  }
  check.onclick=()=>{
    const q=selected;
    q.date=q.date?0:Date.now();
    try{if(q.date)localStorage.setItem(q.key,String(q.date));else localStorage.removeItem(q.key)}catch{}
    state(q);map.triggerRepaint();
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
    if(!selected||card.classList.contains('listening'))return;
    const q=selected;
    if(showing)trailView(q);
    else visit(q);
  });
  return {hide,active:()=>!!selected};
}

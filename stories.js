import {player} from './player.js?v=55';
const root='/api/stories',headers={'X-Story':'1'};
const builtin={
  demidov:'./stories/demidov.mp3?v=53',
  lake:'./stories/lake.mp3?v=55',
  meteo:'./stories/meteo.mp3?v=55',
  ninoskhevi:'./stories/ninoskhevi.mp3?v=53',
  rocho:'./stories/rocho.mp3?v=53',
};
let access,loading;
async function sync(){
  try{
    const res=await fetch(root,{method:'POST',headers});
    if(!res.ok)throw Error();
    access=await res.json();
    if(!access.admin&&new URLSearchParams(location.search).has('studio')&&!location.search.includes('signed')){
      location.replace('/signin-with-chatgpt?return_to='+encodeURIComponent('/?studio&signed'));
    }
  }catch{access=null}
}
loading=sync();
const icon=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>';
const listen=icon('M3 15v-3a9 9 0 0 1 18 0v3M3 13h4v7H5a2 2 0 0 1-2-2zm18 0h-4v7h2a2 2 0 0 0 2-2z')+'ისტორიის მოსმენა';
export function story(card,map,area){
  const row=document.createElement('div');
  row.className='story';
  row.innerHTML='<button type="button" class="listen">'+listen+'</button><button type="button" class="replace" aria-label="აუდიოს შეცვლა" title="აუდიოს შეცვლა" hidden>'+icon('M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5')+'</button><input hidden type="file" accept=".mp3,.m4a,.wav,.ogg,.webm,.flac,audio/*"><audio hidden preload="none"></audio><small role="status" hidden></small>';
  card.append(row);
  const [btn,replace,input,audio,msg]=row.children;
  const controls=player(row,audio,map,area,()=>{stop();btn.focus()});
  let id,chosen,busy=false,place,focus,session=0;
  const note=t=>{msg.hidden=!t;msg.textContent=t};
  const update=()=>{
    const file=access?.files?.[id]||builtin[id];
    replace.hidden=!access?.admin||!file;
    btn.disabled=replace.disabled=busy;
    btn.title=access?.admin&&!file?'აუდიოს ატვირთვა':'';
    if(access?.admin)row.dataset.lock=access.ipLocked?'ip':'device';
  };
  function stop(){
    session++;controls.reset();audio.pause();audio.removeAttribute('src');audio.load();
    audio.hidden=true;btn.hidden=false;note('');
  }
  function show(value,site,reset){
    stop();id=value;place=site;focus=reset;update();
    loading.then(update);
  }
  const pick=()=>{chosen=id;input.value='';input.click()};
  replace.onclick=pick;
  btn.onclick=async()=>{
    const token=++session;note('');
    if(!access&&!builtin[id]){loading=sync();await loading;update()}
    if(token!==session)return;
    const remote=access?.files?.[id];
    if(!remote&&!builtin[id]){
      if(!access)return note('დაკავშირება ვერ მოხერხდა. სცადე თავიდან.');
      if(access.admin)return pick();
      loading=sync();await loading;update();
      if(token!==session)return;
      if(!access?.files?.[id])return note('ამ ადგილის ისტორია ჯერ არ დამატებულა.');
    }
    const src=access?.files?.[id]?root+'/'+id+'?v='+access.files[id]:builtin[id];
    focus?.();
    audio.src=src;btn.hidden=true;controls.open(place);
    try{await audio.play()}catch(e){
      if(token===session&&e.name!=='AbortError'&&e.name!=='NotAllowedError'){stop();note('აუდიო ვერ ჩაირთო. სცადე თავიდან.')}
    }
  };
  input.onchange=async()=>{
    const file=input.files[0],target=chosen;
    if(!file||busy||target!==id)return;
    if(file.size>25*1024*1024)return note('ფაილი არ უნდა აღემატებოდეს 25 მბ-ს.');
    const prior=access.files[target];
    if(prior&&!confirm('შევცვალო ამ ადგილის აუდიო?'))return;
    busy=true;stop();update();note('იტვირთება…');
    const url=URL.createObjectURL(file);
    try{
      const sample=new Audio();
      await new Promise((ok,fail)=>{sample.onloadedmetadata=ok;sample.onerror=()=>fail(Error('გამოიყენე აუდიოფაილი, მაგალითად MP3.'));sample.preload='metadata';sample.src=url});
      const res=await fetch(root+'/'+target,{method:'PUT',body:file,headers:{...headers,...(prior?{'X-Replace':prior}:{})}});
      if(!res.ok){
        if(res.status===409)await sync();
        throw Error(({403:'ატვირთვის უფლება არ გაქვს.',409:'აუდიო უკვე შეიცვალა. სცადე თავიდან.',415:'გამოიყენე MP3, M4A, WAV, OGG, WebM ან FLAC.'})[res.status]||'ატვირთვა ვერ მოხერხდა.');
      }
      access.files[target]=(await res.json()).etag;
      if(target===id)note('აუდიო შენახულია');
    }catch(e){if(target===id)note(e instanceof TypeError?'ატვირთვა ვერ მოხერხდა. სცადე თავიდან.':e.message)}
    finally{URL.revokeObjectURL(url);busy=false;update()}
  };
  return {show,stop};
}

// Recordings and licensing are listed in audio-credits.txt. Only the current
// habitat and the rotor flyby need to be resident on mobile.
const beds={
  falls:{cascade:.8},lake:{shore:.53},stream:{brook:.64},
  birds:{grove:.61},wild:{woods:.56},
  village:{children:.46,grove:.15},field:{tractor:.42,grove:.17},
  party:{gathering:.36,children:.32}
};
const calls={wild:['wolves',.39,37],village:['rooster',.34,24],party:['cheer',.49,17]};

// Blend once in decoded PCM, across both encoder boundaries. The final
// sample flows directly into loopStart, even with decoder padding.
export function seam(buffer){
  const pad=Math.ceil(.065*buffer.sampleRate);
  const end=buffer.length-pad;
  const n=Math.min(Math.floor(.96*buffer.sampleRate),Math.floor(buffer.length/5));
  for(let c=0;c<buffer.numberOfChannels;c++){
    const pcm=buffer.getChannelData(c);
    for(let i=0;i<n;i++){
      const a=i*Math.PI/(2*n);
      pcm[end-n+i]=pcm[end-n+i]*Math.cos(a)+pcm[pad+i]*Math.sin(a);
    }
  }
  return {buffer,start:(pad+n)/buffer.sampleRate,end:end/buffer.sampleRate};
}

export function fieldRecordings(ctx){
  const buffers=new Map(),playing=new Map();
  const master=ctx.createGain();
  const land=ctx.createStereoPanner?.()||ctx.createGain();
  const sky=ctx.createStereoPanner?.()||ctx.createGain();
  land.connect(master);sky.connect(master);master.connect(ctx.destination);
  let current='',volume=0,alarm,ended=false,quiet=false,ducked=false;
  const stopRequests=new AbortController();
  function fetchClip(key){
    if(buffers.has(key))return buffers.get(key);
    const task=fetch(new URL('./audio/'+key+'.mp3',import.meta.url),{signal:stopRequests.signal})
      .then(res=>{if(!res.ok)throw Error(key);return res.arrayBuffer()})
      .then(bytes=>ctx.decodeAudioData(bytes))
      .then(buffer=>{
        if(key==='rooster'||key==='wolves'||key==='cheer')return {buffer};
        return seam(buffer);
      }).catch(e=>{
        buffers.delete(key);
        if(!ended)console.warn('Audio unavailable',key,e.message);
      });
    buffers.set(key,task);
    return task;
  }
  function fade(param,value,delay){
    if(!param)return;
    const t=ctx.currentTime;
    param.setTargetAtTime(value,t,delay);
  }
  function release(key,entry){
    clearTimeout(entry.timeout);
    if(entry.src){
      entry.src.onended=null;
      entry.src.stop();entry.src.disconnect();entry.gain.disconnect();
    }
    if(playing.get(key)===entry)playing.delete(key);
    if(key!=='rotor')buffers.delete(key);
  }
  function set(key,value,rate=1,once=false){
    let entry=playing.get(key);
    const rotor=key==='rotor';
    if(value<.001)value=0;
    if(!entry){
      if(!value||ended)return;
      entry={level:value,rate};
      playing.set(key,entry);
      fetchClip(key).then(clip=>{
        if(ended||playing.get(key)!==entry)return;
        if(!clip||entry.level===0){release(key,entry);return}
        const src=entry.src=ctx.createBufferSource(),gain=entry.gain=ctx.createGain();
        src.buffer=clip.buffer;
        src.playbackRate.value=entry.rate;
        if(!once){src.loop=true;src.loopStart=clip.start;src.loopEnd=clip.end}
        else src.onended=()=>release(key,entry);
        gain.gain.value=0;
        src.connect(gain).connect(rotor?sky:land);
        fade(gain.gain,entry.level,once?.022:rotor?.055:.28);
        src.start(0,once?0:rotor?2.2:clip.start+Math.random()*(clip.end-clip.start));
      });
      return;
    }
    if(Math.abs(entry.rate-rate)>.0005){
      entry.rate=rate;
      if(entry.src)fade(entry.src.playbackRate,rate,.05);
    }
    if(entry.level===value)return;
    entry.level=value;
    clearTimeout(entry.timeout);
    if(entry.src)fade(entry.gain.gain,value,rotor?.043:.22);
    if(!value)entry.timeout=setTimeout(()=>release(key,entry),rotor?410:1850);
  }
  let pan=0;
  function rotors(level,x,rate){
    if(ended)return;
    if(quiet||ducked||document.hidden)level=0;
    if(!level&&!playing.has('rotor'))return;
    if(level&&Math.abs(x-pan)>.004){fade(sky.pan,x,.045);pan=x}
    set('rotor',level*.91,rate);
  }
  const nextCall={};
  function cue(){
    const spec=calls[current];
    if(!spec||quiet||ended)return;
    const [key,amount,gap]=spec,t=ctx.currentTime;
    if(t>=(nextCall[key]||0)&&volume>.055&&!ducked){
      set(key,volume*amount,1,true);
      nextCall[key]=t+gap*(.82+Math.random()*.52);
    }
    alarm=setTimeout(cue,Math.max(1,(nextCall[key]||0)-t)*1000);
  }
  function mix(kind,level,position,muted,narrating){
    if(ended)return;
    if(quiet!==muted){quiet=muted;fade(master.gain,muted?0:1,.025)}
    if(ducked!==narrating){ducked=narrating;fade(land.gain,ducked?.12:1,.15)}
    if(quiet||ducked)rotors(0,0,1);
    if(quiet||level<.003){kind='';level=0}
    const changed=kind!==current;
    const bed=beds[kind]||{};
    if(changed){
      clearTimeout(alarm);
      for(const key of playing.keys())if(key!=='rotor'&&!(key in bed))set(key,0);
      current=kind;
      if(calls[current])alarm=setTimeout(cue,current==='party'?530:1870);
    }
    volume=level;
    for(const [key,weight] of Object.entries(bed))set(key,level*weight);
    fade(land.pan,position,.18);
  }
  fetchClip('rotor');
  return {mix,rotors,dispose(){
    ended=true;clearTimeout(alarm);stopRequests.abort();
    for(const [key,entry] of playing)release(key,entry);
    buffers.clear();master.disconnect();
  }};
}

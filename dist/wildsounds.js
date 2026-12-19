import {lullaby} from './song.js?v=41';
// Recordings and licensing are listed in audio-credits.txt. Only the current
// habitat and the rotor flyby need to be resident on mobile.
const levels={cascade:.069,shore:.052,brook:.048,woods:.058,grove:.056,tractor:.028};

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
  const land=ctx.createGain();
  const sky=ctx.createStereoPanner?.()||ctx.createGain();
  land.connect(master);sky.connect(master);master.connect(ctx.destination);
  const music=lullaby(ctx,master);
  let ended=false,quiet=false,ducked=false;
  music.level(.024);
  const stopRequests=new AbortController();
  function fetchClip(key){
    if(buffers.has(key))return buffers.get(key);
    const task=fetch(new URL('./audio/'+key+'.mp3',import.meta.url),{signal:stopRequests.signal})
      .then(res=>{if(!res.ok)throw Error(key);return res.arrayBuffer()})
      .then(bytes=>ctx.decodeAudioData(bytes))
      .then(buffer=>{
        if(key==='rooster'||key==='wolves')return {buffer};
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
        fade(gain.gain,entry.level,once?.13:rotor?.11:1.3);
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
    if(entry.src)fade(entry.gain.gain,value,rotor?.106:1.15);
    if(!value)entry.timeout=setTimeout(()=>release(key,entry),rotor?920:6800);
  }
  let pan=0;
  function rotors(level,x,rate){
    if(ended)return;
    if(quiet||ducked||document.hidden)level=0;
    if(!level&&!playing.has('rotor'))return;
    if(level&&Math.abs(x-pan)>.004){fade(sky.pan,x,.045);pan=x}
    set('rotor',level*.079,rate);
  }
  const calls={wolves:{at:13,weight:0},rooster:{at:17,weight:0}};
  const alarm=setInterval(()=>{
    if(ended||quiet||ducked||ctx.state!=='running')return;
    for(const [key,c] of Object.entries(calls)){
      if(c.weight>.44&&ctx.currentTime>c.at){
        set(key,c.weight*.022,1,true);
        c.at=ctx.currentTime+65+Math.random()*55;
      }
    }
  },2300);
  function mix(weights,muted,narrating){
    if(ended)return;
    if(quiet!==muted){quiet=muted;fade(master.gain,muted?0:1,.06)}
    if(ducked!==narrating){
      ducked=narrating;fade(land.gain,ducked?.12:1,.55);
      music.level(ducked?.004:.024);
    }
    if(quiet||ducked)rotors(0,0,1);
    for(const [key,volume] of Object.entries(levels))set(key,quiet?0:volume*weights[key]);
    calls.wolves.weight=weights.wild;
    calls.rooster.weight=weights.rural;
    for(const [key,c] of Object.entries(calls)){
      if(playing.has(key))set(key,quiet?0:c.weight*.022,1,true);
    }
  }
  fetchClip('rotor');
  return {mix,rotors,dispose(){
    ended=true;music.stop();clearInterval(alarm);stopRequests.abort();
    for(const [key,entry] of playing)release(key,entry);
    buffers.clear();master.disconnect();
  }};
}

export function soundscape(map, falls) {
  const button=document.querySelector('#audio');
  let ctx, gain, pan, muted=localStorage.getItem('falls-muted')==='1';
  const point=maplibregl.LngLat.convert(falls);
  function update(){
    button.setAttribute('aria-pressed',String(muted));
    button.title=muted?'ხმის ჩართვა':'ხმის გამორთვა';
    button.setAttribute('aria-label',button.title);
    if(!gain)return;
    const z=map.getZoom(), d=map.getCenter().distanceTo(point);
    const proximity=Math.max(0,1-d/480), zoom=Math.max(0,Math.min(1,(z-12.5)/4));
    const level=muted||document.hidden?0:zoom**2*proximity**1.6;
    const t=ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(level,t,muted?.025:.18);
    if(!level) gain.gain.setValueAtTime(0,t+(muted?.25:1.8));
    if(pan)pan.pan.setTargetAtTime(Math.max(-.8,Math.min(.8,(map.project(point).x/map.getContainer().clientWidth-.5)*1.4)),t,.2);
  }
  function unlock(){
    if(muted)return;
    if(!ctx){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio){button.hidden=true;return}
      ctx=new Audio();
      gain=ctx.createGain();gain.gain.value=0;
      pan=ctx.createStereoPanner?.();
      if(pan)gain.connect(pan).connect(ctx.destination);else gain.connect(ctx.destination);
      // Independently modulated rumble, midrange turbulence and spray.
      for(const [hz,level,rate] of [[145,.52,.12],[750,.24,.27],[4100,.085,.39]]){
        const buffer=ctx.createBuffer(2,ctx.sampleRate*6,ctx.sampleRate);
        for(let c=0;c<2;c++){
          const a=buffer.getChannelData(c);
          for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
        }
        const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),mix=ctx.createGain();
        src.buffer=buffer;src.loop=true;filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.58;
        mix.gain.value=level;
        const lfo=ctx.createOscillator(), depth=ctx.createGain();
        depth.gain.value=level*.105;lfo.frequency.value=rate;
        lfo.connect(depth).connect(mix.gain);lfo.start();
        src.connect(filter).connect(mix).connect(gain);src.start();
      }
    }
    if(ctx.state!=='running')ctx.resume().catch(()=>{});
    update();
  }
  button.onclick=()=>{muted=!muted;localStorage.setItem('falls-muted',+muted);unlock();update()};
  for(const event of ['click','keydown','pointerdown','touchend'])window.addEventListener(event,()=>{if(ctx?.state!=='running')unlock()},{passive:true});
  document.addEventListener('visibilitychange',update);map.on('move',update);update();
}

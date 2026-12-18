// Each phrase has its own release. Stopping the caller's timer leaves no
// looping sources, worklets or auxiliary clocks running in distant habitats.
export function wildSounds(ctx,noise,channels,layer,voice){
  const rand=(lo,hi)=>lo+Math.random()*(hi-lo);
  const wave=partials=>ctx.createPeriodicWave(
    new Float32Array(partials.length+1),Float32Array.of(0,...partials));
  const howl=wave([1,.32,.15,.05,.036,.022,.01]);
  const crow=wave([.72,1,.48,.26,.13,.16,.06,.035]);
  const child=wave([.62,.86,.34,.13,.25,.16,.09,.03,.02]);
  const crowd=wave([.75,.43,.39,.64,.46,.19,.1,.14,.15,.08,.04]);
  const diesel=wave([.34,.14,.55,.22,.67,.19,.27,.18,.24,.08,.1,.05,.08,.02]);
  let nextWolf=0,nextRooster=0,nextBell=0;

  // A common clock for the overlapping beds avoids gaps on fast scene changes.
  let bus,time;
  function play(node,start,duration,side,amp,fade,release,filter){
    const at=time+start,end=at+duration;
    const volume=ctx.createGain(),v=volume.gain;
    v.setValueAtTime(0,at);
    v.linearRampToValueAtTime(amp,at+fade);
    v.setValueAtTime(amp*.94,end-release);
    v.linearRampToValueAtTime(0,end);
    if(filter)node.connect(filter).connect(volume);
    else node.connect(volume);
    const pan=ctx.createStereoPanner?.();
    if(pan){pan.pan.value=side;volume.connect(pan).connect(bus)}
    else volume.connect(bus);
    if(filter)node.start(at,rand(0,noise.duration*.8));
    else node.start(at);
    node.stop(end+.01);
    return v;
  }
  function wash(hz,q,amp,side,start=0,length=2.55,edge=.55){
    const sound=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
    sound.buffer=noise;sound.loop=true;
    filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q;
    return play(sound,start,length,side,amp,edge,edge,filter);
  }
  // Gliding fundamentals, small pitch irregularities and a soft vibrato.
  function call(shape,start,length,base,notes,amp,side,vibrato=0,attack=.15){
    const tone=ctx.createOscillator(),at=time+start;
    tone.setPeriodicWave(shape);
    tone.frequency.setValueAtTime(base*notes[0],at);
    for(let i=1;i<notes.length;i++){
      tone.frequency.exponentialRampToValueAtTime(
        base*notes[i]*rand(.992,1.008),at+length*i/(notes.length-1));
    }
    if(vibrato){
      const lfo=ctx.createOscillator(),depth=ctx.createGain();
      lfo.frequency.value=rand(4.2,6.4);depth.gain.value=vibrato;
      lfo.connect(depth).connect(tone.detune);
      lfo.start(at);lfo.stop(at+length);
    }
    play(tone,start,length,side,amp,length*attack,length*.36);
  }
  function laugh(start,side){
    const f=rand(395,575),speed=rand(.133,.182);
    for(let i=0;i<4;i++){
      call(child,start+i*speed,speed*rand(.72,.94),f*(1-i*.047),
        [.88,1.1,1.04,.8],rand(.016,.028)*(1-i*.14),side);
    }
  }
  function voices(n){
    for(let i=0;i<n;i++){
      const side=rand(-.86,.86),start=rand(.01,1.73);
      const junior=i%3!==0;
      call(junior?child:crowd,start,rand(.49,1.04),junior?rand(317,578):rand(168,268),
        i%2?[.72,.79,1,1.1,1,.8]:[.92,1.24,1.19,.95,.72],rand(.008,.018),side,21);
    }
  }
  function birds(side){
    const f=rand(1400,2370);
    for(let i=0;i<3;i++)voice(bus,time+.24+i*.18,rand(.16,.27),
      [f*.93,f*1.32,f*1.25,f*.88],rand(.012,.024),side);
  }
  function woods(side){
    wash(320,.71,.072,-.2);wash(1700,.86,.022,.36);
    if(time>=nextWolf){
      // A lower, fainter returning voice from the far side of the gorge.
      const f=rand(320,405),arc=[.59,.87,1.05,1.11,1.09,1.1,1.06,.98,.92,.74,.56];
      call(howl,.24,3.85,f,arc,.052,side,11,.23);
      call(howl,.48,4.03,f*.993,arc,.011,-side,7,.28);
      call(howl,1.31,2.78,f*.79,[.74,.89,1,1.06,1,.98,.95,.76,.55],.016,-side,18,.25);
      nextWolf=time+rand(14,24);
    }else if(Math.random()<.69)birds(side);
  }
  function hamlet(side){
    wash(750,.72,.045,.21);voices(3);
    if(time>=nextRooster){
      const f=rand(535,615),speed=rand(.94,1.09);
      for(const [start,span,notes] of [
        [0,.195,[.77,.98,.94,.89]],[.163,.161,[.89,.8,.78]],
        [.288,.31,[.84,1.07,1.12,1.08]],[.56,.158,[.95,.89,.9]],
        [.671,1.16,[.91,1.05,1.03,1,.98,1,.96,.92,.72,.56]]
      ])call(crow,.1+speed*start,speed*span,f,notes,.044,side,23,.08);
      nextRooster=time+rand(10,17);
    }else laugh(rand(.04,.97),-side);
  }
  function engine(side){
    // Uneven four-stroke firing cadence and a band of rattling exhaust.
    const rate=rand(29,35),rattle=wash(455,.94,.072,side);
    wash(146,.74,.165,side);
    const motor=ctx.createOscillator();
    motor.setPeriodicWave(diesel);
    motor.frequency.setValueAtTime(rate,time);
    motor.frequency.linearRampToValueAtTime(rate*1.055,time+.97);
    motor.frequency.linearRampToValueAtTime(rate*.98,time+2.55);
    const level=play(motor,0,2.55,side,.091,.55,.55);
    for(let i=1;i<rate*2.52;i++){
      const t=time+i/rate,edge=Math.min(1,i/(rate*.55),(2.54-i/rate)/.55);
      const pulse=edge*(i%4===0?1:rand(.52,.79));
      rattle.setValueAtTime(.16*pulse,t);rattle.linearRampToValueAtTime(.023*edge,t+.022);
      level.setValueAtTime(.11*pulse,t);level.linearRampToValueAtTime(.049*edge,t+.021);
    }
  }
  function celebration(side){
    wash(720,.73,.083,-.23);wash(1510,.75,.036,.33);
    voices(8);laugh(rand(.08,1.41),side);
    // A scatter of hand-claps and a small, inharmonic chime.
    for(let i=0;i<7;i++)wash(rand(920,1810),1.2,rand(.047,.12),rand(-.72,.72),
      rand(.02,1.96),rand(.042,.096),.003);
    if(time>=nextBell){
      const root=Math.random()<.5?784:987.77;
      for(const [ratio,gain] of [[1,.024],[2.016,.01],[2.69,.006],[4.19,.005]]){
        voice(bus,time+.08,1.12,[root*ratio,root*ratio*.999],gain,-side);
        voice(bus,time+.53,1.26,[root*ratio*.75,root*ratio*.749],gain*.85,-side);
      }
      nextBell=time+rand(5,9);
    }
  }
  function river(){
    wash(304,.7,.22,.16);wash(1080,.74,.115,-.28);wash(3640,.8,.06,.33);
    for(let i=0;i<12;i++){
      const f=rand(355,1350),side=rand(-.83,.83);
      voice(bus,time+rand(.01,1.99),rand(.059,.161),[f,f*1.21,f*1.52],rand(.004,.014),side);
    }
  }
  const habitats={stream:river,wild:woods,village:hamlet,field:engine,party:celebration};
  return function accent(kind){
    if(!habitats[kind]||!channels[kind])return 0;
    bus=channels[kind];time=ctx.currentTime+.04;
    habitats[kind](rand(-.58,.58));
    return 2000;
  };
}

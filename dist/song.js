// Original 6/8 lullaby in D, one change of harmony per bar.
// Notes decay across bar boundaries. There is no audio-file restart.
export function lullaby(ctx,destination){
  const bus=ctx.createGain(),echo=ctx.createDelay(2),returnGain=ctx.createGain();
  bus.gain.value=0;echo.delayTime.value=1.17;returnGain.gain.value=.21;
  bus.connect(destination);bus.connect(echo).connect(returnGain).connect(destination);
  const chords=[[38,50,57,64,66],[38,54,57,62,69],[35,50,54,61,66],[35,47,54,57,62],
    [31,47,50,57,62],[31,43,50,59,66],[33,45,52,59,62],[33,49,52,57,64],
    [38,50,54,61,69],[37,49,57,62,66],[35,47,54,57,62],[30,45,50,57,61],
    [31,43,50,59,66],[33,45,52,57,62],[38,50,57,64,66],[38,45,54,57,62]];
  const phrase=[74,76,78,0,71,69,66,0,78,81,76,73,74,69,66,0];
  let next=ctx.currentTime+.1,bar=0,timer;
  function tone(note,at,length,amount,soft){
    const oscillator=ctx.createOscillator(),amp=ctx.createGain();
    oscillator.type=soft?'sine':'triangle';
    oscillator.frequency.value=440*2**((note-69)/12);
    amp.gain.setValueAtTime(0,at);
    amp.gain.linearRampToValueAtTime(amount,at+(soft?1.35:.09));
    amp.gain.exponentialRampToValueAtTime(.00001,at+length);
    oscillator.connect(amp).connect(bus);
    oscillator.start(at);oscillator.stop(at+length+.1);
    oscillator.onended=()=>{oscillator.disconnect();amp.disconnect()};
  }
  function schedule(){
    if(next<ctx.currentTime)next=ctx.currentTime+.06;
    if(next<ctx.currentTime+1.3){
      const c=chords[bar];
      tone(c[0],next,8,.19,true);tone(c[2],next+.03,7,.105,true);
      [1,2,4,3].forEach((k,i)=>tone(c[k],next+[0,.79,1.56,3.14][i],3.9,i===0?.108:.066,false));
      if(phrase[bar])tone(phrase[bar],next+2.34,4.9,.08,true);
      bar=(bar+1)%chords.length;next+=4.68;
    }
    timer=setTimeout(schedule,630);
  }
  schedule();
  return {level(v){bus.gain.setTargetAtTime(v,ctx.currentTime,1.6)},
    stop(){clearTimeout(timer);bus.disconnect();echo.disconnect();returnGain.disconnect()}};
}

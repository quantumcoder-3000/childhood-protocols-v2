// Event-driven Web Audio Foley. All effects are synthesized locally.
let ctx,bus,noise,ambience,filter,level,step=0,wasWet=false,lastCall=0,stamp=0,thunder,engine;
export function unlock(){
  if(!window.AudioContext)return;
  if(ctx){ctx.resume();return;}
  ctx=new AudioContext();bus=ctx.createGain();bus.gain.value=.46;
  const limiter=ctx.createDynamicsCompressor();bus.connect(limiter).connect(ctx.destination);
  noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const a=noise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
  ambience=ctx.createBufferSource();ambience.buffer=noise;ambience.loop=true;
  filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=.63;
  level=ctx.createGain();level.gain.value=0;
  ambience.connect(filter).connect(level).connect(bus);ambience.start();
  engine=ctx.createOscillator();engine.type='triangle';engine.frequency.value=59;
  const g=ctx.createGain();g.gain.value=0;engine.amplitude=g.gain;
  engine.connect(g).connect(bus);engine.start();
  document.addEventListener('visibilitychange',()=>{if(document.hidden)ctx.suspend();else ctx.resume();});
}
function hit(freq,end,duration,volume,type='noise',delay=0){
  if(!ctx)return;
  const t=ctx.currentTime+delay,g=ctx.createGain();
  const osc=type==='noise'?ctx.createBufferSource():ctx.createOscillator();
  let f;
  if(type==='noise'){
    osc.buffer=noise;const tone=ctx.createBiquadFilter();
    tone.type='bandpass';tone.Q.value=.9;osc.connect(tone).connect(g);f=tone.frequency;
  }else{osc.type=type;osc.connect(g);f=osc.frequency;}
  f.setValueAtTime(freq,t);f.exponentialRampToValueAtTime(end,t+duration);
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(volume,t+.018);
  g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  g.connect(bus);osc.start(t);osc.stop(t+duration+.02);
}
export function action(key){
  if(key==='e'||key==='f')hit(580,260,.13,.094,'triangle');
  if(key===' ')hit(330,140,.15,.13);
  if(key==='v'||key==='m'||key==='p')hit(1100,470,.086,.041,'sine');
}
export function sound(dt,t,p,w,state,keys,paused){
  if(!ctx)return;
  bus.gain.setTargetAtTime(paused?0:+document.getElementById('sfx').value*.005,ctx.currentTime,.08);
  if(paused)return;
  const {x,z}=p.mesh.position,wet=w.skyUniforms.rain.value,swim=p.swimming;
  const surf=z<-48490?Math.min(1,(-z-48490)/138):0;
  const water=Math.hypot(x+52,z-68)<47||Math.abs(z-165-55*Math.sin(x*.004))<27;
  const storm=w.weather==='storm',motor=p.onBoat?Math.abs(w.playableBoat.speed):0;
  const launch=state.launchPhase&&state.launchPhase!=='IdleOnPad'&&state.launchPhase!=='Orbit';
  const rain=w.weather==='snow'?0:wet;
  filter.frequency.setTargetAtTime(swim&&p.dive>.4?164:launch?124:water?711:350+rain*2570,ctx.currentTime,.11);
  level.gain.setTargetAtTime(launch?.48:.028+rain*(storm?.23:.13)+(water?.067:0)+surf*(.077+.048*Math.sin(t*1.25)),ctx.currentTime,.13);
  const tractor=w.tractorNoise||0,shop=w.shopNoise||0,truck=p.truck;
  if(shop>0&&t>stamp){
    stamp=t+1.03;
    hit(491,89,.169,.18*shop);hit(178,54,.242,.14*shop,'triangle',.05);
  }
  engine.amplitude.setTargetAtTime(p.onBoat?.072:truck?.081:tractor*.098+shop*.041,ctx.currentTime,.06);
  engine.frequency.setTargetAtTime(p.onBoat?58+motor*6:truck?52+Math.abs(truck.speed)*2.6+3*Math.sin(t*38):tractor?47+14*tractor+3*Math.sin(t*29):75,ctx.currentTime,.04);
  if(w.thunder&&w.thunder!==thunder){thunder=w.thunder;hit(210,37,2.8,.78,'noise',.38);}
  if(w.train.s.active||truck)return;
  if(swim!==wasWet){wasWet=swim;hit(2300,202,.87,.4);}
  const moving=keys.w||keys.a||keys.s||keys.d;
  step-=dt;
  if(step<=0){
    if(swim||motor){
      hit(754,273,.41,.16);hit(435,890,.12,.064,'sine',.1);step=motor?.19:.62;
    }else if(p.onBike&&Math.abs(p.bike.speed)>.45){
      hit(3700,2370,.06,.062);step=.035+1/(3+Math.abs(p.bike.speed));
    }else if(!p.onBike&&moving&&p.grounded){
      const stone=Math.abs(x+180)<140&&Math.abs(z+48155)<77||Math.abs(z+48510)<45&&x>=-35&&x<=45||Math.abs(x-260)<45&&Math.abs(z+179)<14||Math.abs(x)<4&&Math.abs(z)<54,wood=Math.abs(x+46)<2&&z>32&&z<58;
      hit(stone?830:wood?292:1900,132,.19,.13);
      if(stone||wood)hit(wood?180:95,65,.108,.107,'triangle');
      if(rain>.5)hit(2800,530,.18,.075);
      step=keys.shift?.235:.39;
    }
  }
  if(t-lastCall>5.1){
    lastCall=t;
    if(swim)hit(220,660,.28,.039,'sine');
    else if(Math.hypot(x,z)<33){hit(281,112,.21,.088,'triangle');hit(260,126,.22,.068,'triangle',.31);}
    else if(Math.abs(x-590)<36&&Math.abs(z-600)<50)hit(152,77,1.56,.13,'sawtooth');
    else if(!storm){
      const f=state.isNightTime()?4690:2430;
      for(let i=0;i<3;i++)hit(f,f*(1.22+.14*Math.random()),.117,.028,'sine',i*.158);
    }
  }
}

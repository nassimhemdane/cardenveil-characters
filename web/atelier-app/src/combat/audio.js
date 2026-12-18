// Original procedural sound design. No external recordings, services or combat RNG.
import {DEFAULT_JUICE,normalizeJuice} from './juice.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function noise(ctx,seconds,seed=1){const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*seconds),ctx.sampleRate),d=b.getChannelData(0);let n=seed|0;for(let i=0;i<d.length;i++){n=(Math.imul(n,1664525)+1013904223)|0;d[i]=n/2147483648;}return b;}
export function synthesize(ctx,destination,family='slash',at=ctx.currentTime,seed=1,intensity=1){
 const nodes=[],volume=clamp(intensity,0,1.3),variation=.96+(Math.abs(seed)%9)*.01;
 const tone=(freq,end,duration,amp,type='sine',offset=0)=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=at+offset;o.type=type;o.frequency.setValueAtTime(freq*variation,t);o.frequency.exponentialRampToValueAtTime(Math.max(15,end*variation),t+duration);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,amp*volume),t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g).connect(destination);o.start(t);o.stop(t+duration+.01);o.onended=()=>{o.disconnect();g.disconnect();};nodes.push(o);};
 const breath=(freq,duration,amp,filter='bandpass',offset=0)=>{const o=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain(),t=at+offset;o.buffer=noise(ctx,duration,seed+nodes.length);f.type=filter;f.frequency.setValueAtTime(freq*variation,t);f.frequency.exponentialRampToValueAtTime(Math.max(80,freq*.35),t+duration);f.Q.value=1.2;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,amp*volume),t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(f).connect(g).connect(destination);o.start(t);o.stop(t+duration+.01);o.onended=()=>{o.disconnect();f.disconnect();g.disconnect();};nodes.push(o);};
 if(['hover','select','reject','item'].includes(family)){breath(family==='reject'?600:2400,.065,.09);tone(family==='reject'?180:family==='item'?460:700,220,.07,.045,'sine');}
 else if(family==='slash'){breath(2600,.17,.35);tone(150,45,.15,.25);tone(1500,650,.11,.07,'triangle');}
 else if(family==='projectile'){breath(3400,.14,.3);tone(800,180,.1,.13,'triangle');tone(160,50,.12,.19,'sine',.04);}
 else if(family==='heavy'){breath(500,.3,.45,'lowpass');tone(100,27,.32,.5);tone(58,24,.24,.2,'triangle');}
 else if(family==='guard'){breath(4500,.1,.22);for(const f of [780,1217,1910])tone(f,f*.94,.22,.07,'sine');}
 else if(family==='heal'){for(const [i,f] of [392,494,587].entries())tone(f,f*1.01,.3,.065,'sine',i*.05);breath(2600,.25,.07);}
 else if(family==='initiative'){tone(220,330,.18,.1,'triangle');tone(440,440,.17,.08,'sine',.09);breath(1100,.11,.08);}
 else if(family==='talons'){breath(3600,.22,.25);tone(210,74,.25,.17,'sawtooth');}
 else if(family==='fate'){breath(1800,.3,.25);tone(270,750,.23,.09,'triangle');tone(140,46,.18,.2,'sine',.12);}
 else if(['crow','blackout','echoes'].includes(family)){
  for(let i=0;i<3;i++){breath(950+i*190,.14,.16,'bandpass',i*.08);tone(640-i*75,310-i*40,.11,.045,'sawtooth',i*.065);}tone(95,42,.35,.13);
 }else if(['passage','feather','waltz','grasp','wind'].includes(family)){
  breath(family==='grasp'?800:1800,.33,.32);tone(family==='grasp'?95:260,family==='grasp'?440:70,.3,.11,'triangle');if(family==='waltz')tone(95,32,.22,.23,'sine',.1);
 }else{breath(1200,.25,.14);tone(190,290,.32,.08,'triangle');tone(570,430,.27,.055);}
 return nodes;
}

export function createCombatAudio({Context=globalThis.AudioContext||globalThis.webkitAudioContext}={}){
 let ctx,master,fxBus,uiBus,ambientBus,ambient=[],settings={...DEFAULT_JUICE},active=new Set(),recent=new Map(),sequence=0,unlocked=false;
 const cleanup=()=>{for(const n of active){try{n.stop();}catch{}}active.clear();for(const n of ambient){try{n.stop();}catch{}}ambient=[];recent.clear();};
 const sync=()=>{if(!ctx)return;const t=ctx.currentTime,mute=settings.mute||settings.profile==='off';master.gain.setTargetAtTime(mute?0:settings.master,t,.025);fxBus.gain.setTargetAtTime(settings.effects,t,.025);uiBus.gain.setTargetAtTime(settings.ui,t,.025);ambientBus.gain.setTargetAtTime(settings.ambience*.14,t,.1);};
 const ambience=()=>{if(!ctx||ambient.length||!unlocked||settings.mute||settings.profile==='off'||settings.ambience===0)return;
  const o=ctx.createBufferSource(),f=ctx.createBiquadFilter();o.buffer=noise(ctx,5,37291);o.loop=true;f.type='lowpass';f.frequency.value=440;o.connect(f).connect(ambientBus);o.onended=()=>{o.disconnect();f.disconnect();};o.start();ambient=[o];};
 return {
  async unlock(){if(!Context)return false;try{if(!ctx){ctx=new Context();master=ctx.createGain();fxBus=ctx.createGain();uiBus=ctx.createGain();ambientBus=ctx.createGain();const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-12;limiter.knee.value=12;limiter.ratio.value=8;master.connect(limiter).connect(ctx.destination);for(const b of [fxBus,uiBus,ambientBus])b.connect(master);sync();}await ctx.resume();unlocked=ctx.state==='running';ambience();return unlocked;}catch{return false;}},
  configure(value){settings=normalizeJuice(value);sync();if(settings.mute||settings.profile==='off'||settings.ambience===0){for(const n of ambient){try{n.stop();}catch{}}ambient=[];}else ambience();},
  play(cue){if(!ctx||!unlocked||ctx.state!=='running'||settings.mute||settings.profile==='off')return;
   let family=typeof cue==='string'?cue:cue.family||'magic';const kind=typeof cue==='string'?cue:cue.kind;
   if(['condition','expire','save'].includes(kind))family=kind==='expire'?'item':'magic';
   if(['payment','draw','item'].includes(kind))family='item';
   if(kind==='announce')family='select';if(kind==='miss'||kind==='empty'||kind==='evade')family='wind';
   if(kind==='cast'&&['slash','heavy','projectile','waltz','passage'].includes(family))family='wind';
   if(kind==='reaction'&&family==='slash')family='wind';
   const ui=['hover','select','reject','item','payment','draw','token'].includes(kind),time=ctx.currentTime,key=`${kind}:${family}`;
   if(time-(recent.get(key)??-Infinity)<(ui?.07:.09)||active.size>28)return;recent.set(key,time);
   const amount=(cue.heavy?1:.7)*(settings.profile==='subtle'?.6:settings.profile==='intense'?1.1:1);
   const nodes=synthesize(ctx,ui?uiBus:fxBus,family,time,++sequence,amount);
   for(const node of nodes){active.add(node);const ended=node.onended;node.onended=()=>{active.delete(node);try{ended?.();node.disconnect();}catch{}};}
  },
  stop(){cleanup();},
  suspend(){cleanup();unlocked=false;ctx?.suspend().catch(()=>{});},
  destroy(){cleanup();unlocked=false;ctx?.close().catch(()=>{});ctx=null;},
  get diagnostics(){return {state:ctx?.state||'locked',active:active.size,ambient:ambient.length,muted:settings.mute||settings.profile==='off'};}
 };
}

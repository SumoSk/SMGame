import {presets,pitchRatio} from './citylab-fx.js?v=r44.19';

// CityLab 8553fd6d: meadow, wind, road-far and road-near, in that order.
// Seam lengths and gain calibration use the source recordings' loudness.
const beds=[['meadow',1.5,-13,.11],['wind',0,-39.5,.07],
 ['road-far',1.5,-40.1,.18],['road-near',1.5,-42.2,.32]];
const key='smcity.sound.v1',last=new Map(),recent=[],layers=new Map();
let enabled=true,ctx,master,wet,loading=false,decoder,playing=false,nextMix=0;
let targets=[0,0,0,0],detail=0;
try{enabled=localStorage.getItem(key)!=='off'}catch{}
export const audioEnabled=()=>enabled;
const clamp=x=>Math.max(0,Math.min(1,x));

const mixKey='smcity.volume.v1';
const volume={master:90,music:40,effects:85,ambience:80};
try{
 const saved=JSON.parse(localStorage.getItem(mixKey));
 for(const k of Object.keys(volume))if(Number.isFinite(saved?.[k]))volume[k]=Math.round(100*clamp(saved[k]/100));
}catch{}
export const getVolume=k=>volume[k];
let musicBus,effectsBus,ambientBus,theme=null,loadingTheme=false,retryAt=0;
function bus(value){
 const gain=ctx.createGain();
 gain.gain.value=value;gain.connect(master);
 return gain;
}
function applyVolume(){
 if(!ctx)return;
 const now=ctx.currentTime;
 master.gain.setTargetAtTime(enabled&&!document.hidden?volume.master/100:0,now,.015);
 effectsBus.gain.setTargetAtTime(volume.effects*.0155,now,.02);
 ambientBus.gain.setTargetAtTime(volume.ambience*.02,now,.03);
 musicBus.gain.setTargetAtTime(volume.music*.0025,now,.04);
}
export function setVolume(channel,value){
 if(!Object.hasOwn(volume,channel)||!Number.isFinite(value))return;
 volume[channel]=Math.round(100*clamp(value/100));
 try{localStorage.setItem(mixKey,JSON.stringify(volume))}catch{}
 applyVolume();
 startTheme();
}

// Main theme first, then shuffle the remaining tracks without repeats within a round.
const mainTrack='smcity main Capital Sunrise.mp3';
const otherTracks=['smcity Metropolis 2050.mp3','smcity thesim build Cozy Metropolis.mp3','smcity edm Neon Skylines.mp3'];
let queue=[mainTrack],lastTrack=null;
function refillTracks(){
 queue=otherTracks.slice();
 for(let i=queue.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[queue[i],queue[j]]=[queue[j],queue[i]]}
 if(queue[0]===lastTrack&&queue.length>1)[queue[0],queue[1]]=[queue[1],queue[0]];
}
async function startTheme(){
 if(theme||loadingTheme||!ctx||!playing||!enabled||document.hidden||
    !volume.master||!volume.music||performance.now()<retryAt)return;
 loadingTheme=true;
 if(!queue.length)refillTracks();
 const track=queue[0];
 try{
  const response=await fetch(new URL('../'+encodeURIComponent(track),import.meta.url));
  if(!response.ok)throw Error('HTTP '+response.status);
  let reader=ctx;
  try{reader=new OfflineAudioContext(2,1,32000)}catch{}
  const buffer=await reader.decodeAudioData(await response.arrayBuffer());
  if(!enabled||document.hidden||!volume.master||!volume.music)return;
  const src=ctx.createBufferSource(),fade=ctx.createGain();
  src.buffer=buffer;src.loop=false;
  src.connect(fade);fade.connect(musicBus);
  const now=ctx.currentTime,d=buffer.duration,f=Math.min(2,d/2);
  fade.gain.setValueAtTime(0,now);
  fade.gain.linearRampToValueAtTime(1,now+f);
  fade.gain.setValueAtTime(1,now+d-f);
  fade.gain.linearRampToValueAtTime(0,now+d);
  src.onended=()=>{src.disconnect();fade.disconnect();src.buffer=null;if(theme===src){theme=null;void startTheme()}};
  src.start();theme=src;lastTrack=queue.shift();
 }catch(error){
  retryAt=performance.now()+60000;
  console.warn('City theme unavailable',track,error);
 }finally{loadingTheme=false}
}

function init(){
 const Context=window.AudioContext||window.webkitAudioContext;
 if(!Context)return;
 const c=new Context(),compressor=c.createDynamicsCompressor();
 compressor.threshold.value=-8;compressor.knee.value=6;compressor.ratio.value=12;
 compressor.attack.value=.003;compressor.release.value=.18;
 compressor.connect(c.destination);
 master=c.createGain();master.gain.value=volume.master/100;master.connect(compressor);
 ctx=c;
 effectsBus=bus(volume.effects*.0155);
 ambientBus=bus(volume.ambience*.02);
 musicBus=bus(volume.music*.0025);
 if(c.createConvolver){
  const impulse=c.createBuffer(2,Math.floor(c.sampleRate*.24),c.sampleRate);
  for(let j=0;j<2;j++){
   const samples=impulse.getChannelData(j);
   for(let i=0;i<samples.length;i++){
    const t=i/samples.length;
    samples[i]=(Math.random()*2-1)*Math.pow(1-t,2.6)*Math.min(1,t*40);
   }
  }
  const convolver=c.createConvolver();convolver.buffer=impulse;
  wet=c.createGain();wet.gain.value=.5;wet.connect(convolver);convolver.connect(effectsBus);
 }
}

async function loadBeds(){
 if(loading||!playing||!enabled||!ctx||document.hidden)return;
 loading=true;
 try{
  // Decode one layer at a time, at a lower sample rate on supported devices.
  if(!decoder)try{decoder=new OfflineAudioContext(2,1,24000)}catch{decoder=ctx}
  for(const [i,[name,seam,lufs,level]] of beds.entries()){
   if(!enabled||document.hidden)break;
   if(layers.has(i))continue;
   try{
    const response=await fetch(new URL('./audio/'+name+'.ogg',import.meta.url));
    if(!response.ok)throw Error('HTTP '+response.status);
    const buffer=await decoder.decodeAudioData(await response.arrayBuffer());
    const n=Math.min(Math.floor(seam*buffer.sampleRate),Math.floor(buffer.length/3));
    for(let ch=0;ch<buffer.numberOfChannels;ch++){
     const a=buffer.getChannelData(ch);
     for(let k=0;k<n;k++){
      const t=k/n*Math.PI/2;
      a[a.length-n+k]=a[a.length-n+k]*Math.cos(t)+a[k]*Math.sin(t);
     }
    }
    const src=ctx.createBufferSource(),gain=ctx.createGain();
    src.buffer=buffer;src.loop=true;src.loopStart=n/buffer.sampleRate;src.loopEnd=buffer.duration;
    gain.gain.value=0;gain.connect(ambientBus);
    let filter;
    if(i===3){
     filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.5;
     src.connect(filter);filter.connect(gain);
    }else src.connect(gain);
    src.start(0,src.loopStart+Math.random()*(src.loopEnd-src.loopStart));
    layers.set(i,{gain,filter,src,base:level*10**(Math.min(12,-32-lufs)/20)});
    mix();
   }catch(error){layers.set(i,null);console.warn('City ambience unavailable',name,error)}
  }
 }finally{loading=false}
}
function mix(){
 for(const [i,layer] of layers){
  if(!layer)continue;
  const {gain,filter,base}=layer;
  gain.gain.setTargetAtTime(targets[i]*base,ctx.currentTime,.35);
  if(filter)filter.frequency.setTargetAtTime(900*10**detail,ctx.currentTime,.3);
 }
}
export function soundscape(now,cars,zoom,paused){
 if(now<nextMix)return;
 nextMix=now+300;playing=true;
 const traffic=paused?0:clamp(Math.sqrt(cars/65));
 detail=clamp((zoom-8)/68);
 targets=[.35*(1-.65*traffic),.35*(1-.6*detail),traffic*(1-.7*detail),traffic*detail];
 if(enabled&&ctx&&!document.hidden){startTheme();mix();if(layers.size<beds.length)void loadBeds()}
}
function unlock(){
 if(!enabled||document.hidden)return;
 try{
  if(!ctx)init();
  if(!ctx)return;
  if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});
  startTheme();
  if(playing&&layers.size<beds.length)void loadBeds();
 }catch{}
}
function sync(){
 if(!ctx)return;
 const active=enabled&&!document.hidden;
 applyVolume();
 if(active)unlock();else ctx.suspend().catch(()=>{});
}
export function toggleAudio(){
 enabled=!enabled;
 try{localStorage.setItem(key,enabled?'on':'off')}catch{}
 if(enabled&&!ctx)unlock();
 sync();
 if(enabled)sound('toggleOn');
}
export function sound(name,weight=.5){
 if(!ctx||!enabled||!volume.effects||!volume.master||document.hidden)return;
 const fx=presets[name],now=performance.now();
 if(!fx||now-(last.get(name)??-Infinity)<(fx.minGap??50))return;
 while(recent.length&&recent[0]<now-220)recent.shift();
 if(recent.length>=14)return;
 last.set(name,now);recent.push(now);
 try{
  const gain=ctx.createGain();
  gain.gain.value=fx.gain*(fx.bus==='ui' ? .85 : 1);
  gain.connect(effectsBus);
  if(fx.send&&wet){
   const send=ctx.createGain();send.gain.value=fx.send;
   gain.connect(send);send.connect(wet);
  }
  fx.render(ctx,gain,ctx.currentTime,{pitch:pitchRatio(fx.jitter||0),weight:clamp(weight),seed:Math.random()});
 }catch(error){console.warn('City effect unavailable',name,error)}
}
globalThis.document?.addEventListener('visibilitychange',sync);
globalThis.window?.addEventListener('pageshow',sync);
for(const event of ['pointerdown','keydown','touchend'])globalThis.document?.addEventListener(event,unlock,{capture:true,passive:true});
// One sound per physical press, even when a HUD button forwards a .click().
const pressed=new WeakMap();
function press(event){
 if(!event.isTrusted||event.button>0)return;
 const b=event.target.closest?.('button,[role="button"],input[type="checkbox"],input[type="radio"],select,summary');
 if(!b||b.disabled||b.dataset.hud==='mute'||b.getAttribute('aria-disabled')==='true')return;
 const now=performance.now();
 if(event.type==='pointerdown')pressed.set(b,now);
 else if(event.detail>0&&now-(pressed.get(b)??-Infinity)<1500)return;
 unlock();
 if(b.matches('#hudMenu,#hudTime,#hudTraffic,[aria-haspopup],[data-hud="mayor"],[data-hud="needs"]'))sound('panel');
 else if(b.matches('#hudClose,#hudExit,.close,#handTool,[data-dismiss]'))sound('back');
 else if(b.matches('#hudBuild,#hudErase,#buildingQuickMove,[data-tool],[data-capacity],[data-build-kind],[data-category],[data-landscape-group]'))sound('equip');
 else if(b.matches('[data-light],[data-node]'))sound('signalChange');
 else if(b.hasAttribute('aria-pressed')||b.type==='checkbox')sound(b.getAttribute('aria-pressed')==='true'||b.checked?'toggleOff':'toggleOn');
 else sound('tap');
}
globalThis.document?.addEventListener('pointerdown',press,{capture:true,passive:true});
globalThis.document?.addEventListener('click',press,true);

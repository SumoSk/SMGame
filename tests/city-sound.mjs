import assert from 'node:assert/strict';
import {presets} from '../sm1/citylab-fx.js?v=r42.3';
const gains=[];
const events={},requests=[],storage={},warnings=[];
let ctx,starts=0,loops=0,now=0;
globalThis.performance={now:()=>now};
globalThis.window=globalThis.document={hidden:false,addEventListener:(name,fn)=>(events[name]??=[]).push(fn)};
globalThis.localStorage={getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v};
globalThis.fetch=async url=>{requests.push(url.pathname);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)}};
const param=()=>({value:1,setTargetAtTime(v,t,d){check(v,t,d);this.value=v},setValueAtTime:check,exponentialRampToValueAtTime:check});
function check(...args){assert(args.every(Number.isFinite))}
const node=()=>({gain:param(),frequency:param(),Q:param(),playbackRate:param(),detune:param(),connect(t){assert(t);return t},start(...a){check(...a);starts++;if(this.loopEnd)loops++},stop:check});
window.AudioContext=class{
 constructor(){ctx=this;this.sampleRate=24000;this.destination={};this.currentTime=1;this.state='running'}
 createDynamicsCompressor(){return {...node(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()}}
 createBuffer(ch,n,rate){const data=Array.from({length:ch},()=>new Float32Array(n));return {length:n,duration:n/rate,numberOfChannels:ch,sampleRate:rate,getChannelData:i=>data[i]}}
 createOscillator=node;createConvolver=node;createGain(){const g=node();gains.push(g.gain);return g}createBiquadFilter=node;createBufferSource=node;
 async decodeAudioData(){return this.createBuffer(2,240000,24000)}
 async suspend(){this.state='suspended'}async resume(){this.state='running'}
};
console.warn=(...a)=>warnings.push(a);
const {soundscape,sound,toggleAudio,audioEnabled,getVolume,setVolume}=await import('../sm1/city-sound.js');
const emit=(k,e)=>events[k].forEach(fn=>fn(e));
soundscape(0,0,12,false);assert(!ctx);
const b={dataset:{},getAttribute:()=>null,matches:()=>false,hasAttribute:()=>false};
const event={isTrusted:true,button:0,target:{closest:()=>b},detail:1};
emit('pointerdown',{...event,type:'pointerdown'});
assert(starts>0);
now+=90;let old=starts;emit('click',{...event,type:'click'});assert.equal(old,starts);
emit('click',{...event,type:'click',detail:0});assert(starts>old);
await new Promise(resolve=>setImmediate(resolve));assert.equal(loops,5);assert.equal(requests.length,5);
assert.equal(requests.filter(p=>p.endsWith('/smcity_build_mode_bgm.mp3')).length,1);
const [master,effects,ambient,music]=gains;
assert.equal(master.value,.9);
assert(master.value*effects.value>1&&master.value*ambient.value>1);
assert.equal(music.value,.1);
const prior=effects.value;
setVolume('music',0);assert.equal(music.value,0);assert.equal(effects.value,prior);
setVolume('effects',0);old=starts;sound('node');assert.equal(starts,old);
setVolume('effects',85);setVolume('music',33);setVolume('ambience',60);
assert.equal(JSON.parse(storage['smcity.volume.v1']).music,33);
assert.equal(getVolume('ambience'),60);
setVolume('master',120);assert.equal(getVolume('master'),100);
setVolume('master',75);
for(const name of Object.keys(presets)){now+=500;old=starts;sound(name);assert(starts>old,name)}
now+=500;old=starts;for(let i=0;i<100;i++)sound('tap');assert(starts-old===3);
toggleAudio();assert(!audioEnabled());assert.equal(storage['smcity.sound.v1'],'off');old=starts;now+=500;sound('node');assert.equal(starts,old);
toggleAudio();assert.equal(ctx.state,'running');assert.equal(master.value,.75);document.hidden=true;emit('visibilitychange');assert.equal(ctx.state,'suspended');
document.hidden=false;emit('visibilitychange');assert.equal(ctx.state,'running');
for(let i=0;i<2000;i++)soundscape(i*16,i%80,25,i%20===0);
assert.equal(loops,5);assert.equal(requests.length,5);assert.deepEqual(warnings,[]);
const restored=await import('../sm1/city-sound.js?reload');
assert.deepEqual(['master','effects','music','ambience'].map(restored.getVolume),[75,85,33,60]);
console.log('PASS',Object.keys(presets).length,'effects, pointer/keyboard, rate limit, mute, background, 4 ambient loops and one theme');

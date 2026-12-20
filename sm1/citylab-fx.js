// Procedural effects adapted from SumoSk/Citylab 8553fd6d, run-ZMzjl2hB.js.
// Envelopes and noise buffers are shared by the UI and world presets.
const floorGain=1e-4,buffers=new WeakMap;
function noiseBuffer(n,t){let e=buffers.get(n);e||buffers.set(n,e=new Map);const s=e.get(t);if(s)return s;const o=Math.floor(n.sampleRate*2),i=n.createBuffer(1,o,n.sampleRate),r=i.getChannelData(0);if(t==="white")for(let a=0;a<o;a++)r[a]=Math.random()*2-1;else if(t==="pink"){let a=0,c=0,l=0,h=0,d=0,u=0,f=0;for(let p=0;p<o;p++){const m=Math.random()*2-1;a=.99886*a+m*.0555179,c=.99332*c+m*.0750759,l=.969*l+m*.153852,h=.8665*h+m*.3104856,d=.55*d+m*.5329522,u=-.7616*u-m*.016898,r[p]=(a+c+l+h+d+u+f+m*.5362)*.11,f=m*.115926}}else{let a=0;for(let c=0;c<o;c++)a=(a+.02*(Math.random()*2-1))/1.02,r[c]=a*3.5}return e.set(t,i),i}
function envelope(n,t,e){const s=Math.max(.001,e.attack??.004),o=Math.max(floorGain*2,e.peak??.3),i=e.hold??0;return n.setValueAtTime(floorGain,t),n.exponentialRampToValueAtTime(o,t+s),i>0&&n.setValueAtTime(o,t+s+i),n.exponentialRampToValueAtTime(floorGain,t+s+i+e.decay),t+s+i+e.decay}
function sweep(n,t,e,s,o){n.setValueAtTime(Math.max(1,s),t),o!==void 0&&o!==s&&n.exponentialRampToValueAtTime(Math.max(1,o),e)}
function tone(n,t,e,s){const o=n.createOscillator(),i=n.createGain();o.type=s.type??"sine",s.detune&&(o.detune.value=s.detune);const r=envelope(i.gain,e,s);if(sweep(o.frequency,e,r,s.from,s.to),s.lp){const a=n.createBiquadFilter();a.type="lowpass",a.Q.value=.7,sweep(a.frequency,e,r,s.lp,s.lpTo),o.connect(a),a.connect(i)}else o.connect(i);i.connect(t),o.start(e),o.stop(r+.02)}
function noise(n,t,e,s){const o=n.createBufferSource();o.buffer=noiseBuffer(n,s.kind??"white"),o.loop=!0,s.rate&&(o.playbackRate.value=s.rate);const i=Math.random()*1.8,r=n.createBiquadFilter();r.type=s.filter??"bandpass",r.Q.value=s.q??1;const a=n.createGain(),c=envelope(a.gain,e,s);sweep(r.frequency,e,c,s.from,s.to),o.connect(r),r.connect(a),a.connect(t),o.start(e,i),o.stop(c+.02)}
function thump(n,t,e,s){const o=n.createOscillator(),i=n.createGain();o.type=s.type??"sine",o.frequency.setValueAtTime(s.from,e),o.frequency.exponentialRampToValueAtTime(Math.max(20,s.to),e+(s.drop??s.decay*.35));const r=envelope(i.gain,e,{attack:.002,decay:s.decay,peak:s.peak??.5});o.connect(i),i.connect(t),o.start(e),o.stop(r+.02)}
function click(n,t,e,s={}){noise(n,t,e,{kind:"white",filter:"highpass",from:s.freq??2600,q:s.q??.7,attack:8e-4,decay:s.decay??.012,peak:s.peak??.22})}
function chime(n,t,e,s){const o=s.partials??[1,2.76,5.4],i=s.peak??.3,r=s.beat??0;o.forEach((a,c)=>{const l=s.decay/(1+c*.9),h=i/(1+c*1.6),d=s.attack??.003;if(r<=0){tone(n,t,e,{type:"sine",from:s.freq*a,attack:d,decay:l,peak:h});return}for(const u of[-1,1])tone(n,t,e,{type:"sine",from:s.freq*a,detune:u*r*(1+c*.6),attack:d,decay:l,peak:h/2})})}
export function pitchRatio(n){return Math.pow(2,(Math.random()*2-1)*n/1200)}
function vary(n){return 1+(Math.random()*2-1)*n}
export const presets={
tap:{bus:"ui",gain:.5,jitter:45,minGap:24,priority:6,render(n,t,e,s){
  click(n,t,e,{freq:3400,decay:.008,peak:.2}),tone(n,t,e,{type:"triangle",from:1160*s.pitch,to:900*s.pitch,attack:.002,decay:.03,peak:.14}),noise(n,t,e,{kind:"white",from:2300,q:2.2,decay:.022,peak:.09})}},
equip:{bus:"ui",gain:.5,jitter:35,render(n,t,e,s){
  thump(n,t,e,{from:330*s.pitch,to:155,decay:.075,peak:.24,drop:.03}),click(n,t,e,{freq:3e3,decay:.009,peak:.16}),tone(n,t,e,{type:"triangle",from:880*s.pitch,to:1310*s.pitch,attack:.003,decay:.05,peak:.1})}},
back:{bus:"ui",gain:.44,jitter:35,render(n,t,e,s){
  click(n,t,e,{freq:2400,decay:.008,peak:.12}),tone(n,t,e,{type:"triangle",from:940*s.pitch,to:610*s.pitch,attack:.002,decay:.062,peak:.15})}},
toggleOn:{bus:"ui",gain:.46,jitter:30,render(n,t,e,s){
  click(n,t,e,{freq:3100,decay:.007,peak:.17}),tone(n,t,e,{type:"square",from:620*s.pitch,to:930*s.pitch,attack:.002,decay:.045,peak:.07,lp:2200}),thump(n,t,e,{from:260,to:170,decay:.05,peak:.16})}},
toggleOff:{bus:"ui",gain:.46,jitter:30,render(n,t,e,s){
  click(n,t,e,{freq:2600,decay:.007,peak:.15}),tone(n,t,e,{type:"square",from:930*s.pitch,to:620*s.pitch,attack:.002,decay:.045,peak:.06,lp:1800}),thump(n,t,e,{from:240,to:150,decay:.05,peak:.16})}},
panel:{bus:"ui",gain:.38,jitter:60,minGap:60,render(n,t,e,s){
  noise(n,t,e,{kind:"white",filter:"bandpass",from:1500*s.pitch,to:2900*s.pitch,q:.8,attack:.008,decay:.1,peak:.13}),thump(n,t,e,{from:300,to:175,decay:.06,peak:.12})}},
deny:{bus:"ui",gain:.5,jitter:25,priority:7,minGap:90,render(n,t,e,s){
  thump(n,t,e,{from:215*s.pitch,to:108,decay:.12,peak:.24,drop:.06}),tone(n,t,e,{type:"square",from:268*s.pitch,to:152*s.pitch,attack:.004,decay:.15,peak:.055,lp:1100}),noise(n,t,e,{kind:"brown",filter:"lowpass",from:900,to:300,decay:.1,peak:.09})}},
snap:{bus:"world",gain:.13,minGap:160,priority:2,jitter:20,render(n,t,e,s){
  click(n,t,e,{freq:2100*s.pitch,decay:.012,peak:.12}),thump(n,t,e,{from:340,to:230,decay:.025,peak:.045})}},
penDown:{bus:"world",gain:.42,jitter:90,render(n,t,e,s){
  noise(n,t,e,{kind:"white",filter:"bandpass",from:2900*s.pitch,to:1900*s.pitch,q:.7,attack:.002,decay:.055,peak:.13}),click(n,t,e,{freq:3800,decay:.006,peak:.09})}},
node:{bus:"world",gain:.45,jitter:40,render(n,t,e,s){
  click(n,t,e,{freq:2900,decay:.008,peak:.16}),thump(n,t,e,{from:270*s.pitch,to:180*s.pitch,decay:.045,peak:.14}),tone(n,t,e,{type:"triangle",from:1420*s.pitch,attack:.002,decay:.032,peak:.09})}},
commit:{bus:"world",gain:.62,send:.22,jitter:30,priority:8,render(n,t,e,s){
  const o=s.weight;thump(n,t,e,{from:(214-o*46)*s.pitch,to:(60-o*18)*s.pitch,drop:.05+o*.03,decay:(.16+o*.17)*vary(.08),peak:.42+o*.2}),noise(n,t,e,{kind:"brown",filter:"lowpass",from:(1150-o*320)*s.pitch,to:195,q:.6,attack:.004,decay:(.24+o*.3)*vary(.1),peak:.19+o*.1}),noise(n,t,e,{kind:"white",filter:"bandpass",from:3100,to:1800,q:1.2,decay:.035,peak:.1}),click(n,t,e,{freq:2700,decay:.011,peak:.2}),tone(n,t,e,{type:"triangle",from:640*s.pitch,to:470*s.pitch,attack:.003,decay:.055,peak:.075})}},
upgrade:{bus:"world",gain:.55,send:.16,jitter:30,priority:8,minGap:150,render(n,t,e,s){
  for(let o=0;o<3;o++)click(n,t,e+o*.042,{freq:2400+o*500,decay:.008,peak:.13});thump(n,t,e+.084,{from:190*s.pitch,to:96,decay:.16+s.weight*.1,peak:.34,drop:.05}),tone(n,t,e+.084,{type:"triangle",from:520*s.pitch,to:790*s.pitch,attack:.004,decay:.1,peak:.1}),noise(n,t,e+.084,{kind:"brown",filter:"lowpass",from:800,to:240,decay:.2,peak:.11})}},
doze:{bus:"world",gain:.62,send:.3,jitter:110,priority:8,minGap:150,render(n,t,e,s){
  const o=s.weight;thump(n,t,e,{from:130*s.pitch,to:40,drop:.07,decay:(.26+o*.2)*vary(.1),peak:.45+o*.18}),noise(n,t,e,{kind:"brown",filter:"lowpass",from:2200*s.pitch,to:260,q:.7,attack:.003,decay:(.32+o*.24)*vary(.12),peak:.22+o*.08}),noise(n,t,e,{kind:"white",filter:"bandpass",from:1500*s.pitch,to:800,q:1.4,decay:.08,peak:.15}),click(n,t,e,{freq:2200,decay:.014,peak:.19}),noise(n,t,e+.06,{kind:"brown",filter:"lowpass",from:950,to:200,attack:.02,decay:.24*vary(.15),peak:.13})}},
dozeSmall:{bus:"world",gain:.48,send:.22,jitter:110,render(n,t,e,s){
  thump(n,t,e,{from:205*s.pitch,to:92,decay:.13,peak:.28,drop:.05}),noise(n,t,e,{kind:"brown",filter:"lowpass",from:1500,to:300,decay:.16,peak:.14}),click(n,t,e,{freq:2400,decay:.01,peak:.13})}},
register:{bus:"world",gain:.34,send:.24,jitter:22,minGap:38,grid:.125,priority:4,distant:!0,render(n,t,e,s){
  click(n,t,e,{freq:5200,decay:.005,peak:.11}),chime(n,t,e,{freq:1560*s.pitch,attack:.001,decay:.075,peak:.17,partials:[1,2.4]})}},
signalChange:{bus:"world",gain:.22,jitter:40,minGap:200,priority:3,distant:!0,render(n,t,e,s){
  click(n,t,e,{freq:3100,decay:.006,peak:.12}),thump(n,t,e,{from:420*s.pitch,to:240,decay:.035,peak:.09,drop:.012})}},
park:{bus:"world",gain:.26,send:.2,jitter:90,minGap:70,grid:.2,priority:3,distant:!0,render(n,t,e,s){
  noise(n,t,e,{kind:"pink",filter:"bandpass",from:1300*s.pitch,to:500,q:1.6,attack:.012,decay:.11,peak:.1}),click(n,t,e+.1,{freq:2700,decay:.007,peak:.09})}},
unpark:{bus:"world",gain:.24,send:.2,jitter:90,minGap:70,grid:.2,priority:3,distant:!0,render(n,t,e,s){
  click(n,t,e,{freq:2500,decay:.006,peak:.08}),noise(n,t,e+.05,{kind:"pink",filter:"bandpass",from:520*s.pitch,to:1250,q:1.6,attack:.03,decay:.13,peak:.09})}}
};

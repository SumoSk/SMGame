import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity} from '../play/roads.js';
import {newLedger,quote,purchase} from '../play/city-rules.js';
import {LESSON_STEPS} from '../sm1/lesson.js';
import {R22_EN as EN} from '../sm1/locales/r22.js';

test('invalid road price inputs cannot generate cash or damage ledger',()=>{
 const d=newLedger(starterCity()),a={x:195,y:55},b={x:195,y:60};
 const road={a,b,type:'small',length:5};
 for(const invalid of [
  {...road,length:-5},{...road,length:NaN},{...road,length:Infinity},{...road,length:1.25},
  {...road,length:999},{...road,type:'unknown'},{...road,type:'__proto__'},
  {...road,a:null},{...road,b:{x:196,y:60}},
  {...road,extra:{a,b,type:'small',length:1}},
  {...road,extra:{a:null,b,type:'small',length:1}},
 ]){
  const money=d.money,spent=d.current.spent;
  assert.ok(quote({road:invalid},d).error);assert.ok(purchase(d,{road:invalid}).error);
  assert.equal(d.money,money);assert.equal(d.current.spent,spent);
 }
 assert.equal(quote({road},d).cost,250);
 purchase(d,{road});assert.equal(d.money,499750);assert.equal(d.current.spent,250);
});
test('Thai and English tutorial describe unrestricted resident arrival, not the obsolete 70% threshold',()=>{
 const step=LESSON_STEPS.find(s=>s.title==='กฎประชาชน');assert.ok(step);
 assert.match(step.message,/ขับรถจากนอกเมือง/);assert.match(step.message,/ไม่จำกัดคะแนนความพึงพอใจขั้นต่ำ/);assert.doesNotMatch(step.message,/70%/);
 assert.match(EN[step.message],/no minimum satisfaction score/i);assert.doesNotMatch(EN[step.message],/70%/);
});

test('original SM1 demand scrollbar reacts to content, scroll and pointer only; no continuous animation',async()=>{
 const listeners={pane:{},track:{},win:{}},queue=[];
 const pane={clientHeight:100,scrollHeight:400,scrollTop:0,addEventListener:(e,fn)=>listeners.pane[e]=fn};
 const thumb={style:{},get offsetHeight(){return parseFloat(this.style.height)||24;},getBoundingClientRect(){return {top:parseFloat(this.style.transform?.match(/-?[\d.]+/)?.[0])||0};}};
 const track={clientHeight:100,querySelector:()=>thumb,classList:{toggle(k,v){this[k]=v}},addEventListener:(e,fn)=>listeners.track[e]=fn,getBoundingClientRect:()=>({top:0,height:100}),setPointerCapture(){}};
 const prev={document:globalThis.document,window:globalThis.window,ResizeObserver:globalThis.ResizeObserver,MutationObserver:globalThis.MutationObserver};
 let observerCount=0;
 globalThis.document={querySelector:s=>s.endsWith('.panel-content')?pane:track,getElementById:()=>({})};
 globalThis.window={requestAnimationFrame:fn=>queue.push(fn),addEventListener:(e,fn)=>listeners.win[e]=fn};
 globalThis.ResizeObserver=globalThis.MutationObserver=class{constructor(){observerCount++;}observe(){}};
 try{
  await import('../sm1/demand-scroll.js');assert.equal(queue.length,1);queue.shift()();assert.equal(queue.length,0);assert.equal(thumb.style.height,'25px');assert.ok(track.classList['is-scrollable']);assert.equal(observerCount,2);
  pane.scrollTop=150;listeners.pane.scroll();listeners.pane.scroll();assert.equal(queue.length,1);queue.shift()();assert.equal(thumb.style.transform,'translateY(37.5px)');assert.equal(queue.length,0);
  listeners.track.pointerdown({button:0,pointerId:1,target:track,clientY:87.5,preventDefault(){}});assert.equal(pane.scrollTop,300);listeners.track.pointerup({pointerId:1});
  listeners.track.pointermove({pointerId:1,clientY:0});assert.equal(pane.scrollTop,300);
 }finally{for(const [k,v] of Object.entries(prev)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});

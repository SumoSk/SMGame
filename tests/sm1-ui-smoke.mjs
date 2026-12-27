import fs from 'node:fs';
import {cityPanel} from '../sm1/ui.js';
const ids=JSON.parse(fs.readFileSync(new URL('./sm1-ui-ids.json',import.meta.url)));
class E{
 constructor(i,d={}){this.id=i;this.hidden=d.hidden||false;this.dataset={};this.children=[];this.open=false;this.scrollLeft=this.scrollTop=0;this.attrs={};this.style={setProperty(){}};this.classList={s:new Set(d.class||[]),add(...v){v.forEach(x=>this.s.add(x))},remove(...v){v.forEach(x=>this.s.delete(x))},contains(x){return this.s.has(x)},toggle(x,v){if(v===undefined)v=!this.s.has(x);v?this.s.add(x):this.s.delete(x);return v}};}
 set innerHTML(h){this.html=h;this.children=[];for(const m of h.matchAll(/\bid="([^"]+)"/g))els[m[1]]=new E(m[1]);}
 get innerHTML(){return this.html||'';}setAttribute(k,v){this.attrs[k]=v;}querySelector(){return null;}querySelectorAll(){return [];}addEventListener(){}closest(){return null;}getBoundingClientRect(){return {top:700,left:100,width:80,height:40}}showModal(){this.open=true;}close(){this.open=false;} 
}
const els={};for(const [i,d] of Object.entries(ids))els[i]=new E(i,d);
Object.assign(globalThis,{document:{getElementById:i=>els[i]||null,querySelectorAll:()=>[],activeElement:null},window:{addEventListener(){}},innerWidth:1280,innerHeight:800});
const tracked=[];const msgs=[],p=cityPanel(x=>msgs.push(x),()=>{}), selected=[];let developer=false;
p.connect({followF1:id=>tracked.push(id),ready:true,map:{lots:[]},select:t=>{selected.push(t);return true},account(){},nudge(){},canUseLocalBackup:async()=>developer});
console.log('tools',els.tools.innerHTML.slice(0,250));
const click=(key,ds)=>els[key].onclick({target:{closest:()=>({dataset:ds})}});
p.update({money:500000,now:360,pop:0,visitors:0,level:1,peak:0,gifts:0,ai:0,unemployed:0,jobs:0,quota:{},freeTower:0,current:{day:0,ontime:0,total:0},todayRating:null,demand:{},performance:{}});
click('subcategories',{category:'home'});click('tools',{buildKind:'home'});console.log('home variants',els.buildVariantPopup.innerHTML.slice(0,300));
click('buildVariantPopup',{tool:'home_starter'});
click('cityQuickModes',{cityShortcut:'citizenDashboard'});
p.lifeUpdate({life:'people',records:{records:[{id:1,profile:{trait:0},style:0,steps:[{kind:'work',at:540}],location:'travel',mood:80,work:2,home:1,problem:null}],locations:{home:0,work:0,service:0,travel:1,other:0},traitCounts:[1,0,0,0],moods:[0,0,0,1],average:80,waiting:0,jobless:0}});console.log('citizen',els.citizensDashboardBody.innerHTML.length);
click('cityQuickModes',{cityShortcut:'touristDashboard'});p.lifeUpdate({life:'travel',records:{records:[],locations:{home:0,service:0,travel:0,other:0},kinds:{},waiting:0,problems:0}});console.log('tourist',els.touristsDashboardBody.innerHTML.length);
click('cityQuickModes',{cityShortcut:'vehicleUpgrade'});console.log('vehicle',els.dialogContent.innerHTML.length);
console.log('messages',msgs,'selected',selected);
import assert from 'node:assert/strict';
p.show('tasks');assert.match(els.dialogContent.innerHTML,/sm-daily-hero/);assert.match(els.dialogContent.innerHTML,/game-recap-wallet/);assert.doesNotMatch(els.dialogContent.innerHTML,/NaN/);
p.show('budget');assert.match(els.inspectContent.innerHTML,/sm-inspector-heading/);assert.match(els.inspectContent.innerHTML,/detail-row/);
p.show('level');assert.match(els.dialogContent.innerHTML,/sm-level-reward/);
p.show('signals');assert.match(els.inspectContent.innerHTML,/game-signal-network/);
p.inspect({id:42,key:'home_starter',occupants:4,workers:0,parked:2,reserved:0,approaching:1,departing:0,service:0,entryStatus:'เปิดรับประชากร',people:[{id:1,tourist:false}]});assert.match(els.inspectContent.innerHTML,/game-building-capacity/);assert.match(els.inspectContent.innerHTML,/data-action="move-building"/);assert.match(els.inspectContent.innerHTML,/data-action="demolish"/);
console.log('SM1 native inspector, report, reward, signal presentation assertions passed');
p.update({money:500000,now:360,pop:0,visitors:0,level:1,peak:0,gifts:0,ai:1,unemployed:0,jobs:0,quota:{},freeTower:0,current:{day:0,ontime:0,total:0},todayRating:null,demand:{},performance:{},signals:[{id:7,mode:'manual',smart:false,green:10,setting:{eastWest:10,northSouth:20},currentGroup:0,approaches:[{index:1,axis:'eastWest',light:'green',queue:2},{index:2,axis:'northSouth',light:'red',queue:4},{index:3,axis:'eastWest',light:'red',queue:0}]}]});
p.show('signals',7);assert.match(els.inspectContent.innerHTML,/data-action="signal-switch"/);assert.match(els.inspectContent.innerHTML,/id="signalEW"/);assert.match(els.inspectContent.innerHTML,/ควบคุมเอง/);
p.show('signals');assert.match(els.inspectContent.innerHTML,/data-action="signal-defaults-apply"/);els.menu.onclick();els.graphicsMenu.onclick();assert.match(els.dialogContent.innerHTML,/data-graphics-quality="veryHigh"/);assert.match(els.dialogContent.innerHTML,/data-graphics-quality="low"/);
console.log('R4 signal and graphics UI markup assertions passed');
p.deselect();assert.equal(selected.at(-1),'hand');assert.equal(els.inspector.classList.contains('hidden'),true);assert.equal(els.dialog.open,false);
click('subcategories',{category:'home'});assert.doesNotMatch(els.tools.innerHTML,/data-build-kind="hotel"/);
click('subcategories',{category:'work'});assert.doesNotMatch(els.tools.innerHTML,/data-build-kind="office"/);
click('subcategories',{category:'food'});assert.doesNotMatch(els.tools.innerHTML,/data-build-kind="shop"/);
click('subcategories',{category:'leisure'});assert.doesNotMatch(els.tools.innerHTML,/data-build-kind="casino"/);
console.log('R5 deselect and retired building catalog assertions passed');
// R8: original SM1 main menu and explicit AI checkout before any purchase.
els.menu.onclick();assert.match(els.dialogContent.innerHTML,/เปลี่ยนภาษาโดยไม่โหลดเซฟใหม่/);assert.doesNotMatch(els.dialogContent.innerHTML,/data-menu="mayor"/);
p.show('signals',7);const before=msgs.length;els.inspectContent.onclick({target:{closest:()=>({dataset:{action:'signal-cash',value:'7'}})}});assert.match(els.dialogContent.innerHTML,/ai-checkout-v2/);assert.match(els.dialogContent.innerHTML,/id="confirmAiCredit"/);assert.equal(msgs.length,before);els.confirmAiCredit.onclick();assert.deepEqual(msgs.at(-1),{type:'cityAction',op:'signal',id:7,payment:'credit'});assert.equal(els.dialog.classList.contains('ai-upgrade-center'),false);
console.log('R8 original main menu and AI checkout assertions passed');
// R9: the AI checkout is one-shot even if the previous click handler survives.
p.show('signals',7);els.inspectContent.onclick({target:{closest:()=>({dataset:{action:'signal-cash',value:'7'}})}});
const payOnce=els.confirmAiCredit.onclick,n=msgs.length;payOnce();payOnce();assert.equal(msgs.length,n+1);
els.menu.onclick();await els.saveMenu.onclick();assert.match(els.dialogContent.innerHTML,/id="cloudNative"/);assert.doesNotMatch(els.dialogContent.innerHTML,/id="backup(?:Export|Import|File)"/);
developer=true;els.menu.onclick();await els.saveMenu.onclick();assert.match(els.dialogContent.innerHTML,/id="backupExport"/);assert.match(els.dialogContent.innerHTML,/id="backupImport"/);
developer=false;els.menu.onclick();await els.saveMenu.onclick();assert.doesNotMatch(els.dialogContent.innerHTML,/id="backup(?:Export|Import|File)"/);
console.log('R9 AI double submit and backup menu assertions passed');
// R10 signal selection from the city list remains available with pins switched off.
p.show('signals');assert.match(els.inspectContent.innerHTML,/data-action="signal-open"/);els.inspectContent.onclick({target:{closest:()=>({dataset:{action:'signal-open',value:'7'}})}});assert.match(els.inspectContent.innerHTML,/data-node="7"/);assert.match(els.inspectContent.innerHTML,/data-action="signal-cash"/);assert.equal(els.cameraJoystick,undefined);
console.log('R10 signal list selection and removed camera joystick assertions passed');
// R14: a delayed person lookup must not reopen an inspector after menu navigation.
p.inspect({id:42,key:'home_starter',occupants:1,workers:0,parked:1,reserved:0,approaching:0,departing:0,service:0,people:[{id:99,tourist:false}]});
els.inspectContent.onclick({target:{closest:()=>({dataset:{action:'citizen',value:'99'}})}});
assert.equal(msgs.at(-1).life,'people');els.menu.onclick();
p.lifeUpdate({life:'people',records:{records:[{id:99,profile:{trait:1}}]}});
assert.equal(els.inspector.classList.contains('hidden'),true);assert.match(els.dialogContent.innerHTML,/เมนูหลัก/);
console.log('R14 delayed person lookup does not interrupt another menu');
els.menu.onclick();els.graphicsMenu.onclick();assert.doesNotMatch(els.dialogContent.innerHTML,/ซื้อที่ดิน|2D \/ 3D|ดูทั้งเกาะ|data-map-setting/);els.graphicsBack.onclick();assert.match(els.dialogContent.innerHTML,/id="mapToolsMenu"/);els.mapToolsMenu.onclick();assert.match(els.dialogContent.innerHTML,/200,000\/แผ่น/);assert.match(els.dialogContent.innerHTML,/id="mapGrid"/);assert.match(els.dialogContent.innerHTML,/id="mapFit"/);els.mapBack.onclick();assert.match(els.dialogContent.innerHTML,/เมนูหลัก/);console.log('R19 graphics-only menu and separate map tools verified');
// Preserve the player's intended fold state; eliminate an accidental hidden deck on checkout.
const deck=new E('control-deck',{class:['control-deck']});els.buildDock.closest=selector=>selector==='.control-deck'?deck:null;
p.show('signals',7);els.inspectContent.onclick({target:{closest:()=>({dataset:{action:'signal-cash',value:'7'}})}});deck.hidden=true;els.confirmAiCredit.onclick();assert.equal(deck.hidden,false);assert.equal(els.buildDock.classList.contains('is-collapsed'),false);els.toggleDock.onclick();assert.equal(deck.classList.contains('tools-collapsed'),true);els.toggleDock.onclick();assert.equal(deck.classList.contains('tools-collapsed'),false);console.log('R19 AI checkout restores deck visibility and dock toggle works');
p.update({money:0,now:360,pop:2,visitors:0,level:1,peak:0,gifts:0,ai:1,unemployed:0,jobs:0,quota:{},freeTower:0,current:{day:0,ontime:0,total:0},todayRating:null,demand:{},performance:{},garage:{population:[1,1,0,0],drivers:[{id:23,key:'fly',trait:0}]},vehicles:[{fly:1,warp:1},{},{},{}],assigned:[{fly:1},{},{},{}]});
click('cityQuickModes',{cityShortcut:'vehicleUpgrade'});assert.match(els.dialogContent.innerHTML,/data-f1-driver="23"/);assert.match(els.dialogContent.innerHTML,/รอคนขับ/);assert.doesNotMatch(els.dialogContent.innerHTML,/อัปเกรดฟรี 1 คัน/);assert.match(els.dialogContent.innerHTML,/data-tech-trait="0" data-tech-key="fly" disabled>ไม่มีคนขับว่าง/);assert.match(els.dialogContent.innerHTML,/data-tech-trait="1" data-tech-key="fly" disabled>ซื้อ 1 คัน/);
click('dialogContent',{f1Driver:'23'});assert.deepEqual(tracked,[23]);assert.equal(els.dialog.open,false);
els.handTool.onclick();assert.equal(selected.at(-1),'hand');assert.equal(els.handTool.attrs['aria-pressed'],'true');assert.equal(els.dialog.open,false);
console.log('R33.3 track assigned car and empty-hand action verified');

els.travelTax=new E('travelTax');
for(const width of [390,844,1366]){
 globalThis.innerWidth=width;
 const travel={average:180,count:2,completed:1,active:1,cancelled:0,minutes:360,byKind:{resident:{count:2,average:180}}};
 p.update({money:500000,now:900,pop:6,visitors:0,level:1,peak:6,gifts:0,ai:1,unemployed:0,jobs:4,quota:{},freeTower:0,current:{day:1,ontime:7,total:13},travel,taxMultiplier:1.5,history:[{day:0,ontime:8,total:15,travel,taxMultiplier:1.5}],demand:{},performance:{}});
 assert.equal(els.missionMoodValue.textContent,'180 นาที');assert.equal(els.travelTax.textContent,'ภาษี 150%');
 assert.equal(els.travelTotalCount.textContent,'2');assert.equal(els.travelActiveCount.textContent,'1');
 for(const btn of [els.missionMoodCollector,els.travelTotalDetails,els.travelActiveDetails]){
  btn.onclick();
  assert.match(els.dialogContent.innerHTML,/บันทึกเมือง วันที่ 2/);
  assert.match(els.dialogContent.innerHTML,/180.0 นาที/);
  assert.match(els.dialogContent.innerHTML,/360.0 นาที ÷ 2 เที่ยว/);
  assert.match(els.dialogContent.innerHTML,/ระหว่างทาง/);
  assert.doesNotMatch(els.dialogContent.innerHTML,/สำเร็จ|ผลภารกิจ|Performance/);
  click('dialogContent',{report:'previous'});
  assert.match(els.dialogContent.innerHTML,/บันทึกเมือง วันที่ 1/);
  assert.doesNotMatch(els.dialogContent.innerHTML,/สำเร็จ|ผลภารกิจ|Performance/);
 }
 click('dialogContent',{report:'history'});assert.match(els.dialogContent.innerHTML,/วันที่ 1 · 2 เที่ยว/);
 p.show('level');assert.doesNotMatch(els.dialogContent.innerHTML,/80%/);
}
console.log('R33 time, tax, history and level UI state passed at three simulated widths');

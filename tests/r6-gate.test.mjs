import {TOURIST_TAXI_COLOR} from '../core/vehicle-visuals.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {starterCity,planRoad} from '../play/roads.js';import {planBuilding,lotPortal} from '../play/buildings.js';import {mapOps} from '../render/scenarios.js';
import {createCoreRuntime} from '../core/worker-runtime.js';import {createLiveIntelligence} from '../core/live-intelligence.js';import {createLiveParking} from '../core/live-parking.js';import {createManagement} from '../play/management.js';import {ensureCityGates,GATE_IN,GATE_OUT} from '../play/city-gate.js';import {decodePlaySave} from '../play/local-save.js';
const xy=(x,y)=>({x,y});
function town(){let map=planRoad(starterCity(),xy(195,55),xy(224,55),'medium').map;for(const [key,x,y] of [['home',202,51],['factory',210,51],['mall',218,51],['park',205,59],['restaurant',215,59]]){const p=planBuilding(map,key+'_starter',xy(x,y));assert.ok(p.lot,p.error);map=p.map;}return {...map,lots:map.lots.map(l=>({...l,parked:0}))};}
function sim(map=town(),saved){let city;const intel=createLiveIntelligence(),p=createLiveParking(intel,(...args)=>city.finish(...args)),r=createCoreRuntime([intel,p.plugin]);if(saved){r.restoreTraffic(saved.traffic);intel.restore(saved.intelligence);p.restore(saved.parking);}else{r.handleMessage({type:'editBatch',ops:[...mapOps({...map,lots:[]}),...map.lots.map(lotPortal)]},()=>{});for(const l of map.lots)p.add(l);}p.setCommute(false,true);assert.ok(ensureCityGates(r,p));let tick=Math.round((saved?.seconds||0)*30);city=createManagement(p,map,tick/30,saved?.management);function advance(n){for(let i=0;i<n;i++){tick+=10;city.advance(tick/30);r.handleMessage({type:'step',simDt:1/30,steps:10},m=>{if(m.type==='frame')r.handleMessage({type:'returnBuffer',buffer:m.buffer},()=>{});});}}function capture(){const traffic=r.captureTraffic();return structuredClone({version:2,map,traffic,seconds:traffic.nowSeconds,speed:1,parking:p.capture(),intelligence:intel.capture(),management:city.data,camera:{center:xy(195,55),scale:16,yaw:0,tilt:.7}});}return {city,r,p,advance,capture};}
test('real Phuket gate arrival and departure, pending entry save round trip',()=>{
 const a=sim();assert.equal(a.city.snapshot().pop,0);a.advance(4);assert.ok(a.city.data.gatePending.size>0);assert.ok([...a.p.trips.values()].some(t=>t.from===GATE_IN));assert.equal(a.city.snapshot().pop,0);const saved=decodePlaySave(a.capture());const b=sim(saved.map,saved);b.advance(900);assert.ok(b.city.snapshot().pop>0);assert.ok(b.city.data.current.populationIn>0);assert.ok([...b.city.data.people.values()].some(c=>c.history.some(h=>h.includes('ประตูเมือง'))));assert.equal(b.p.snapshot({}).accounting.invalidLots,0);assert.equal(decodePlaySave(b.capture()).management.gateVersion,1);
 // Retire one actual resident at home; it must not disappear until gate parking completes.
 const c=[...b.city.data.people.values()].find(c=>!c.tourist&&!c.flight&&c.at===c.homeId);assert.ok(c);c.retiring=true;c.due=b.city.data.now;b.city.sync();b.advance(5);assert.ok([...b.p.trips.values()].some(t=>t.to===GATE_OUT&&t.resident.cityId===c.id));assert.ok(b.city.data.people.has(c.id));b.advance(900);assert.ok(!b.city.data.people.has(c.id));assert.ok(b.city.data.current.populationOut>=1);assert.equal(b.p.snapshot({}).accounting.invalidLots,0);
});
test('skip day releases boundary reservations without losing the map or gate facilities',()=>{const a=sim();a.advance(5);assert.ok(a.city.data.gatePending.size);a.city.skipDay();assert.equal(a.city.data.gatePending.size,0);assert.equal(a.p.trips.size,0);assert.ok(a.p.lots.has(GATE_IN)&&a.p.lots.has(GATE_OUT));assert.equal(a.p.snapshot({}).accounting.invalidLots,0);});
test('tourist enters through the actual bridge, pays once and leaves via gate',()=>{
 const a=sim();let visitor=null;
 for(let i=0;i<40&&!visitor;i++){a.advance(120);visitor=[...a.city.data.people.values()].find(c=>c.tourist);}
 assert.ok(visitor,'tourist arrives');const active=[...a.p.trips.values()].find(t=>t.resident?.cityId===visitor.id);assert.equal(active?active.colorRGBA:a.p.lots.get(visitor.at).bayColors[visitor.bay],TOURIST_TAXI_COLOR);assert.ok(visitor.history.some(h=>h.includes('ประตูเมือง')));assert.equal(visitor.feePeriods.length,1);assert.ok(a.city.data.current.visits>=1);const id=visitor.id;
 // Finish this visit and observe a genuine outgoing trip, not an immediate deletion.
 visitor.tourEnd=a.city.data.now;let sawExit=false;
 for(let i=0;i<120&&a.city.data.people.has(id);i++){a.advance(20);if([...a.p.trips.values()].some(t=>t.to===GATE_OUT&&t.resident.cityId===id))sawExit=true;}
 assert.ok(sawExit);assert.ok(!a.city.data.people.has(id));assert.equal(a.p.snapshot({}).accounting.invalidLots,0);
});

test('R10 residents enter through the external gate even when city satisfaction is zero',()=>{
 const a=sim();a.advance(4);assert.ok([...a.p.trips.values()].some(t=>t.from===GATE_IN));
 // Wait for the first resident (not the entire batch) to arrive.
 for(let i=0;i<180&&!a.city.snapshot().pop;i++)a.advance(5);
 assert.ok(a.city.snapshot().pop>0);
 a.city.data.current.total=10;a.city.data.current.ontime=0;
 assert.equal(a.city.snapshot().todayRating,0);
 assert.equal(a.city.snapshot().immigrationBlock,'');
 // A fresh city with low official performance must dispatch gate trips too.
 const b=sim();b.city.data.official=0;b.city.data.current.total=10;b.city.data.current.ontime=0;
 b.advance(4);assert.ok([...b.p.trips.values()].some(t=>t.from===GATE_IN));
 assert.equal(b.city.snapshot().pop,0);b.advance(900);assert.ok(b.city.snapshot().pop>0);
});

test('R11 low satisfaction admits residents but explicit mayor block still controls the real gate',()=>{
 const a=sim();a.city.data.official=0;a.city.data.current.total=10;a.city.data.current.ontime=0;
 a.city.data.mayor.effects.push({kind:'populationBlock',expires:a.city.data.now+60});
 a.advance(10);assert.equal(a.city.snapshot().immigrationBlock,'ผลจากการตัดสินใจของนายก');
 assert.equal(a.city.data.gatePending.size,0);assert.equal(a.city.snapshot().pop,0);
 a.city.data.mayor.effects=a.city.data.mayor.effects.filter(e=>e.kind!=='populationBlock');
 a.advance(10);assert.ok([...a.p.trips.values()].some(t=>t.from===GATE_IN));
 a.advance(900);assert.ok(a.city.snapshot().pop>0);assert.equal(a.p.snapshot({}).accounting.invalidLots,0);
});

test('R13 pending residents reserve house capacity and demolition cancels their admission',()=>{
 const a=sim();a.advance(5);const home=a.city.data.gatePending.values().next().value.home;
 const before=a.city.inspect(home);assert.ok(before.reserved>0);assert.equal(before.occupants,0);
 const pending=[...a.city.data.gatePending.values()].filter(e=>e.home===home).length;
 if(pending===a.city.snapshot().housing)assert.equal(before.entryStatus,'รอประชาชนเดินทางถึงบ้าน');
 a.p.removeMany([home]);a.city.sync();assert.ok(![...a.city.data.gatePending.values()].some(e=>e.home===home));
 assert.ok(![...a.p.trips.values()].some(t=>t.to===home));assert.equal(a.city.inspect(home),null);
 a.advance(900);assert.ok(![...a.city.data.people.values()].some(c=>c.homeId===home));assert.equal(a.p.snapshot({}).accounting.invalidLots,0);
});

test('R14 malformed managed snapshots cannot overwrite a local save: missing or duplicate gate records and corrupt citizen ledger',async()=>{
 const {writePlaySave}=await import('../play/local-save.js');
 const a=sim();a.advance(5);const valid=a.capture();assert.ok(valid.management.gatePending.size);
 assert.equal(decodePlaySave(valid).version,2);
 const previous=globalThis.indexedDB;let touches=0;
 globalThis.indexedDB={open(){touches++;throw Error('storage must not be opened for bad data');}};
 try{
  for(const corrupt of [
   v=>v.management.gatePending.delete(v.management.gatePending.keys().next().value),
   v=>{const x=v.management.gatePending.values().next().value;x.id=-1;},
   v=>{const x=v.management.gatePending.values().next().value;x.tourist='false';},
   v=>{const x=v.management.gatePending.values().next().value;v.management.people.set(x.id,{id:x.id});},
   v=>v.management.money=NaN,
   v=>v.management.mayor.effects=null,
   v=>v.management.nextId=0,
   v=>v.parking.mgr=null
  ]){
   const bad=structuredClone(valid);corrupt(bad);
   assert.throws(()=>decodePlaySave(bad),/ข้อมูล/);assert.throws(()=>writePlaySave(bad),/ข้อมูล/);
  }
  assert.equal(touches,0);
  a.advance(900);const withPeople=a.capture();assert.ok(withPeople.management.people.size);
  const person=withPeople.management.people.values().next().value;person.profile.trait=9;
  assert.throws(()=>writePlaySave(withPeople),/ข้อมูลการบริหารเมือง/);assert.equal(touches,0);
 }finally{if(previous===undefined)delete globalThis.indexedDB;else globalThis.indexedDB=previous;}
});

test('R14 multi-day gate city: save/reload twice, daily ledger, then remove every building without orphan residents or cars',()=>{
 let a=sim();
 for(let day=1;day<=3;day++){
  a.advance(4320);
  assert.equal(a.city.data.current.day,day);assert.equal(a.city.data.history.length,day);
  assert.equal(a.p.snapshot({}).accounting.invalidLots,0);
  assert.ok(Number.isFinite(a.city.data.money));
  const saved=decodePlaySave(a.capture());assert.equal(saved.version,2);
  a=sim(saved.map,saved);
 }
 const ids=a.capture().map.lots.map(l=>l.id);a.p.removeMany(ids);a.city.sync();
 assert.equal(a.city.data.people.size,0);assert.equal(a.city.data.gatePending.size,0);
 assert.equal(a.p.trips.size,0);assert.equal(a.p.rests.size,0);
 a.advance(60);assert.equal(a.city.data.people.size,0);assert.equal(a.p.snapshot({}).accounting.invalidLots,0);
});

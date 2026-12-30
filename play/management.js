import {residentFlow} from './resident-flow.js?v=r44.21';
import {civicSystem,rates} from './civic.js?v=r44.45-utilities';
import {TOURIST_TAXI_COLOR} from '../core/vehicle-visuals.js?v=r44.19';
import {recordMissionFailure,failureReason} from '../sm1/mission-failures.js?v=r44.19';
import {GATE_IN,GATE_OUT,GATES,isGate,requestGateEntry,clearGateBays} from './city-gate.js?v=r44.19';
// City decisions only. LAB owns movement, route selection, queues and parking.
import {CATALOG} from '../core/catalog.js?v=r44.45-utilities';
import {BAY_STATE,seedOccupiedBay} from '../core/parking-sim.js?v=r44.19';
import {createMayorCore,MAYOR_EVENTS,MAYOR_CATEGORIES} from './mayor-core.js?v=r44.19';
import {profile,planForDay,styles,departureHabit,PLAN_VERSION,SLOT_MINUTES,serviceWindow,SERVICE_STAY,habitRandom} from './lifestyle.js?v=r44.29';
import {retiredKind,score,dayAt,newDay,newLedger,newDiagnostics,performanceBreakdown,quota,landAvailable,landPrice,labels,clock,money} from './city-rules.js?v=r44.19';

const retiredText=/(hotel|office|shop_|casino|โรงแรม|สำนักงาน|ออฟฟิ|ร้านค้า|คาสิโน)/i;
const demandReplacements=new Map([['admin-shops','admin-mall-demand'],['people-shopping','people-mall-demand'],['admin-office-supply','admin-factory-demand'],['people-jobs','people-factory-demand']]);
function replaceDemand(e){
 const shopping=e.id==='admin-shops'||e.id==='people-shopping';
 // New IDs prevent an old accepted contract from being silently rewritten.
 const raw=JSON.stringify(e).replaceAll(shopping?'shop_starter':'office_starter',shopping?'mall_starter':'factory_starter')
  .replaceAll(shopping?'"shop"':'"office"',shopping?'"mall"':'"factory"')
  .replaceAll(shopping?'ร้านค้า':'สำนักงาน',shopping?'ห้าง':'โรงงาน');
 const next=JSON.parse(raw);next.id=demandReplacements.get(e.id);
 for(const o of next.choices)if(o.task?.kind==='build'){
  o.task.count=1;o.title='สร้าง'+(shopping?'ห้าง':'โรงงาน')+'เริ่มต้น 1 แห่ง';
 }
 return next;
}
const activeEvents=MAYOR_EVENTS.flatMap(e=>{
 if(demandReplacements.has(e.id))return [replaceDemand(e)];
 if(retiredText.test(JSON.stringify(e)))return [];
 const next={...e};
 // Keep the choice index, cost and reward for existing contracts. Only new offers change.
 if(!e.rollbackOnly&&e.choices.some(o=>o.task?.kind==='performance')){
  next.choices=e.choices.map(o=>o.task?.kind!=='performance'?o:{
   ...o,title:'ทำเวลาเดินทางเฉลี่ยของเมืองให้ไม่เกิน 180 นาที',task:{kind:'travel',target:180}
  });
  if(e.id==='admin-inspection')next.story='คณะประเมินอยากทราบว่าชาวเมืองใช้เวลาเดินทางเฉลี่ยเท่าไรในวันนี้';
 }
 for(const key of ['lifeKinds','target'])if(Array.isArray(next[key])){
  next[key]=next[key].filter(k=>!retiredKind(k));if(!next[key].length)return [];
 }
 return [next];
});
const events=new Map(activeEvents.map(e=>[e.id,e]));
import {traits,fleet} from './upgrades.js?v=r44.46-signals';
const distance=(p,q)=>Math.abs(p.x-q.x)+Math.abs(p.y-q.y);
const RESIDENT_TAX=4700;
// The score shown during the outgoing day sets its tax. civic.close
// computes the next day's score after the current bill is fixed.
function residentRate(score){
 const multiplier=score<20?.5:score<40?.7:score<60?.9:score<75?1:score<90?1.2:1.5;
 return {taxMultiplier:multiplier,perResident:Math.round(RESIDENT_TAX*multiplier)};
}
const empty=()=>({total:0,ontime:0,tax:RESIDENT_TAX});
const dayIndex=t=>Math.floor(t/1440);
const TOURISM={populationRatio:.65,maxDuration:600};

// One scheduled event per resident; replace an existing event instead of
// appending duplicate or obsolete work to the heap.
export class Agenda{
 items=[];
 positions=new Map();
 clear(){this.items.length=0;this.positions.clear();}
 swap(i,j){const a=this.items;[a[i],a[j]]=[a[j],a[i]];this.positions.set(a[i].id,i);this.positions.set(a[j].id,j);}
 up(i){while(i){const p=(i-1)>>1;if(this.items[p].due<=this.items[i].due)break;this.swap(p,i);i=p;}}
 down(i){const a=this.items;while(2*i+1<a.length){let j=2*i+1;if(j+1<a.length&&a[j+1].due<a[j].due)j++;if(a[j].due>=a[i].due)break;this.swap(i,j);i=j;}}
 push(e){
  const i=this.positions.get(e.id),a=this.items;
  if(i===undefined){this.positions.set(e.id,a.length);a.push(e);this.up(a.length-1);return;}
  const old=a[i].due;if(old===e.due)return;a[i]=e;
  if(e.due<old)this.up(i);else this.down(i);
 }
 delete(id){
  const i=this.positions.get(id),a=this.items;if(i===undefined)return;
  const last=a.pop();this.positions.delete(id);
  if(i<a.length){a[i]=last;this.positions.set(last.id,i);const p=(i-1)>>1;if(i&&a[p].due>a[i].due)this.up(i);else this.down(i);}
 }
 pop(){const top=this.items[0];if(top)this.delete(top.id);return top;}
}

export function createManagement(parking,map,seconds=0,saved=null,onPayout=null,onMood=null){
 const d=saved||newLedger(map,seconds?480:360);
 if(d.version!==1||!(d.people instanceof Map)||!(d.opened instanceof Set)||!Number.isFinite(d.money))throw Error('ข้อมูลเมืองรุ่นนี้ไม่สมบูรณ์');
 d.now=d.start+seconds;
  if(Math.abs(d.now-Math.round(d.now))<1e-7)d.now=Math.round(d.now);
 const flow=residentFlow(d);
 const meter=d.current.meter;
 if(meter){
  if(![meter.at,meter.next,meter.rate,meter.costMinutes,meter.taxUnits,d.current.net,d.current.business,d.current.tax,d.current.maintenance,d.now].every(Number.isFinite)
   ||meter.next%60!==0||meter.next<=meter.at||meter.next>d.now+60.0001||meter.next<d.now-1e-6)throw Error('ข้อมูลรอบบัญชีไม่สมบูรณ์');
 }else if(saved){
  for(const c of d.people.values())if(Number.isFinite(c.lastTax))c.lastTax/=24;
 }
 parking.setTravelOffset?.(d.start);
 d.current.diagnostics??=newDiagnostics();
 d.current.openingMoney??=d.current.total||d.current.spent||d.current.tourism?null:d.money;
 d.current.byKind??={};
 d.celebratedThrough??=Math.max(1,d.level-d.gifts.length);
 const mayor=createMayorCore(activeEvents);
 if(d.mayor?.issues){const known=new Set(activeEvents.map(e=>e.id));const retired=d.mayor.issues.filter(i=>!known.has(i.eventId));if(retired.length){d.legacyMayorIssues??=[];for(const i of retired)if(!d.legacyMayorIssues.some(x=>x.id===i.id))d.legacyMayorIssues.push(structuredClone(i));}}
 d.mayor=d.mayor?mayor.restore(d.mayor,d.now):mayor.fresh(d.now);
 const vehicles=fleet(d);
 const agenda=new Agenda(),lots=parking.lots,people=d.people;
 const gateMode=lots.has(GATE_IN)&&lots.has(GATE_OUT);
 if(gateMode){d.gateVersion=1;d.gatePending??=new Map();}else{delete d.gateVersion;delete d.gatePending;}
 const pendingGate=d.gatePending||new Map();
 const pendingAt=(id,tourist)=>[...pendingGate.values()].filter(x=>x.home===id&&x.tourist===tourist).length;
 function admitFromGate(b,tourist=false){
  if(pendingGate.size>=32)return false;
  const id=d.nextId;
  if(!requestGateEntry(parking,id,b.id,tourist))return false;
  d.nextId++;pendingGate.set(id,{id,home:b.id,tourist});return true;
 }
 d.lockedHomes??=new Map();d.lockedHomes.clear();
 if(!d.civic)for(const c of people.values())if(!c.tourist)c.retiring=false;
 const allowedTrip=k=>k==='home'||k==='work'||Object.hasOwn(SERVICE_STAY,k);
 // SM1 reserves actual service places and hotel beds in addition to the engine's parking bays.
 const serviceClaims=new Map(),hotelClaims=new Map();
 const release=(table,id,c)=>{const set=table.get(id);if(set){set.delete(c.id);if(!set.size)table.delete(id);}};
 const claim=(table,id,c)=>{let set=table.get(id);if(!set)table.set(id,set=new Set());set.add(c.id);};
 const releaseService=c=>{release(serviceClaims,c.serviceId,c);c.serviceId=null;};
 const releaseHotel=c=>{release(hotelClaims,c.hotelId,c);c.hotelId=null;};
 const serviceFree=b=>Math.max(0,CATALOG[b.key].service-(serviceClaims.get(b.id)?.size||0));
 const jobsAt=b=>retiredKind(CATALOG[b.key].kind)?0:CATALOG[b.key].jobs;
 const visitorSlots=t=>['park','mall'].includes(t.kind)?Math.max(1,Math.floor((t.parkingCapacity-t.jobs)/3)):0;
 const buildings=new Map(),byKind=new Map(),counts={},ids={};
 const civic=civicSystem(d,buildings,parking,!!saved);
 let pop=0,visitors=0,housing=0,jobs=0,employed=0,unemployed=0,utilityUpkeep=0,parkUpkeep=0,beds=0;
 let nextReview=d.now,nextTour=d.now+5,nextMayor=d.now,nextResidents=d.now;

 const isEffect=kind=>d.mayor.effects.some(e=>e.kind===kind&&e.expires>d.now);
 const log=message=>{d.news.unshift({time:d.now,message});if(d.news.length>30)d.news.pop()};
 function schedule(c,due){
  c.due=due;agenda.push({id:c.id,due});
 }
 function level(){
  d.peak=Math.max(d.peak,pop);
  while(d.level<=Math.floor(d.peak/20)){
   d.level++;d.gifts.push(['money','cars','ai'][Math.floor(Math.random()*3)]);
   log('เมืองถึงเลเวล '+d.level+' · เปิดกล่องรางวัลได้แล้ว');
  }
 }
 function assign(c){
  if(c.tourist||c.profile.trait===3||c.workId)return;
  if(employed>=jobs)return;
  const home=buildings.get(c.homeId);let best,value=Infinity;
  // Per-residence distances are valid only for this topology.
  if(!home.jobs)home.jobs=Array.from(buildings.values()).filter(b=>jobsAt(b))
   .map(b=>{
    const out=parking.roadPath?.(home.id,b.id),back=parking.roadPath?.(b.id,home.id);
    const dist=parking.roadPath?(out&&back?(out.length+back.length)/2:Infinity):distance(home,b);
    return {b,dist:dist-(CATALOG[b.key].utility?60:0)};
   }).filter(x=>Number.isFinite(x.dist)).sort((a,b)=>a.dist-b.dist);
  for(const {b,dist} of home.jobs){
   if(dist>=value)break;
   const slots=CATALOG[b.key].jobs;
   if(!slots||b.workers>=slots)continue;
   const cost=dist+12*b.workers/slots;
   if(cost<value){best=b;value=cost;}
  }
  if(!best)return;
  c.workId=best.id;c.job={key:best.key};c.slot=best.workers++;employed++;unemployed--;
 }
 function countDay(k,n=1){d.current[k]=(d.current[k]||0)+n;}
 function addCitizen(b,tourist=false,existingId=null){
  const id=existingId??d.nextId++,c={id,profile:profile(id),homeId:b.id,at:b.id,tourist,day:empty(),arrivedAt:d.now,ready:d.now};
  people.set(id,c);vehicles.offer(c);b.occupants++;c.history=[];
  if(tourist){visitors++;countDay("touristsIn");}
  else{flow.record('entered');countDay("populationIn");pop++;if(c.profile.trait!==3)unemployed++;assign(c);}
  schedule(c,d.now+(id%13)/10);
  return c;
 }
 // A cancelled trip may restore its car in a different static bay.
 function staticBay(f,i,claimed){
  return !!f&&Number.isInteger(i)&&i>=0&&f.bayState[i]===BAY_STATE.OCCUPIED&&
   f.bayOwnerSlot[i]<0&&!claimed.has(f.id+':'+i)&&!parking.rests.has(f.id+':'+i);
 }
 function findStaticBay(c,preferred){
  const f=lots.get(c.at);if(!f)return -1;
  const claimed=parking.capture().claimed,held=new Set();
  for(const other of people.values())if(other!==c&&other.tourist&&!other.flight&&other.at===c.at&&other.homeId===c.at&&!other.relocate)held.add(other.bay);
  const valid=i=>staticBay(f,i,claimed)&&!held.has(i);
  return valid(preferred)?preferred:f.bayState.findIndex((v,i)=>valid(i));
 }
 function recoverTouristBay(c,t){
  const f=lots.get(t.from),i=t.restoredBay;
  if(c.at!==t.from||!staticBay(f,i,parking.capture().claimed))return -1;
  if(c.at!==c.homeId)parking.rests.set(c.at+':'+i,{...t.resident,at:c.at,bay:i});
  return i;
 }
 function forgetLostVisitor(c){
  const b=buildings.get(c.homeId);if(b)b.occupants--;
  releaseService(c);releaseHotel(c);
  visitors--;vehicles.release(c);agenda.delete(c.id);people.delete(c.id);
 }
 function cleanRetiredParking(){
  const specs=[...lots.values()].filter(f=>f.plot&&retiredKind(CATALOG[f.plot.key].kind)).map(f=>f.plot);
  if(!specs.length)return;
  const gone=new Set(specs.map(s=>s.id)),affected=new Set();
  for(const t of parking.trips.values())if(gone.has(t.from)||gone.has(t.to)||gone.has(t.resident?.home)){
   if(t.resident?.cityId!=null)affected.add(t.resident.cityId);
  }
  for(const r of parking.rests.values())if(gone.has(r.home)||gone.has(r.at)){
   if(r.cityId!=null)affected.add(r.cityId);
  }
  const dirty=specs.some(s=>{const f=lots.get(s.id);return f.occupiedCount||f.reservedCount||f.movingSlots.length;});
  const legacyPeople=[...people.values()].some(c=>gone.has(c.homeId)||gone.has(c.at)||gone.has(c.flight?.to));
  if(!dirty&&!affected.size&&!legacyPeople)return;
  for(const c of people.values())if(gone.has(c.homeId)||gone.has(c.at)||gone.has(c.flight?.to))affected.add(c.id);
  parking.removeMany([...gone],false);
  for(const c of [...people.values()]){
   if(gone.has(c.homeId)){vehicles.release(c);people.delete(c.id);continue;}
   if(!affected.has(c.id))continue;
   c.at=c.homeId;c.flight=null;c.plan=null;c.serviceMission=null;c.serviceId=null;c.hotelId=null;c.index=0;c.bay=null;c.ready=d.now;c.due=d.now;
   if(c.tourist){c.relocate=true;c.retiring=true;}
  }
  for(const spec of specs)parking.add({...spec,parked:0,parkedColors:undefined});
  log('ปิดบริการอาคารประเภทเดิม · คืนรถที่เกี่ยวข้องและจัดตารางใหม่');
 }
 let demandCache=null,nextDemand=-Infinity;
 // A parked car keeps its driver's bay and livery across reloads and day skips.
 function paintFleet(){
  parking.syncFleet?.(people);
  const claimed=parking.capture().claimed,held=new Set(),missing=[];
  for(const c of people.values()){
   if(c.tourist||c.flight)continue;
   if(c.at!==c.homeId){
    if(parking.rests.get(c.at+':'+c.bay)?.cityId===c.id)parking.paintBay(c.at,c.bay,c.tech,c.id);
    continue;
   }
   const k=c.at+':'+c.bay;
   if(held.has(k)||!staticBay(lots.get(c.at),c.bay,claimed)){missing.push(c);continue;}
   held.add(k);parking.paintBay(c.at,c.bay,c.tech,c.id);
  }
  for(const c of missing){
   const f=lots.get(c.at);if(!f)continue;
   const i=f.bayState.findIndex((v,i)=>staticBay(f,i,claimed)&&!held.has(c.at+':'+i));
   c.bay=i<0?null:i;
   if(i>=0){held.add(c.at+':'+i);parking.paintBay(c.at,i,c.tech,c.id);}
  }
 }
 function sync(){
  demandCache=null;nextTourLimit=-Infinity;
  buildings.clear();byKind.clear();serviceClaims.clear();hotelClaims.clear();agenda.clear();
  for(const k in counts){delete counts[k];delete ids[k]}
  housing=jobs=utilityUpkeep=parkUpkeep=beds=pop=visitors=employed=unemployed=0;
  for(const f of lots.values()){
   const l=f.plot;if(!l)continue;
   const t=CATALOG[l.key],b={...l,workers:0,occupants:0};
   buildings.set(l.id,b);
   if(retiredKind(t.kind))continue;
   if(!byKind.has(t.kind))byKind.set(t.kind,[]);
   byKind.get(t.kind).push(b);
   housing+=t.residents;jobs+=t.jobs;if(t.utility)utilityUpkeep+=t.maint;else if(t.kind==='park')parkUpkeep+=t.maint;beds+=t.beds||0;
   counts[l.key]=(counts[l.key]||0)+1;(ids[l.key]??=[]).push(l.id);
  }
  for(const id of d.lockedHomes.keys())if(!buildings.has(id))d.lockedHomes.delete(id);
  for(const [key,issue] of d.issues)if(issue.home!=null&&!buildings.has(issue.home))d.issues.delete(key);
  for(const c of people.values()){
   const home=buildings.get(c.homeId);
   if(!home){if(!c.tourist)flow.record('left');vehicles.release(c);people.delete(c.id);continue;}
   if(c.serviceId&&buildings.has(c.serviceId)&&!retiredKind(CATALOG[buildings.get(c.serviceId).key].kind)&&(c.flight?.to===c.serviceId||!c.flight&&c.at===c.serviceId))claim(serviceClaims,c.serviceId,c);else c.serviceId=null;
   c.hotelId=null;c.sleepUntil=null;c.wantsHotel=false;c.maxNights=0;
   home.occupants++;
   if(c.tourist){visitors++;c.nights??=0;c.tourDuration??=Math.round(300+habitRandom(c.id,0,3)*300);c.tourEnd??=d.now+c.tourDuration;c.maxNights=0;c.wantsHotel=false;}else{pop++;}
   if(c.workId&&(!buildings.has(c.workId)||!jobsAt(buildings.get(c.workId)))){
    c.workId=null;c.job=null;
    if(!c.flight)c.plan=null;
    else if(c.plan)c.plan.steps.length=Math.min(c.plan.steps.length,c.index+1);
   }
   if(!c.tourist&&c.plan&&!c.flight&&!c.serviceMission&&c.plan.version!=null&&c.plan.version!==PLAN_VERSION){
    c.plan=null;c.index=0;c.due=Math.max(c.ready,d.now);
   }
   if(c.plan&&!c.flight&&(c.plan.steps||[]).some(step=>!allowedTrip(step.kind))){c.plan=null;c.index=0;}
   if(c.plan){
    const steps=c.plan.steps||[];
    // Preserve the index of any real in-progress trip. Replace legacy steps
    // in place, rather than splicing a schedule beneath an active trip.
    for(const step of steps){
     if(!allowedTrip(step.kind)){step.kind='home';delete step.buildingId;delete step.duration;delete step.until;}
    }
    if(c.flight&&!allowedTrip(c.flight.kind)&&!['legacy','gateOut'].includes(c.flight.kind))c.flight.kind='legacy';
    delete c.plan.sixKinds;
   }
   if(c.workId){buildings.get(c.workId).workers++;employed++;}
   else if(!c.tourist&&c.profile.trait!==3)unemployed++;
   if(c.serviceMission&&!buildings.has(c.serviceMission.to)){result(c,c.serviceMission.kind,'cancelled');c.serviceMission=null;}
   if(!buildings.has(c.at)){c.at=c.homeId;c.bay=null;c.flight=null;c.plan=null;}
   if(!c.flight)schedule(c,Math.max(c.due??d.now,d.now));
  }
  const visitorBays=new Set(),claimed=parking.capture().claimed;
  for(const c of people.values())if(c.tourist&&!c.flight&&c.at===c.homeId){
   const f=lots.get(c.homeId),key=c.homeId+':'+c.bay;
   if(c.relocate||!staticBay(f,c.bay,claimed)||visitorBays.has(key))c.relocate=true;
   else visitorBays.add(key);
  }
  for(const c of people.values())if(c.tourist&&!c.flight&&c.at===c.homeId&&c.relocate){
   const f=lots.get(c.homeId);
   c.bay=f.bayState.findIndex((v,i)=>staticBay(f,i,claimed)&&!visitorBays.has(f.id+':'+i));
   if(c.bay<0){forgetLostVisitor(c);continue;}
   visitorBays.add(f.id+':'+c.bay);c.relocate=false;
  }
  for(const c of people.values())if(!c.workId){
   assign(c);
   if(c.workId&&c.at===c.homeId&&!c.flight&&c.index===0){c.plan=null;schedule(c,d.now);}
  }
  for(const [k,v] of d.issues)if(!buildings.has(v.home)||!allowedTrip(v.kind))d.issues.delete(k);
  for(const id of d.lockedHomes.keys())if(!buildings.has(id))d.lockedHomes.delete(id);
  changeRate();civic.reset();vehicles.sync();paintFleet();level();nextReview=d.now;nextMayor=d.now;
 }
 // Older LAB saves can contain commuters in a queue or away from their home.
 // Claim those identities first, then account for cars still parked at home.
 function migrate(){
  const taken=new Map();
  const adopt=(r,at,trip)=>{
   const b=buildings.get(r.home);if(!b||!CATALOG[b.key].residents)return;
   const c=addCitizen(b);r.cityId=c.id;c.at=at;c.bay=r.bay;c.agent=r.agent;
   c.plan={day:dayIndex(d.now),steps:[{kind:'home',at:0,deadline:d.now%1440+180}]};c.index=0;
   if(trip){
    c.flight={kind:'legacy',deadline:Infinity};
    if(at===b.id&&['queued','departing'].includes(trip.state)&&lots.get(at).bayState[trip.fromBay]===BAY_STATE.OCCUPIED)
     taken.set(at,(taken.get(at)||0)+1);
   }
  };
  for(const t of parking.trips.values())if(t.resident&&!t.resident.gateEntry&&!isGate(t.from)&&!isGate(t.to))adopt(t.resident,t.from,t);
  for(const r of parking.rests.values())adopt(r,r.at);
  for(const b of byKind.get('home')||[]){
   const n=Math.min(CATALOG[b.key].residents-b.occupants,lots.get(b.id).occupiedCount-(taken.get(b.id)||0));
   for(let i=0;i<n;i++)addCitizen(b);
  }
  level();
 }
 function immigrationBlock(){
  if(isEffect('populationBlock'))return 'ผลจากการตัดสินใจของนายก';
  if(civic.state.score<45)return 'ความพึงพอใจต่ำกว่า 45';
  if(pop>=housing)return 'ที่อยู่อาศัยเต็ม';
  return '';
 }
 function moveIn(){
  if(immigrationBlock())return;
  const score=civic.state.score;
  let budget=score>=90?8:score>=75?4:score>=60?2:1;
  nextResidents=d.now+(score>=90?1:score>=75?3:score>=60?6:18);
  for(const b of byKind.get('home')||[]){

   const f=lots.get(b.id);
   while(b.occupants+(gateMode?pendingAt(b.id,false):0)<CATALOG[b.key].residents&&f.freeCount>0){
    if(gateMode){if(!admitFromGate(b))break;if(!--budget)return;continue;}
    const bay=seedOccupiedBay(f);if(bay<0)break;const c=addCitizen(b);c.bay=bay;parking.paintBay(b.id,bay,c.tech,c.id);
    if(!--budget){level();return;}
   }
  }
  level();
 }
 // SM1 touristPlan: deterministic choice of distinct facilities, two passes, service hours and stay range.
 function touristPlan(c,at=d.now,baseId=null){
  const choices=[...buildings.values()].filter(b=>b.id!==baseId&&Object.hasOwn(SERVICE_STAY,CATALOG[b.key].kind));
  const seed=c.id+(c.nights||0)*137;
   // Stable tourist personality: no saved fields, timers or per-frame work.
   const roll=habitRandom(c.id,0,71);
   const preference=roll<.30?['restaurant','park']:roll<.55?['mall','restaurant']:roll<.80?['park','restaurant']:['pub','restaurant'];
   const ranked=choices.map(b=>{
    const kind=CATALOG[b.key].kind,rank=preference.indexOf(kind);
    return {b,score:habitRandom(seed,b.id,6)-(rank===0?.65:rank===1?.30:0)};
   });
   ranked.sort((a,b)=>a.score-b.score);
   for(let i=0;i<choices.length;i++)choices[i]=ranked[i].b;
  const selected=[],used=new Set();let cursor=at;
  for(let pass=0;pass<2&&selected.length<4;pass++)for(const b of choices){
   const kind=CATALOG[b.key].kind;if(selected.some(s=>s.buildingId===b.id)||pass===0&&used.has(kind))continue;
   let win=serviceWindow(kind,cursor),visitAt=cursor;
   if(!win){for(let delta=30;delta<=180;delta+=30){win=serviceWindow(kind,cursor+delta);if(win){visitAt=cursor+delta;break;}}}
   if(!win||visitAt>at+c.tourDuration-30||win.close-visitAt<20)continue;
   const range=SERVICE_STAY[kind],stay=Math.round(range[0]+habitRandom(seed,b.id,7)*(range[1]-range[0]));
   selected.push({buildingId:b.id,kind,stay,at:visitAt,status:'planned',deadline:Math.min(c.tourEnd,win.close-10)});used.add(kind);cursor=visitAt+stay+30;
   if(selected.length>=4)break;
  }return selected;
 }
 let cachedTourLimit=0,nextTourLimit=-Infinity;
 function touristLimit(){
  if(d.now<nextTourLimit)return cachedTourLimit;
  nextTourLimit=d.now+15;
  let capacity=0,residentDemand=0;
  for(const kind of Object.keys(SERVICE_STAY))for(const b of byKind.get(kind)||[])capacity+=CATALOG[b.key].service;
  // Source SM1 rule reserves service capacity for resident plans overlapping the visit.
  for(const c of people.values())if(!c.tourist&&(c.serviceId||c.plan?.steps?.some((step,i)=>i>=c.index&&Object.hasOwn(SERVICE_STAY,step.kind)&&c.plan.day*1440+step.at>=d.now&&c.plan.day*1440+step.at<=d.now+TOURISM.maxDuration)))residentDemand++;
  return cachedTourLimit=Math.min(Math.floor(pop*TOURISM.populationRatio),Math.max(0,capacity-residentDemand));
 }
 function tourSteps(c,at=d.now){
  const day=dayIndex(at),offset=day*1440;
  return {day,steps:touristPlan(c,at,c.homeId).map(s=>({...s,at:s.at-offset,deadline:s.deadline-offset,expires:s.deadline-offset,duration:s.stay}))};
 }
 function tourist(){
  if(visitors+(gateMode?[...pendingGate.values()].filter(x=>x.tourist).length:0)>=touristLimit()||isEffect('touristBlock'))return;
  const kinds=Object.keys(SERVICE_STAY).filter(k=>byKind.has(k)&&serviceWindow(k,d.now));
  if(!kinds.length)return;
  // Rotate eligible entry lots, keeping real parking, route and capacity checks.
  const bases=['park','mall'].filter(k=>serviceWindow(k,d.now)).flatMap(k=>byKind.get(k)||[]);
  for(let i=0;i<bases.length;i++){
   const b=bases[(d.nextId+i)%bases.length];
   const f=lots.get(b.id);if(b.occupants+(gateMode?pendingAt(b.id,true):0)>=visitorSlots(CATALOG[b.key])||f.freeCount<=CATALOG[b.key].jobs)continue;
   const id=d.nextId,duration=Math.round(300+habitRandom(id,Math.floor(d.now),3)*300),candidate={id,tourDuration:duration,tourEnd:d.now+duration,nights:0};
   const itinerary=touristPlan(candidate,d.now,b.id);if(!itinerary.length||!serviceWindow(itinerary[0].kind,d.now))continue;
   if(gateMode){if(admitFromGate(b,true))return;continue;}
   const bay=seedOccupiedBay(f);if(bay<0)continue;
   const c=addCitizen(b,true);startVisitor(c,bay);return;
  }
 }
 function startVisitor(c,bay){
  const duration=Math.round(300+habitRandom(c.id,Math.floor(d.now),3)*300);
  c.bay=bay;const f=lots.get(c.at);if(f&&bay>=0)f.bayColors[bay]=TOURIST_TAXI_COLOR;c.tourDuration=duration;c.tourEnd=d.now+duration;c.nights=0;c.enteredAt=d.now;
  c.feePeriods=[];c.maxNights=0;c.wantsHotel=false;d.current.visits++;c.plan=tourSteps(c);c.index=0;
 }
 function removePerson(c){
  const b=buildings.get(c.homeId);if(b)b.occupants--;
  releaseService(c);releaseHotel(c);vehicles.release(c);agenda.delete(c.id);people.delete(c.id);
  if(c.tourist){visitors--;countDay('touristsOut');}
  else{flow.record('left');countDay('populationOut');pop--;
   if(c.workId){const work=buildings.get(c.workId);if(work)work.workers--;employed--;}
   else if(c.profile.trait!==3)unemployed--;
  }
 }
 function retire(c){
  const from=c.tourist&&gateMode?c.at:c.homeId,f=lots.get(from);if(!f)return false;
  const claimed=parking.capture().claimed;
  const i=c.tourist||staticBay(f,c.bay,claimed)?c.bay:findStaticBay(c);
  const rest=parking.rests.get(from+':'+i);
  const ownedAway=rest?.cityId===c.id&&f.bayState[i]===BAY_STATE.OCCUPIED&&f.bayOwnerSlot[i]<0&&!claimed.has(from+':'+i);
  if(c.tourist&&from!==c.homeId?!ownedAway:!staticBay(f,i,claimed))return false;
  if(gateMode){
   if(!parking.dispatch(1,from,GATE_OUT,{cityId:c.id,home:c.homeId,at:from,bay:i,agent:c.agent,gateOut:true,tourist:!!c.tourist}))return false;
   c.flight={kind:'gateOut',to:GATE_OUT,deadline:Infinity};releaseService(c);releaseHotel(c);return true;
  }
  f.bayState[i]=BAY_STATE.FREE;f.bayColors[i]=0;f.freeCount++;f.occupiedCount--;removePerson(c);return true;
 }
 function complaint(c,kind,reason){
  if(!allowedTrip(kind))return;
  const key=c.homeId+':'+kind,old=d.issues.get(key);
  if(old){old.reports++;old.reason=reason;return;}
  d.issues.set(key,{kind,home:c.homeId,reason,due:d.now+1440,reports:1});
  log('บ้าน #'+c.homeId+' · '+labels[kind]+' · '+reason);
 }
 // Update integer counters only on existing decision/arrival callbacks.
 function diagnostic(c,key,kind){
  if(c.tourist||kind==='legacy')return;
  d.current.diagnostics[key]++;
 }
 function readiness(c,step,key,kind){
  if(step.capacityObserved)return;
  step.capacityObserved=true;diagnostic(c,key,kind);
 }
 function emitFailure(c,kind,outcome,reason){const b=buildings.get(c.at);if(b&&onMood)onMood(b.id,b.x,b.y,outcome,{kind,reason:failureReason(outcome,reason),tourist:!!c.tourist});}
 function result(c,kind,outcome,reason=null){
  if(kind==='legacy')return;
  const ok=outcome==='ontime'||outcome==='late';
  if(ok&&Object.hasOwn(rates,kind))countDay('businessTax',rates[kind]);
  if(!c.tourist){
   if(reason==='ไม่มีเส้นทาง'||reason==='รถไปไม่ถึงปลายทาง')c.day.failedRoute=true;
   if(Object.hasOwn(SERVICE_STAY,kind)&&outcome!=='cancelled'){
    const n=(c.day.needs??={})[kind]??={total:0,missed:0};
    n.total++;if(!ok)n.missed++;
   }
  }
  if(c.tourist){c.day.total++;c.day[outcome]=(c.day[outcome]||0)+1;c.last=outcome;if(outcome!=='ontime'&&outcome!=='cancelled')emitFailure(c,kind,outcome,reason);return;}
  const day=d.current;day.total++;day[outcome]=(day[outcome]||0)+1;c.day.total++;const k=kind==='work'||kind==='home'?kind:'leisure';const counts=(day.byKind??={})[k]??={total:0,ontime:0,late:0,missed:0,unavailable:0,cancelled:0};counts.total++;counts[outcome]=(counts[outcome]||0)+1;recordMissionFailure(day,kind,outcome,reason);
  if(outcome==='ontime'){
   c.day.ontime++;
  }
  if(outcome!=='ontime'&&outcome!=='cancelled')emitFailure(c,kind,outcome,reason);
  c.last=outcome;level();
 }
 // Congestion is reported independently of the daily ledger.
 function touristTrafficFailure(c,a,t){
  if(!c.tourist||!a.service||!(t.congestionMinutes>=60)||a.trafficFailure)return false;
  a.trafficFailure=true;c.trafficFailures=(c.trafficFailures||0)+1;c.problem='รถติดจนใช้บริการไม่ทัน';
  countDay('touristTrafficFailures');
  return true;
 }
 function finish(t,bay,reason){
  if(t.resident?.gateEntry){
   const entry=pendingGate.get(t.resident.cityId);pendingGate.delete(t.resident.cityId);
   const b=entry&&buildings.get(entry.home);if(!entry||!b||bay<0)return;
   const person=addCitizen(b,entry.tourist,entry.id);person.bay=bay;person.agent=t.agent;person.lastTripMinutes=t.fullTripDuration;person.partialTrip=!!t.travelPartial;
   person.history.push(clock(d.now)+' · เดินทางจากประตูเมืองถึง '+CATALOG[b.key].name);
   if(entry.tourist)startVisitor(person,bay);else parking.paintBay(person.at,bay,person.tech,person.id);level();return;
  }
  const c=people.get(t.resident?.cityId);
  if(t.resident?.gateOut){
   if(!c)return;c.flight=null;
   if(bay>=0){parking.rests.delete(GATE_OUT+':'+bay);removePerson(c);}
   else{c.retiring=true;c.problem='ยังออกจากเมืองไม่ได้';if(c.tourist){c.bay=recoverTouristBay(c,t);if(c.bay<0&&reason!=='parking_demolished'){forgetLostVisitor(c);return;}}schedule(c,d.now+5);}
   return;
  }
  if(!c||!c.flight)return;
  const a=c.flight;c.flight=null;
  if(Number.isFinite(t.fullTripDuration)&&!c.tourist&&!t.travelPartial){
   c.day.minutes=(c.day.minutes||0)+t.fullTripDuration;c.day.rides=(c.day.rides||0)+1;
  }
  if(Number.isFinite(t.fullTripDuration)){c.lastTripMinutes=t.fullTripDuration;c.partialTrip=!!t.travelPartial;}
  if(reason==='parking_demolished'){
   diagnostic(c,'interrupted',a.kind);
   releaseService(c);releaseHotel(c);c.sleepUntil=null;
   c.at=c.homeId;c.plan=null;c.bay=null;
   if(c.tourist){
    c.retiring=true;
    // Reconcile the new bay after removeMany has returned visitors to their base.
    c.relocate=true;
   }
   schedule(c,d.now);return;
  }
  if(bay<0){
   touristTrafficFailure(c,a,t);
   releaseService(c);releaseHotel(c);c.sleepUntil=null;
   if(!a.recorded){diagnostic(c,'failed',a.kind);result(c,a.kind,'missed',c.problem==='รถติดจนใช้บริการไม่ทัน'?c.problem:'รถไปไม่ถึงปลายทาง');}
   if(!c.tourist&&c.at===c.homeId)c.bay=t.restoredBay>=0?t.restoredBay:null;
   if(c.tourist||c.at!==c.homeId){
    c.bay=c.tourist?recoverTouristBay(c,t):findStaticBay(c,t.state==='queued'?t.fromBay:undefined);
    if(c.tourist&&c.bay<0){forgetLostVisitor(c);return;}
    if(c.bay>=0&&c.at!==c.homeId)parking.rests.set(c.at+':'+c.bay,{...t.resident,at:c.at,bay:c.bay});
   }
   c.plan={day:dayIndex(d.now),steps:[{kind:'home',at:0,deadline:d.now%1440+180}]};c.index=0;
   schedule(c,d.now+10);return;
  }
  // One reward per completed physical trip; flight was consumed above.
  if(!c.tourist&&!reason&&!t.travelPartial&&t.from!==t.to&&['speed','smart','fly','warp'].includes(t.resident?.tech)){
   d.money+=10000;countDay('f1Income',10000);countDay('f1Trips');
   const spot=parking.lots.get(t.to)?.bays[bay];
   if(spot)onPayout?.(c.id,spot.x,spot.y,10000,false,true);
  }
  c.at=t.to;c.bay=bay;c.agent=t.agent;c.problem=null;
  if(a.kind==='work'&&!c.tourist&&!c.day.factoryPaid&&CATALOG[buildings.get(t.to)?.key]?.kind==='factory'){
   c.day.factoryPaid=true;countDay('businessTax',rates.factory);
  }
  if(!c.tourist)parking.paintBay(c.at,bay,c.tech,c.id);
  if(c.tourist&&a.service&&(d.now>=a.deadline||!serviceWindow(a.kind,d.now))){
   touristTrafficFailure(c,a,t);result(c,a.kind,'missed',c.problem==='รถติดจนใช้บริการไม่ทัน'?c.problem:!serviceWindow(a.kind,d.now)?'สถานบริการปิดแล้ว':'ถึงหลังเวลาที่กำหนด');releaseService(c);c.index++;c.ready=d.now+1;countDay('tripsArrived');schedule(c,c.ready);return;
  }
  if(a.fixedSlot&&d.now>=a.until){
   // Expired slots never extend the day. Keep the physical arrival and its travel time.
   releaseService(c);result(c,a.kind,'missed','เลยเวลาทำกิจกรรม');countDay('tripsArrived');
   c.index++;c.ready=d.now;schedule(c,d.now);return;
  }
  if(!a.recorded){
   const outcome=d.now<=a.deadline?'ontime':'late';diagnostic(c,outcome,a.kind);
   if(!c.tourist&&a.service){const win=serviceWindow(a.kind,d.now),duration=a.fixedSlot?Math.max(0,Math.min(a.until,win?.close??d.now)-d.now):a.duration||30;
    if(!win||d.now+duration>win.close){result(c,a.kind,'missed','เวลาใช้บริการไม่เพียงพอก่อนปิด');releaseService(c);c.index++;c.ready=d.now+1;schedule(c,c.ready);return;}
    c.serviceMission={kind:a.kind,to:a.to,outcome,until:d.now+duration};
   }else result(c,a.kind,outcome);
  }
  c.history??=[];c.history.push(clock(d.now)+' · ถึง '+(CATALOG[buildings.get(t.to)?.key]?.name||t.to)+' · '+(d.now<=a.deadline?'ตรงเวลา':'ล่าช้า'));if(c.history.length>12)c.history.shift();countDay('tripsArrived');
  if(a.kind!=='legacy')c.index++;
  if(c.at===c.homeId&&c.routine)c.routine.lastHomeAt=d.now;
  c.ready=a.fixedSlot?Math.max(d.now,a.service?Math.min(a.until,serviceWindow(a.kind,d.now)?.close??d.now):a.until):Math.max(d.now+(a.duration||0),a.until||0);
  schedule(c,c.ready);
 }
 function run(c){
  if(c.flight)return;
  if(c.serviceMission&&!allowedTrip(c.serviceMission.kind))c.serviceMission=null;
  if(c.serviceMission){const a=c.serviceMission;if(d.now<a.until){schedule(c,a.until);return;}c.serviceMission=null;result(c,a.kind,c.at===a.to&&c.serviceId===a.to&&buildings.has(a.to)?a.outcome:'cancelled');}
  if(c.serviceId&&c.ready<=d.now)releaseService(c);
  if(c.tourist){

   if(!c.retiring&&(!c.plan||c.index>=c.plan.steps.length||d.now>=c.tourEnd)){
    c.retiring=true;releaseService(c);releaseHotel(c);c.plan=null;
   }
  }
  if(c.retiring&&((c.tourist&&gateMode)||c.at===c.homeId)){
   if(!retire(c))schedule(c,d.now+5);
   return;
  }
  // Never replace a live journey. Resume at the current slot after an old save or long trip.
  if(!c.tourist&&(!c.plan||(c.plan.version!=null&&c.plan.version!==PLAN_VERSION)||c.plan.day<dayAt(d.now))){
   assign(c);c.plan=planForDay(c,dayAt(d.now));
   c.index=Math.max(0,Math.min(c.plan.steps.length-1,Math.floor((d.now-c.plan.steps[0].at-c.plan.day*1440)/SLOT_MINUTES)));
  }
  if(!c.plan||c.index>=c.plan.steps.length){
   if(c.at!==c.homeId&&c.tourist){
    c.plan={day:dayIndex(d.now),steps:[{kind:'home',at:0,deadline:d.now%1440+180}]};c.index=0;
   }else if(c.tourist){c.retiring=true;schedule(c,d.now+1);return;}
   else{
    assign(c);
    const day=Math.max(dayAt(d.now),c.plan?.version===PLAN_VERSION?c.plan.day+1:dayAt(d.now));
    c.plan=planForDay(c,day);c.index=0;
   }
  }
  const step=c.plan.steps[c.index],base=c.plan.day*1440;
  let kind=step.kind;
  const due=Math.max(base+step.at,c.ready);
  if(due>d.now){schedule(c,due);return;}
  const home=kind==='home',work=kind==='work',deadline=base+step.deadline;
  const skip=()=>{c.index++;schedule(c,d.now+1);};
  if(step.fixedSlot&&d.now>=base+step.until){
   diagnostic(c,'scheduleMissed',kind);skip();return;
  }
  if((home&&c.at===c.homeId)||(work&&c.at===c.workId)){if(step.fixedSlot){c.ready=Math.max(d.now,base+step.until);c.index++;schedule(c,c.ready);}else skip();return;}
  if(!home&&d.now>base+(step.until??step.expires??step.deadline+120)){
   diagnostic(c,'scheduleMissed',kind);result(c,kind,'missed','เลยเวลาทำกิจกรรม');skip();return;
  }
  let options,reason='ไม่มีอาคาร';
  if(work||home){
   const b=buildings.get(home?c.homeId:c.workId);
   options=b?[b]:[];
  }else{
   const from=buildings.get(c.at);
   const avoid=!c.tourist?c.plan.steps.slice(0,c.index).reverse().find(s=>s.kind===kind&&s.buildingId)?.buildingId:null;
   const usable=k=>(serviceWindow(k,d.now)?.close??-Infinity)>=base+step.until&&(byKind.get(k)||[]).some(b=>b.id!==c.at&&b.id!==avoid&&
    serviceFree(b)>0&&lots.get(b.id).freeCount>Math.max(0,CATALOG[b.key].jobs-b.workers));
   if(!c.tourist&&step.fixedSlot&&!usable(kind)){
    const alternative=(step.at>=1080?['pub','restaurant','park','mall']:['restaurant','park','mall']).find(usable);
    if(alternative){
     if(serviceWindow(kind,d.now)){
      const n=(c.day.needs??={})[kind]??={total:0,missed:0};n.total++;n.missed++;
     }
     step.kind=kind=alternative;
    }
    else if(!byKind.has(kind)){
     // No facility and no usable alternative: record actual unmet demand.
     readiness(c,step,'missing',kind);
     if(!c.tourist)complaint(c,kind,'ไม่มีอาคาร');
     result(c,kind,'unavailable','ไม่มีอาคาร');skip();return;
    }else if(!serviceWindow(kind,d.now)||byKind.get(kind).every(b=>b.id===c.at)){
     // Being at the only building, or arriving outside opening hours,
     // does not by itself prove a need to construct another building.
     if(!serviceWindow(kind,d.now))diagnostic(c,'closed',kind);
     skip();return;
    }
   }
   from.near??={};
   options=from.near[kind]??=(byKind.get(kind)||[]).filter(b=>b.id!==c.at)
    .sort((a,b)=>distance(from,a)-distance(from,b));
   if(avoid!=null)options=[...options.filter(b=>b.id!==avoid),...options.filter(b=>b.id===avoid)];
   // Spread discretionary trips across several neighbourhoods. Keep the
   // full fallback list, the original home/work assignment and parking checks.
   if(!c.tourist&&options.length>1){
    const seed=(Math.imul(c.id+1,2654435761)^Math.imul(c.plan.day+3,1597334677)^Math.imul(c.index+1,2246822519))>>>0;
    const pool=options.slice(0,Math.min(7,options.length));
    const range=distance(from,pool[0])+Math.min(48,Math.max(12,(deadline-d.now)*.25));
    const choices=pool.filter(b=>distance(from,b)<=range&&serviceFree(b)>0&&lots.get(b.id).freeCount>0);
    if(choices.length>1){
     const pick=choices[seed%choices.length];
     if(pick!==options[0])options=[pick,...options.filter(b=>b!==pick)];
    }
   }
   if(c.tourist&&step.buildingId!=null){
    const visited=new Set(c.plan.steps.slice(0,c.index).map(s=>s.buildingId));
    options=options.filter(b=>b.id===step.buildingId||b.id!==c.homeId&&!visited.has(b.id));
    options=[...options].sort((a,b)=>(b.id===step.buildingId)-(a.id===step.buildingId));
   }
   if(!serviceWindow(kind,d.now)||(!c.tourist&&step.fixedSlot&&serviceWindow(kind,d.now).close<base+step.until)){options=[];reason='ปิดบริการ';}
  }
  let routeChecks=0,capacityFound=false;
  for(const b of options){
   const f=lots.get(b.id);
   if(!f.freeCount||(!work&&!home&&(serviceFree(b)<=0||f.freeCount<=Math.max(0,CATALOG[b.key].jobs-b.workers)))){reason='ที่จอดเต็ม';continue;}
   capacityFound=true;
   if(++routeChecks>(c.tourist?3:6))break;
   const resident={home:c.homeId,at:c.at,agent:c.agent,cityId:c.id,tech:c.tech,tourist:!!c.tourist,bay:c.bay??undefined};
   if(!parking.dispatch(1,c.at,b.id,resident)){reason='ไม่มีเส้นทาง';continue;}
   if(!home&&!work)step.buildingId=b.id;
   releaseService(c);releaseHotel(c);if(!work&&!home){claim(serviceClaims,b.id,c);c.serviceId=b.id;}
   readiness(c,step,'ready',kind);
   countDay('tripsStarted');c.flight={kind,startedAt:d.now,deadline,to:b.id,fixedSlot:!!step.fixedSlot,service:!work&&!home,tourFeePeriod:c.tourist?c.feePeriods?.length-1:undefined,until:step.until?base+step.until:0,duration:step.duration||step.rest||0};
   d.issues.delete(c.homeId+':'+kind);
   return;
  }
  if(capacityFound){readiness(c,step,'ready',kind);if(!step.dispatchRejected){diagnostic(c,'dispatchRejected',kind);step.dispatchRejected=true;}}
  else if(reason==='ปิดบริการ')diagnostic(c,'closed',kind);
  else readiness(c,step,options.length?'full':'missing',kind);
  if(home){
   if(!c.tourist&&!step.warned){complaint(c,kind,reason);step.warned=true;}
   schedule(c,d.now+10);return;
  }
  if(!c.tourist)complaint(c,kind,reason);
  result(c,kind,'unavailable',reason);skip();
 }
 function review(){
  for(const [key,i] of d.issues){
   const available=i.kind==='work'?jobs>employed:(byKind.get(i.kind)||[]).some(b=>{
    const f=lots.get(b.id);
    return f&&f.freeCount>(i.kind==='home'?0:Math.max(0,CATALOG[b.key].jobs-b.workers))&&(!Object.hasOwn(SERVICE_STAY,i.kind)||serviceFree(b)>0);
   });
   if(available&&i.reason!=='ไม่มีเส้นทาง'&&(i.reason!=='ปิดบริการ'||serviceWindow(i.kind,d.now)))d.issues.delete(key);
   else if(i.due<=d.now)d.current.overdue=true;
  }
 }
 // Charge the outgoing ledger day even when the clock has crossed 06:00.
 function utilityHoliday(){return !d.roadLab&&d.current.day<dayAt(d.start)+2;}
 function dailyMaintenance(){return parkUpkeep+d.roadUpkeep+(utilityHoliday()?0:utilityUpkeep);}
 // Keep a running integral of upkeep, changing rates only at edits.
 // The meter lives in the day record so a reload cannot repeat a payment.
 function startMeter(){
  const day=d.current;
  if(day.meter)return;
  const open=day.day*1440+360,at=Math.floor(d.now/60)*60;
  // Daily saves have no hourly history. Estimate unposted elapsed hours
  // once at their loaded rates and include them in the next settlement.
  const elapsed=Math.max(0,at-open),rate=dailyMaintenance();
  day.tax=day.business=day.maintenance=day.net=0;
  day.meter={at,next:at+60,rate,costMinutes:elapsed*rate,
   taxUnits:elapsed/60*pop*residentRate(civic.state.score).perResident};
 }
 function changeRate(){
  const b=d.current.meter;
  if(!b)return;
  b.costMinutes+=(d.now-b.at)*b.rate;b.at=d.now;b.rate=dailyMaintenance();
 }
 function settleHour(until,skip=false){
  const day=d.current,b=day.meter;
  b.costMinutes+=(until-b.at)*b.rate;b.at=until;b.next=until+60;
  const {perResident}=residentRate(civic.state.score);
  if(!skip){
   b.taxUnits+=pop*perResident;
   day.tax=b.taxUnits/24;
   day.business=day.businessTax||0;
   for(const c of people.values())if(!c.tourist)c.lastTax=perResident/24;
  }
  day.maintenance=b.costMinutes/1440;
  const total=day.tax+day.business-day.maintenance;
  // Round cumulative postings rather than losing a fraction every hour.
  const delta=Math.round(total*100)-Math.round(day.net*100);
  d.money=Math.max(-10000,(Math.round(d.money*100)+delta)/100);
  d.lastHour={at:until,net:delta/100,skipped:skip};
  day.net=total;
 }
 function closeDay(forfeitIncome=false){
  review();
  const day=d.current,net=day.net+(day.f1Income||0);
  const travel=parking.travelReport?.(day.day)??{average:null,count:0,minutes:0};
  const {taxMultiplier}=residentRate(civic.state.score);
  delete day.meter;
  civic.close(pop,forfeitIncome,habitRandom);
  d.history.unshift({...day,happiness:civic.state.score,previous:civic.state.previous,reasons:civic.state.reasons,travel,taxHappiness:civic.state.previous,taxMultiplier,pop,net,factor:d.factor,skippedDay:forfeitIncome});
  if(d.history.length>30)d.history.pop();
  d.factor=1;
  log((forfeitIncome?'ข้ามวัน · สุทธิรวมรอบที่จ่ายแล้ว · ':'ปิดบัญชีวันที่ '+(day.day+1)+' · ')+money(net));
  day.endingMoney=d.money;d.history[0].endingMoney=d.money;d.current=newDay(d.now);d.current.openingMoney=d.money;startMeter();
  for(const c of people.values()){
   if(!c.tourist&&!c.flight&&!c.retiring&&c.workId&&c.at===c.homeId&&c.id%7===dayAt(d.now)%7){
    const old=buildings.get(c.workId);old.workers--;employed--;unemployed++;c.workId=null;c.job=null;
    delete buildings.get(c.homeId).jobs;assign(c);c.plan=null;
   }
   c.previousDay=c.day;c.day=empty();
  }
 }
 // Leave posted hours intact. Charge remaining upkeep without unearned income.
 function skipDay(){
  const target=(dayAt(d.now)+1)*1440+360;
  const specs=[...lots.values()].map(f=>f.plot).filter(Boolean);
  if(specs.length+(gateMode?2:0)!==lots.size)throw Error('พบลานจอดที่ไม่ใช่อาคารเมือง');
  const homes=new Map();
  for(const c of people.values())if(!c.tourist)homes.set(c.homeId,(homes.get(c.homeId)||0)+1);
  for(const [id,n] of homes)if(!lots.has(id)||n>lots.get(id).capacity)throw Error('ข้อมูลบ้านหรือจำนวนรถไม่สมบูรณ์');
  // Record only unfinished actual trips; do not count future planned activities.
  d.current.cancelled??=0;
  for(const c of people.values()){
   if(c.flight&&!c.flight.recorded&&c.flight.kind!=='gateOut'){diagnostic(c,'interrupted',c.flight.kind);result(c,c.flight.kind,'cancelled');}
   if(c.serviceMission){result(c,c.serviceMission.kind,'cancelled');c.serviceMission=null;}
   c.flight=null;
  }
  d.current.skippedDay=true;
  // Cancel all real reservations, departures, road/air trips and visitor parking
  // using the existing lot cleanup; recreate only parking inventory, not roads.
  pendingGate.clear();parking.removeMany([...specs.map(s=>s.id),...(gateMode?GATES.map(g=>g.id):[])]);
  for(const c of [...people.values()]){
   if(c.tourist){releaseService(c);releaseHotel(c);vehicles.release(c);agenda.delete(c.id);people.delete(c.id);continue;}
   releaseService(c);releaseHotel(c);c.at=c.homeId;c.bay=null;c.plan=null;c.index=0;c.ready=target;c.due=target;
   c.relocate=false;
   if(c.routine)c.routine.lastHomeAt=target;
  }
  for(const spec of specs)parking.add({...spec,parked:homes.get(spec.id)||0,parkedColors:undefined});
  if(gateMode)for(const g of GATES)parking.add({...g,parked:0});
  d.now=target;settleHour(target,true);closeDay(true);parking.setElapsed(target-d.start);
  sync();duties();nextResidents=target+1;nextTour=target+5;
  log('เริ่มวันใหม่ 06:00 · รถกลับบ้านและเริ่มตารางชีวิตใหม่');
  return target-d.start;
 }
 function capacityNeed(k,complaints=null){
  if(k==='factory')k='work';
  if(k==='home')return {capacity:housing,free:Math.max(0,housing-pop),waiting:Math.ceil(pop*.1),deficit:Math.max(0,Math.ceil(pop*.1)-(housing-pop))};
  if(k==='work')return {capacity:jobs,free:Math.max(0,jobs-employed),waiting:unemployed,deficit:Math.max(0,unemployed-(jobs-employed))};
  if(!Object.hasOwn(SERVICE_STAY,k))return {capacity:0,free:0,waiting:0,deficit:0};
  let capacity=0,free=0,waiting=complaints?.[k]||0;
  for(const b of byKind.get(k)||[]){const t=CATALOG[b.key];capacity+=t.service;free+=Math.min(serviceFree(b),Math.max(0,lots.get(b.id).freeCount-Math.max(0,t.jobs-b.workers)));}
  if(!complaints)for(const i of d.issues.values())if(i.kind===k)waiting+=i.reports;
  return {capacity,free,waiting,deficit:Math.max(0,waiting-free)};
 }
 function mayorCity(){
  const catalog={};
  for(const t of Object.values(CATALOG))if(!retiredKind(t.kind))catalog[t.key]={...t,unlocked:quota(t.key,d).remaining>0};
  return {get money(){return d.money},set money(v){d.money=v},get aiCredits(){return d.ai},set aiCredits(v){d.ai=v},
   grantFreeMahanakhon(n=1){d.freeTower+=n;d.quota.home_mahanakhon=(d.quota.home_mahanakhon||0)+n;return n;},
   grantHardworkingCars(){const n=vehicles.grant(true);paintFleet();return n;},level:d.level,population:pop,tourists:visitors,
   roadVehicles:parking.trips.size,trafficCongested:parking.trips.size>=3&&dailyWait>=Math.ceil(parking.trips.size*.2),
   get travel(){return parking.travelReport?.(d.current.day,false);},
   tripCount:d.current.total,buildingCounts:counts,buildingIds:ids,catalog,performance:score(d.current),
   canBuild:(k,n)=>!!catalog[k]&&quota(k,d).remaining>=n,
   capacityNeed};
 }
 let dailyWait=0;
 function duties(){
  if(mayor.needsAdvance(d.mayor,d.now))mayor.advance(d.mayor,mayorCity(),d.now);
  if(d.mayor.issues.some(i=>i.status==='working'))mayor.checkTasks(d.mayor,mayorCity(),d.now);
 }
 function advance(seconds){
  if(gateMode)clearGateBays(parking);
  d.now=d.start+seconds;
  if(Math.abs(d.now-Math.round(d.now))<1e-7)d.now=Math.round(d.now);
  const until=d.now;
  let changedDay=false;
  while(d.current.meter.next<=until){
   d.now=d.current.meter.next;
   settleHour(d.now);
   if(dayAt(d.now)>d.current.day){closeDay();changedDay=true;}
  }
  d.now=until;
  if(changedDay||d.now>=nextMayor){nextMayor=d.now+1;duties();}
  civic.update(pop);
  if(d.now>=nextReview){nextReview=d.now+15;review();}
  if(d.now>=nextResidents){nextResidents=d.now+1;moveIn();}
  if(d.now>=nextTour){nextTour=d.now+(changedDay?1:15);if(!changedDay)tourist();}
  // Spread simultaneous starts over worker batches. Leave traffic microsteps unchanged.
  let budget=4;
  while(budget--&&agenda.items[0]?.due<=d.now){
   const e=agenda.pop(),c=people.get(e.id);
   if(c&&c.due===e.due&&!c.flight)run(c);
  }
 }
 function command(m){
  if(m.op==='tutorial-reward'){
   if(!['ai','speed','fleet'].includes(m.reward))return '';
   d.tutorialRewards??={};
   if(d.tutorialRewards[m.reward])return '';
   d.tutorialRewards[m.reward]=true;
   if(m.reward==='fleet'){
    if(!d.tutorialRewards.speed){d.tutorialRewards.speed=true;d.tutorialSpeedCredit=1;}
    d.tutorialFleetCredits={smart:1,fly:1,warp:1};return 'ได้รับสิทธิ์อัปเกรด F1 ฟรีทุกแบบอย่างละ 1 คัน';
   }
   if(m.reward==='ai'){d.ai++;return 'ได้รับโควต้า AI ฟรี 1 จุดสำหรับบทสอน';}
   d.tutorialSpeedCredit=1;return 'ได้รับสิทธิ์อัปเกรดรถ F1 ฟรี 1 คันสำหรับบทสอน';
  }
  if(m.op==='vehicle'){const result=vehicles.purchase(m.trait,m.key,m.payment);paintFleet();return result;}
  if(m.op==='land'){
   if(!landAvailable(m.id,d.opened))return d.opened.has(m.id)?'แปลงนี้เป็นของเมืองแล้ว':'เลือกแปลงที่มีพื้นดิน';
   if(m.price!=null&&m.price!==landPrice(d.purchased))return 'ราคาที่ดินเปลี่ยนแล้ว กรุณาเลือกอีกครั้ง';
   const amount=landPrice(d.purchased);if(d.money<amount)return 'เงินไม่พอสำหรับซื้อที่ดิน';
   d.money-=amount;d.current.spent+=amount;d.purchased++;d.opened.add(m.id);log('ขยายเขตเมือง · '+money(amount));
  }else if(m.op==='later'){
   d.celebratedThrough=d.level;
  }else if(m.op==='claim'&&d.gifts.length){
   if(m.remaining!=null&&m.remaining!==d.gifts.length)return 'จำนวนกล่องเปลี่ยนแล้ว';
   d.celebratedThrough=d.level;
   const gift=d.gifts.shift();
   if(gift==='money')d.money+=1000000;else if(gift==='ai')d.ai++;else{vehicles.grant();paintFleet();}
   log('รับรางวัล · '+({money:'฿1,000,000',ai:'เครดิต AI 1 สิทธิ์',cars:'สิทธิ์รถ F1 4 คัน'})[gift]);
  }else if(m.op==='choose'){
   const r=mayor.choose(d.mayor,m.id,m.index,mayorCity(),d.now);
   if(!r.ok)return 'ตัวเลือกนี้ไม่พร้อมหรือหมดเวลาแล้ว';
   log(r.report||'รับภารกิจนายกแล้ว');
  }else if(m.op==='explore'){
   if(!mayor.explore(d.mayor,mayorCity(),m.category,d.now))return 'ยังไม่มีเรื่องให้สำรวจในหมวดนี้';
  }
  return '';
 }
 // Read-only display data. Called on the existing throttled HUD cadence.
 function visualStatus(){
  const tripStarts=[];
  for(const t of parking.trips.values()){
   const c=people.get(t.resident?.cityId);
   if(c&&!c.tourist&&Number.isFinite(c.flight?.deadline))tripStarts.push([t.agent,c.flight.startedAt]);
  }
  const shortages=[];
  const kinds=['work','restaurant','mall','park','pub'];
  const waiting=Object.create(null);
  for(const i of d.issues.values())if(i.reason==='ที่จอดเต็ม'&&serviceWindow(i.kind,d.now))waiting[i.kind]=(waiting[i.kind]||0)+i.reports;
  for(const k of kinds){
   const need=capacityNeed(k,waiting),missing=k==='work'?need.deficit:need.free===0?(waiting[k]||0):0;
   if(missing<=0)continue;
   for(const b of (k==='work'?[...buildings.values()].filter(b=>jobsAt(b)>0):byKind.get(k)||[])){
    const t=CATALOG[b.key],f=lots.get(b.id);
    if(k==='work'?b.workers<t.jobs:f.freeCount>Math.max(0,t.jobs-b.workers))continue;
    shortages.push({id:b.id,x:b.x,y:b.y,kind:k,missing});
   }
  }
  return {tripStarts,shortages};
 }
 function snapshot(detail=false,waiting=dailyWait){
  dailyWait=waiting;
  const current=d.current,b=current.meter;
  const maintenance=dailyMaintenance()/24,business=(current.businessTax||0)-current.business;
  const nextCost=(b.costMinutes+(b.next-b.at)*b.rate)/1440;
  current.peakCars=Math.max(current.peakCars||0,parking.trips.size);current.peakWaiting=Math.max(current.peakWaiting||0,waiting);current.peakPopulation=Math.max(current.peakPopulation||0,pop);
  if(detail||!demandCache||d.now>=nextDemand){
   const complaints=Object.create(null);
   for(const i of d.issues.values())complaints[i.kind]=(complaints[i.kind]||0)+i.reports;
   demandCache=Object.fromEntries(['home','work','mall','park','restaurant','pub'].map(k=>[k,capacityNeed(k,complaints)]));nextDemand=d.now+15;
  }
  const travel=parking.travelReport?.(current.day,detail)??{average:null,count:0,minutes:0};
  const {taxMultiplier,perResident}=residentRate(civic.state.score);
  const {score:happiness,homes,previous,reasons,grace}=civic.state;
  const {flags,demand}=civic.update(pop);
  const tax=pop*perResident/24;
  const nextNet=(Math.round(((b.taxUnits+pop*perResident)/24+(current.businessTax||0)-nextCost)*100)-Math.round(current.net*100))/100;
  const view={residentHour:flow.read(),residentTax:RESIDENT_TAX/24,utilityWaiver:utilityHoliday()?utilityUpkeep/24:0,nextNet,nextHour:b.next,lastHour:d.lastHour,happiness,homes,previous,reasons,grace,flags,travel,taxMultiplier,demand:{...demandCache,...demand},now:d.now,start:d.start,money:d.money,pop,housing,jobs,employed,unemployed,beds,visitors,tax,maintenance,business,
   net:tax+business-maintenance,current,waiting,roadVehicles:parking.trips.size,factor:d.factor,performancePenalties:true,gateEmigrationEnabled:gateMode,gatePending:pendingGate.size,performance:{...performanceBreakdown(current),satisfaction:happiness},immigrationBlock:immigrationBlock(),level:d.level,peak:d.peak,
   issueCount:d.issues.size,gifts:d.gifts.length,earned:Math.min(d.gifts.length,d.level-d.celebratedThrough),tasks:d.mayor.issues.filter(i=>i.status==='pending').length,
   roadLab:d.roadLab===true,quota:d.quota,freeTower:d.freeTower,purchased:d.purchased,ai:d.ai,cars:d.cars,tutorialRewards:{...d.tutorialRewards},tutorialSpeedCredit:d.tutorialSpeedCredit===1?1:0,tutorialFleetCredits:{smart:d.tutorialFleetCredits?.smart===1?1:0,fly:d.tutorialFleetCredits?.fly===1?1:0,warp:d.tutorialFleetCredits?.warp===1?1:0}};
  if(!detail)return view;
  const city=mayorCity();
  return {...view,vehicles:vehicles.owned,assigned:vehicles.counts,opened:d.opened,history:d.history,news:d.news,issues:[...d.issues.values()],
   legacyMissionRate:score(current),categories:MAYOR_CATEGORIES,scores:d.mayor.scores,mayorHistory:d.mayor.history.slice(-30).reverse(),mayorDay:d.mayor.day,mayorDeadline:mayor.deadline(d.mayor.day),mayorUnpaid:d.mayor.unpaid,mayorExplore:Object.fromEntries(Object.keys(MAYOR_CATEGORIES).map(k=>[k,mayor.exploreRemaining(d.mayor,k)])),mayorBuildingCounts:counts,mayorBuildingIds:ids,mayorDefinitions:[...new Set([...d.mayor.issues.map(i=>i.eventId),...d.mayor.history.slice(-30).map(h=>h.eventId)])].map(id=>events.get(id)).filter(Boolean).map(e=>({id:e.id,title:e.title,story:e.story,choices:e.choices.map(c=>({title:c.title,task:c.task}))})),
   effects:d.mayor.effects.filter(e=>e.expires>d.now),
   duties:d.mayor.issues.filter(i=>events.has(i.eventId)).map(i=>{
    const e=events.get(i.eventId);
    return {...i,title:e.title,story:e.story,deadline:mayor.issueDeadline(i),
      choices:i.status==='pending'?mayor.options(d.mayor,i,city).map(o=>({...o})):[]};
   })};
 }
 function lifeSnapshot(tourist=false){
  const records=[],locations={home:0,work:0,service:0,travel:0,other:0,hotel:0},kinds={},traitCounts=[0,0,0,0],trips=new Map();
  for(const t of parking.trips.values())if(t.resident?.cityId!=null)trips.set(t.resident.cityId,t);
  let jobless=0,waiting=0,problems=0;
  for(const c of people.values()){
   if(!!c.tourist!==tourist)continue;
   const b=buildings.get(c.at),kind=b?CATALOG[b.key].kind:'other',trip=trips.get(c.id);
   const location=c.flight?'travel':c.sleepUntil&&c.hotelId?'hotel':c.at===c.homeId?'home':!tourist&&c.at===c.workId?'work':c.serviceId&&Object.hasOwn(SERVICE_STAY,kind)?'service':'other';
   locations[location]++;if(location==='service')kinds[kind]=(kinds[kind]||0)+1;
   const queued=trip?.state==='queued'||trip?.state==='departing';
   const problem=c.problem|| (c.flight&&Number.isFinite(c.flight.deadline)&&d.now>c.flight.deadline?'เดินทางเกินกำหนด':c.last==='unavailable'?'ขาดบริการ':c.last==='missed'?'พลาดกิจกรรมตามตาราง':c.last==='late'?'เดินทางล่าช้า':null);
   if(queued)waiting++;if(problem)problems++;if(!tourist){traitCounts[c.profile.trait]++;if(!c.workId&&c.profile.trait!==3)jobless++;}
   records.push({happiness:c.happiness??60,movingOut:!!c.retiring,history:c.history||[],day:c.day,lastTax:c.lastTax,planInfo:c.plan?{day:c.plan.day,works:c.plan.works,leave:c.plan.leave,end:c.plan.end}:null,enteredAt:c.enteredAt,tourEnd:c.tourEnd,tourDuration:c.tourDuration,nights:c.nights,hotelId:c.hotelId,sleepUntil:c.sleepUntil,feePeriods:c.feePeriods,profile:c.profile,routine:c.routine,style:c.profile.trait,habit:departureHabit(c.id),steps:c.plan?.steps,tech:c.tech,id:c.id,trait:tourist?'นักท่องเที่ยว':styles[c.profile.trait],location,home:c.homeId,work:c.workId,at:c.at,to:c.flight?.to,tripMinutes:Number.isFinite(trip?.travelStartedAt)?Math.max(0,d.now-d.start-trip.travelStartedAt):null,lastTripMinutes:c.lastTripMinutes,partialTrip:trip?!!trip.travelPartial:!!c.partialTrip,queued,problem,plan:c.plan?.steps.map(s=>clock(s.at)+' '+(labels[s.kind]||s.kind)).join(' · ')});
  }
  return {records,locations,kinds,travel:parking.travelReport?.(d.current.day),traitCounts,jobless,waiting,problems,...(tourist?{capacity:{beds,booked:[...hotelClaims.values()].reduce((n,x)=>n+x.size,0),limit:touristLimit()},hotels:[...hotelClaims].map(([id,cs])=>({id,name:CATALOG[buildings.get(id)?.key]?.name||String(id),count:[...cs].filter(cid=>people.get(cid)?.sleepUntil).length,reserved:cs.size})),ledger:{fees:d.current.touristFees??d.current.tourism,refunds:d.current.touristRefunds??0,missed:d.current.touristTrafficFailures??0}}:{})};
 }
 function inspect(id){
  const b=buildings.get(id);if(!b)return null;
  const f=lots.get(id);
  const t=CATALOG[b.key],incoming=gateMode?pendingAt(id,false):0;
  const entryStatus=t.kind!=='home'?null:b.occupants>=t.residents?'เต็มแล้ว':b.occupants+incoming>=t.residents?'รอประชาชนเดินทางถึงบ้าน':immigrationBlock()||
   (!f.freeCount?'ไม่มีช่องจอดว่าง':'เปิดรับประชากร');
  return {id,key:b.key,workers:b.workers,occupants:b.occupants,parked:f.occupiedCount,reserved:f.reservedCount,entryStatus,approaching:[...parking.trips.values()].filter(t=>t.to===id).length,departing:[...parking.trips.values()].filter(t=>t.from===id&&['queued','departing'].includes(t.state)).length,service:[...people.values()].filter(c=>!c.flight&&c.serviceId===id&&c.at===id).length,serviceReserved:serviceClaims.get(id)?.size||0,guests:hotelClaims.get(id)?.size||0,
   people:Array.from(people.values()).filter(c=>c.homeId===id||c.workId===id||c.at===id).map(c=>({
    id:c.id,tourist:!!c.tourist,tech:c.tech,trait:c.tourist?'นักท่องเที่ยว':traits[c.profile.trait],work:c.workId,home:c.homeId,at:c.at,target:c.flight?.to,
    plan:c.plan?.steps.map(s=>clock(s.at)+' '+labels[s.kind]).join(' · ')}))};
 }
 cleanRetiredParking();sync();if(!saved){migrate();paintFleet();}startMeter();duties();
 return {data:d,hasTourists:()=>visitors>0,advance,snapshot,inspect,sync,finish,command,skipDay,visualStatus,lifeSnapshot};
}

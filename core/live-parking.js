/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-b91294992bbb0663 */
import {createTravelLedger} from './travel-ledger.js?v=r44.19';
import {TOURIST_TAXI_COLOR,F1_COLORS,vehicleVisualKind} from './vehicle-visuals.js?v=r44.19';
import {buildBays} from './plots.js?v=r44.26';
import {CATALOG} from './catalog.js?v=r44.19';
import {dailyPlan,activityTargets,DAY_START} from './daily-routine.js?v=r44.19';
import {FACILITY_KIND,BAY_STATE,LOT_CAR_PHASE,createParkingManager,registerParkingFacility,unregisterParkingFacility,seedOccupiedBay,claimOccupiedBay,canStartParkingExit,canStartParkingArrival,reserveBay,requestParkingExit,requestParkingAdmission,cancelParkingVehicle,stepParkingMicroSim,sampleLotVehiclePose} from './parking-sim.js?v=r44.19';
import {evalCurve} from './math-curves.js?v=r44.19';
import {queryNeighborsAtSBucketed} from './perf-index.js?v=r44.19';
import {CAR_LENGTH,CAR_MIN_GAP,BASE_BRAKING,getBrakingDistance,getMaxBrakingSpeed,tryExitPortal,freeVehicleSlot,PHASE} from './traffic-kernel.js?v=r44.27';

const FLIGHT_LIFT=1.5,FLIGHT_SPEED=5.2;
const flightTime=distance=>2*FLIGHT_LIFT+distance/FLIGHT_SPEED;
const VEHICLE_PALETTE=[0xf5f0dbff,0xe56447ff,0x408cc7ff,0xe4ab47ff,0xced7dbff,0x426173ff,0x9a5449ff,0xedeee6ff,0xb40830ff,0x254ac8ff,0x00a887ff,0xe35491ff,0x9225c8ff,0x262936ff,0xff7031ff,0x9cce35ff,0x0095acff,0xc69a66ff,0x676f84ff,0x4b227cff,0x156244ff,0x9ad9feff,0xffc04aff,0xf63f51ff,0x202d58ff,0xed9bc8ff,0x674434ff,0x70dfbeff,0xa6a2ebff,0x7e192bff,0xffffffff,0x749152ff];
// Stable across parking bays, trips and saves. Special vehicles keep their own paint.
const residentPaint=id=>VEHICLE_PALETTE[Math.imul(id,0x9e3779b1)>>>27];
const initialColor=(id,bay)=>VEHICLE_PALETTE[((bay*7+id)>>>0)%VEHICLE_PALETTE.length];
const EXIT_GAP=CAR_LENGTH+CAR_MIN_GAP+.35,EXIT_STAGING=1.15;
export function selectExitYield(rearAt,exitS,gap,fair){
 const stopS=exitS-gap-.12,pass=new Map();
 if(stopS<0)return null;
 let cursor=exitS;
 for(let i=0;i<16;i++){
  const rear=rearAt(cursor);
  if(!rear)return {stopS,pass};
  if(stopS-rear.s>=getBrakingDistance(rear.braking,rear.v,.35))return {stopS,pass};
  if(!fair)return null;
  pass.set(rear.slot,rear.gen);cursor=rear.s;
 }
 return null;
}
export function rearMergeSafe(rear,exitS,gap){
 return !rear||exitS-rear.s>=gap+getBrakingDistance(rear.braking,rear.v,.35);
}

// Separate identity pool for physical lots, not a second traffic engine.
// A real road slot is handed off to an actual reserved bay, then returned to the road only at a safe gap.
export function residentSpeedLimit(person,target,lane,mul){
 return person&&!person.tech?Math.min(target,lane.speedLimit*mul*(person.tourist?.75:.375)):target;
}
export function createLiveParking(intel,journeyResult=null){
 const mgr=createParkingManager(32768),lots=new Map(),trips=new Map(),departures=new Map(),claimed=new Set(),sourceBySlot=new Map(),destBySlot=new Map();
 const free=Array.from({length:mgr.resFacility.length},(_,i)=>mgr.resFacility.length-i-1),gen=new Uint32Array(mgr.resFacility.length),pendingRecycle=[];
 let rt,serial=1,issued=0,arrived=0,evicted=0,lost=0,arrivalWrong=0,arrivalChanging=0,arrivalOffset=0,arrivalFast=0,peak=0;
 const events=[],evictionReasons={},neighbors={frontOcc:-1,rearOcc:-1},barriers=new Map(),exitGrants=new Map(),exitWait=new Map();
 const key=(id,bay)=>id+':'+bay;
 const alloc=()=>{const s=free.pop();if(s===undefined)return -1;gen[s]=(gen[s]+1)>>>0;return s;};
 const recycle=s=>{if(s>=0)pendingRecycle.push(s);};
 function event(type,trip,detail={}){const p=rt.getNet().portals.get(trip.to);events.push({type,agent:trip.agent,lane:detail.laneId,expected:p?.entryLaneId,portal:trip.to,reason:detail.reason,x:p?.x,y:p?.y});if(events.length>40)events.shift();}
 function bound(id){const net=rt.getNet(),p=net.portals.get(id);return p&&p.entryLaneId>=0&&p.exitLaneId>=0?p:null;}
 function geometry(id){
  const p=bound(id),raw=rt.getNet().portals.get(id);if(!p)return {x:raw?.x||0,y:raw?.y||0,heading:0};
  const l=rt.getNet().lanes[p.entryLaneId],q=evalCurve(l.curve,p.entryS,{dx:1,dy:0});
  let dx=p.x-q.x,dy=p.y-q.y;if(Math.hypot(dx,dy)<.05){dx=-q.dy;dy=q.dx;}
  return {x:q.x,y:q.y,heading:Math.atan2(dy,dx)};
 }
 function add(spec){
  if(lots.has(spec.id))return;
  const fac=registerParkingFacility(mgr,{id:spec.id,portalId:spec.id,kind:FACILITY_KIND.SURFACE_LOT,capacity:Math.max(1,Math.min(500,spec.capacity|0)),parallelExit:daily&&!!spec.key,...geometry(spec.id)});
  if(spec.key){fac.plot=spec;fac.bays=buildBays(spec,rt.getNet());}
  lots.set(spec.id,fac);departures.set(spec.id,[]);
  fac.bayColors=new Uint32Array(fac.capacity);
  for(let i=0;i<Math.min(fac.capacity,Math.max(0,spec.parked|0));i++){const b=seedOccupiedBay(fac);if(b>=0)fac.bayColors[b]=(Number(spec.parkedColors?.[i])>>>0)||initialColor(fac.id,b);}
 }
 function releaseDest(t){if(destBySlot.get(t.destSlot)===t){cancelParkingVehicle(mgr,t.destSlot,gen[t.destSlot]);destBySlot.delete(t.destSlot);recycle(t.destSlot);}}
 // Move an arrived identity into static inventory without freeing its occupied bay.
 function detachParked(s){
  const f=lots.get(mgr.resFacility[s]),b=mgr.resBayIdx[s];
  if(f&&b>=0&&f.bayState[b]===BAY_STATE.OCCUPIED){f.bayOwnerSlot[b]=-1;f.bayOwnerToken[b]=0;}
  mgr.resFacility[s]=-1;mgr.resBayIdx[s]=-1;mgr.resToken[s]=0;mgr.resTripGen[s]=0;mgr.lotPhase[s]=LOT_CAR_PHASE.NONE;mgr.lotFacility[s]=-1;mgr.lotTripGen[s]=0;recycle(s);
 }
 function restoreBay(f,color){if(!f)return -1;const b=seedOccupiedBay(f);if(b>=0)f.bayColors[b]=color;return b;}
 function restoreColor(f,color){return restoreBay(f,color)>=0;}
 function failure(t,reason,restore=true,notify=true){
  if(!trips.has(t.agent))return;trips.delete(t.agent);releaseDest(t);t.restoredBay=-1;
  const q=departures.get(t.from);if(q){const i=q.indexOf(t);if(i>=0)q.splice(i,1);}
  if(t.state==='air')airborne.delete(t);else claimed.delete(key(t.from,t.fromBay));
  if(t.sourceSlot>=0&&sourceBySlot.get(t.sourceSlot)===t){
   const s=t.sourceSlot,fac=lots.get(t.from);sourceBySlot.delete(s);
   // Roll back departure to the original bay, never fabricate a free bay.
   cancelParkingVehicle(mgr,s,gen[s]);recycle(s);
   if(restore&&fac){t.restoredBay=restoreBay(fac,t.colorRGBA);if(t.restoredBay<0)lost++;}else if(restore)lost++;
  }else if(restore&&(t.state==='road'||t.state==='air'||t.state==='parking')){t.restoredBay=restoreBay(lots.get(t.from),t.colorRGBA);if(t.restoredBay<0)lost++;}
  else if(restore&&t.state==='queued'){const f=lots.get(t.from);if(f?.bayState[t.fromBay]===BAY_STATE.OCCUPIED&&f.bayOwnerSlot[t.fromBay]<0)t.restoredBay=t.fromBay;}
  travel.finish(t,true);evicted++;evictionReasons[reason]=(evictionReasons[reason]||0)+1;event('EVICTED',t,{reason});if(notify)journeyResult?.(t,-1,reason);
 }
 function availableBay(f){for(let b=0;b<f.capacity;b++)if(f.bayState[b]===BAY_STATE.OCCUPIED&&!claimed.has(key(f.id,b)))return b;return -1;}
 // Keep the same resident and bay across work, shopping and the trip home.
 const rests=new Map();
 let running=false,daily=false,elapsed=0,returned=0,nextStart=0,homeCursor=0;
 const dailyIssued=new Map();
 const travel=createTravelLedger(trips,()=>elapsed);
 // Trips above the road still require a real route and an exclusive destination bay.
 // No lane or road slot is allocated for them.
 const airborne=new Set();
 function takeOff(t,src,dst,path,origin=null){
  const a=origin||src.bays[t.fromBay],b=dst.bays[mgr.resBayIdx[t.destSlot]];
  const points=[{x:a.x,y:a.y,s:0}];
  const add=p=>{
   const last=points[points.length-1],ds=Math.hypot(last.x-p.x,last.y-p.y);
   if(ds>1e-6)points.push({x:p.x,y:p.y,s:last.s+ds});
  };
  if(t.resident.tech==='fly'){
   const net=rt.getNet();if(!origin)add(bound(t.from));
   for(let i=0;i<path.length-1;i++)add(net.nodes.get(net.edgeGroups[path[i]].toNodeId));
   add(bound(t.to));
  }
  add(b);
  if(!origin){src.bayState[t.fromBay]=BAY_STATE.FREE;src.occupiedCount--;src.freeCount++;src.bayColors[t.fromBay]=0;}
  travel.begin(t);t.state='air';t.air={points,start:elapsed,segment:1,flightSpeed:FLIGHT_SPEED,duration:t.resident.tech==='warp'?32:flightTime(points.at(-1).s)};
  airborne.add(t);
 }
 function airPose(t){
  const {points,start,duration}=t.air,warp=t.resident.tech==='warp';
  const fraction=Math.max(0,Math.min(1,(elapsed-start)/duration));
  const s=warp?0:Math.max(0,Math.min(1,(elapsed-start-FLIGHT_LIFT)/Math.max(1e-6,duration-2*FLIGHT_LIFT)))*points.at(-1).s;
  while(t.air.segment<points.length-1&&s>points[t.air.segment].s)t.air.segment++;
  const a=points[t.air.segment-1],b=points[t.air.segment]||a,k=(s-a.s)/(b.s-a.s||1);
  return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,angle:Math.atan2(b.y-a.y,b.x-a.x),agent:t.agent,
   colorRGBA:t.colorRGBA,facility:t.from,air:warp?'warp':'fly',fraction,...(warp?{warpTargetX:points.at(-1).x,warpTargetY:points.at(-1).y}:{}),altitude:warp?0:Math.max(0,Math.min(1,(elapsed-start)/FLIGHT_LIFT,(start+duration-elapsed)/FLIGHT_LIFT))};
 }
 function land(t){
  const f=lots.get(t.to),s=t.destSlot,b=mgr.resBayIdx[s];
  if(!f||f.bayState[b]!==BAY_STATE.RESERVED||f.bayOwnerSlot[b]!==s||mgr.resTripGen[s]!==gen[s]){
   failure(t,'reservation_lost');return;
  }
  f.bayState[b]=BAY_STATE.OCCUPIED;f.reservedCount--;f.occupiedCount++;f.bayColors[b]=t.colorRGBA;
  airborne.delete(t);trips.delete(t.agent);destBySlot.delete(s);arrived++;
  if(t.to===t.resident.home)returned++;
  else rests.set(key(t.to,b),{...t.resident,at:t.to,bay:b});
  detachParked(s);event('PARKED',t);travel.finish(t);journeyResult?.(t,b);
 }
 function dispatch(count,fromId,toId,resident=null){
  let done=0;const all=resident&&fromId&&toId?null:[...lots.values()].filter(f=>bound(f.id));
  if(all&&all.length<2)return 0;
  for(let i=0;i<count;i++){
   let src=fromId?lots.get(fromId):null,dst=toId?lots.get(toId):null;
   const warp=resident?.tech==='warp'&&!!fromId&&!!toId&&!resident.tourist;
   if(!fromId){const start=(serial*17+i*7)%all.length;for(let j=0;j<all.length;j++){const f=all[(start+j)%all.length];if(f.id!==toId&&availableBay(f)>=0){src=f;break;}}}
   if(!src||(!warp&&!bound(src.id)))break;const bay=resident?.bay??availableBay(src);if(bay<0||src.bayState[bay]!==BAY_STATE.OCCUPIED||claimed.has(key(src.id,bay)))break;
   let path;
   if(resident&&(!dst||dst.freeCount<1||(!warp&&(!bound(dst.id)||!(path=intel.route(bound(src.id),bound(dst.id),resident.agent||serial,!!resident.tourist))))))break;
   if(!toId){const start=(serial*31+i*11)%all.length;for(let j=0;j<all.length;j++){const f=all[(start+j)%all.length];if(f.id!==src.id&&f.freeCount>0){dst=f;break;}}}
   if(!dst||(!warp&&!bound(dst.id))||src.id===dst.id)break;
   if(dst.freeCount<=0){
    // Overflow is a real alternate facility with a free bay and reachable route.
    const other=all.filter(f=>f.id!==src.id&&f.id!==dst.id&&f.freeCount>0).sort((a,b)=>Math.hypot(a.x-dst.x,a.y-dst.y)-Math.hypot(b.x-dst.x,b.y-dst.y)).find(f=>intel.route(bound(src.id),bound(f.id),serial));
    if(!other)break;const old=dst.id;dst=other;event('PARKING OVERFLOW',{agent:serial,to:dst.id},{reason:'full P'+old+' → P'+dst.id});
   }
   const agent=resident?.agent||serial++,s=alloc();if(s<0)break;
   if(!reserveBay(mgr,dst.id,s,gen[s]).ok){recycle(s);break;}
   const t={agent,colorRGBA:src.bayColors[bay]||initialColor(src.id,bay),from:src.id,to:dst.id,fromBay:bay,destSlot:s,sourceSlot:-1,state:'queued'};
   rests.delete(key(src.id,bay));if(resident)t.resident={...resident,agent};
   trips.set(agent,t);destBySlot.set(s,t);
   const tech=resident?.tech;
   if(resident?.gateEntry)travel.begin(t);
   if(resident?.tourist)t.colorRGBA=TOURIST_TAXI_COLOR;
   else if(tech)t.colorRGBA=F1_COLORS[tech]||t.colorRGBA;
   else if(Number.isSafeInteger(resident?.cityId))t.colorRGBA=residentPaint(resident.cityId);
   else if(resident&&vehicleVisualKind(t.colorRGBA)===2)t.colorRGBA=initialColor(src.id,bay);
   if(tech==='fly'||tech==='warp')takeOff(t,src,dst,path);
   else{claimed.add(key(src.id,bay));departures.get(src.id).push(t);}
   issued++;done++;
  }return done;
 }
 function commuteDaily(){
  const minute=DAY_START+elapsed,day=Math.floor(minute/1440),time=minute-day*1440;
  const groups=[...lots.values()].filter(f=>f.plot&&bound(f.id)),kind=f=>CATALOG[f.plot.key].kind;
  const homes=groups.filter(f=>kind(f)==='home');
  function send(r,step,index){const options=activityTargets(step,groups,kind,r.home).filter(f=>f.id!==r.at&&f.freeCount>0);
   options.sort((a,b)=>Math.hypot(a.x-lots.get(r.at).x,a.y-lots.get(r.at).y)-Math.hypot(b.x-lots.get(r.at).x,b.y-lots.get(r.at).y));
   for(const f of options)if(dispatch(1,r.at,f.id,{...r,index,step,stage:step.kind==='work'?1:step.kind==='home'?3:2}))return true;
   return false;
  }
  let budget=24;
  for(const r of [...rests.values()]){if(!r.plan||r.until>elapsed||budget<=0)continue;if(!lots.has(r.home)||!lots.has(r.at)){rests.delete(key(r.at,r.bay));continue;}
   const steps=r.plan.steps;let index=r.index+1;
   while(index<steps.length){const step=steps[index],due=r.plan.day*1440+step.at;if(step.kind!=='home'&&minute<due){r.until=due-DAY_START;break;}
    if(send(r,step,index)){budget--;break;}
    if(step.kind==='home'){r.until=elapsed+2;break;}
    if(activityTargets(step,groups,kind,r.home).length&&minute<due+90){r.until=elapsed+5;break;}
    index++;r.index=index-1;
   }
  }
  if(!homes.length||time>=1260||budget<=0)return;
  for(let k=0;k<Math.min(homes.length,budget);k++){
   const f=homes[homeCursor++%homes.length],record=dailyIssued.get(f.id),used=record?.day===day?record.count:0;
   const limit=Math.min(f.capacity,CATALOG[f.plot.key].residents||0);if(used>=limit)continue;
   const bay=availableBay(f);if(bay<0)continue;const plan=dailyPlan(f.id,used,day);
   if(time<plan.leave)continue;
   const r={at:f.id,home:f.id,bay,plan,index:-1};let sent=false;
   for(let index=0;index<plan.steps.length-1;index++){const step=plan.steps[index];if(time<step.at)break;if(step.kind==='work'&&time>=step.until)continue;if(send(r,step,index)){sent=true;break;}}
   if(sent){dailyIssued.set(f.id,{day,count:used+1});budget--;}
  }
 }
 function commute(dt){
  elapsed+=dt;if(!running||elapsed<nextStart)return;
  nextStart=elapsed+.55;
  if(daily){commuteDaily();return;}
  const groups=[...lots.values()].filter(f=>f.plot&&bound(f.id));
  const kind=f=>CATALOG[f.plot.key].kind;
  const homes=groups.filter(f=>kind(f)==='home');
  const jobs=groups.filter(f=>['office','factory'].includes(kind(f)));
  const shops=groups.filter(f=>['shop','restaurant','mall','park','pub','casino','hotel'].includes(kind(f)));
  function send(r,targets){
   const options=targets.filter(f=>f&&f.id!==r.at&&f.freeCount>0);
   for(let j=0;j<options.length;j++)if(dispatch(1,r.at,options[(r.home+j)%options.length].id,r))return true;
   return false;
  }
  for(const r of [...rests.values()]){
   if(r.until>elapsed)continue;
   if(!lots.has(r.home)){rests.delete(key(r.at,r.bay));continue;}
   if(r.stage===1&&send({...r,stage:2},shops))continue;
   send({...r,stage:3},[lots.get(r.home)]);
  }
  if(!homes.length||!jobs.length)return;
  const f=homes[homeCursor++%homes.length];
  if([...trips.values()].some(t=>t.resident?.home===f.id)||[...rests.values()].some(r=>r.home===f.id))return;
  const bay=availableBay(f);if(bay>=0)send({at:f.id,home:f.id,bay,stage:1},jobs);
 }
 function rearState(occ){
  if(occ<0)return null;const slot=rt.pool.occVehicle[occ],soa=rt.soa;
  return {s:rt.pool.occS[occ],v:Math.max(0,soa.speed[slot]||0),braking:BASE_BRAKING*Math.max(.1,soa.speedMul[slot]||1),slot,gen:soa.tripGen[slot]};
 }
 function rearAt(lane,s){queryNeighborsAtSBucketed(rt.pool,rt.getNet().bucketTable,lane,s,neighbors);return rearState(neighbors.rearOcc);}
 function canMerge(id,slot){
  const p=bound(id),g=exitGrants.get(id);if(!p||!g||g.slot!==slot||rt.soa.freeTop<=0||rt.pool.freeTop<=0)return false;
  const {soa,pool}=rt;
  for(const [i,gen] of g.pass){
   if(!soa.active[i]||soa.tripGen[i]!==gen)continue;
   for(const occ of [soa.primaryOcc[i],soa.ghostOcc[i]])if(occ>=0&&pool.occAlive[occ]&&pool.occLane[occ]===p.exitLaneId&&pool.occS[occ]<p.exitS+EXIT_GAP)return false;
  }
  queryNeighborsAtSBucketed(pool,rt.getNet().bucketTable,p.exitLaneId,p.exitS,neighbors);
  return (neighbors.frontOcc<0||pool.occS[neighbors.frontOcc]-p.exitS>=EXIT_GAP)&&rearMergeSafe(rearState(neighbors.rearOcc),p.exitS,EXIT_GAP);
 }
 function canArrive(i,p){const t=trips.get(rt.soa.agentId[i]);if(!t)return true;const fac=lots.get(t.to);return !!fac&&mgr.resFacility[t.destSlot]===fac.id&&canStartParkingArrival(mgr,fac,mgr.resBayIdx[t.destSlot]);}
 function exitCandidate(f){
  const p=bound(f.id);if(!p)return null;
  const s=f.movingSlots.find(s=>mgr.lotPhase[s]===LOT_CAR_PHASE.AISLE_OUT||mgr.lotPhase[s]===LOT_CAR_PHASE.EXIT_QUEUE);if(s===undefined)return null;
  const ph=mgr.lotPhase[s],a=mgr.lotAisleS[s];
  return (ph===LOT_CAR_PHASE.EXIT_QUEUE||(ph===LOT_CAR_PHASE.AISLE_OUT&&a<=EXIT_STAGING+(f.parallelExit?.70:.02)))?{s,p,a,ph}:null;
 }
 function updateExitGrants(){
  const candidates=[],busyLanes=new Set();
  for(const [id,g] of exitGrants){
   const f=lots.get(id),c=f&&exitCandidate(f);
   if(!c||c.s!==g.slot||c.p.exitLaneId!==g.lane){exitGrants.delete(id);continue;}
   const committed=c.ph===LOT_CAR_PHASE.EXIT_QUEUE||c.a<EXIT_STAGING-.001;
   if(!committed&&elapsed-g.started>6){exitGrants.delete(id);const w=exitWait.get(id);if(w)w.retry=elapsed+1;continue;}
   busyLanes.add(g.lane);
  }
  for(const f of lots.values()){
   const c=exitCandidate(f);if(!c){exitWait.delete(f.id);continue;}
   let w=exitWait.get(f.id);
   if(!w||w.slot!==c.s){w={slot:c.s,since:elapsed,retry:0};exitWait.set(f.id,w);}
   if(!exitGrants.has(f.id)&&elapsed>=w.retry)candidates.push({id:f.id,c,w});
  }
  candidates.sort((a,b)=>a.w.since-b.w.since||a.id-b.id);
  for(const {id,c,w} of candidates){
   const p=c.p,lane=p.exitLaneId;if(busyLanes.has(lane)||rt.soa.freeTop<=0||rt.pool.freeTop<=0)continue;
   const fair=elapsed-w.since>=2;w.retry=elapsed+.1;
   queryNeighborsAtSBucketed(rt.pool,rt.getNet().bucketTable,lane,p.exitS,neighbors);
   const front=neighbors.frontOcc,frontClear=front<0||rt.pool.occS[front]-p.exitS>=EXIT_GAP;
   if(!frontClear&&(!fair||!(rt.soa.speed[rt.pool.occVehicle[front]]>.1)))continue;
   const plan=selectExitYield(s=>rearAt(lane,s),p.exitS,EXIT_GAP,fair);
   if(!plan)continue;
   exitGrants.set(id,{...plan,slot:c.s,lane,position:p.exitS,started:elapsed});busyLanes.add(lane);
  }
 }
 function updateBarriers(){
  barriers.clear();
  function add(l,b){if(!barriers.has(l))barriers.set(l,[]);barriers.get(l).push(b);}
  for(const f of lots.values()){
   const p=bound(f.id);if(!p)continue;
   for(const s of f.movingSlots){const ph=mgr.lotPhase[s],a=mgr.lotAisleS[s];
    if(ph===LOT_CAR_PHASE.AISLE_IN&&a<1.35)add(p.entryLaneId,{position:p.entryS,stopS:p.entryS-1.15,pass:null});
   }
   const g=exitGrants.get(f.id);if(g)add(g.lane,g);
  }
 }
 function applies(i,b,pos){return pos<b.position-.02&&(!b.pass||b.pass.get(i)!==rt.soa.tripGen[i])&&(!b.pass||pos<=b.stopS+.001);}
 function cap(i,s){
  const list=barriers.get(rt.soa.laneId[i]);if(!list)return s;const pos=rt.soa.s[i];
  for(const b of list)if(applies(i,b,pos)&&s>b.stopS)s=Math.min(s,Math.max(pos,b.stopS));
  return s;
 }
 function allowParkingLaneChange(i,target){
  const list=barriers.get(target);if(!list)return true;
  const soa=rt.soa,pos=soa.s[i],v=soa.speed[i]||0;
  const need=getBrakingDistance(BASE_BRAKING*Math.max(.1,soa.speedMul[i]||1),v,.35);
  return !list.some(b=>b.pass&&pos>=b.stopS-need-.25&&pos<=b.position+EXIT_GAP);
 }
 function remove(id){removeMany([id]);}
 function removeMany(ids,notify=true){
  const gone=new Set(ids);
  // Inventory at a shop can belong to a resident of a different building.
  // Detach a visitor only when its static bay has no active reservation.
  function takeParked(id,bay){
   const f=lots.get(id);
   if(!f||f.bayState[bay]!==BAY_STATE.OCCUPIED||f.bayOwnerSlot[bay]>=0)return false;
   f.bayState[bay]=BAY_STATE.FREE;f.bayColors[bay]=0;f.freeCount++;f.occupiedCount--;
   return true;
  }
  const returns=[],roadAgents=new Set();
  for(const t of trips.values()){
   const home=t.resident?.home??t.from;
   if(!gone.has(t.from)&&!gone.has(t.to)&&!gone.has(home))continue;
   if(t.state==='road')roadAgents.add(t.agent);
   if(t.state==='departing'){
    if(exitGrants.get(t.from)?.slot===t.sourceSlot)exitGrants.delete(t.from);
    if(exitWait.get(t.from)?.slot===t.sourceSlot)exitWait.delete(t.from);
   }
   const alreadyHome=t.state==='queued'&&t.from===home&&!gone.has(home);
   if(t.state==='queued'&&!alreadyHome)takeParked(t.from,t.fromBay);
   failure(t,'parking_demolished',false,notify);
   if(!alreadyHome&&!gone.has(home))returns.push([home,t.colorRGBA]);
  }
  if(roadAgents.size){
   const soa=rt.soa;
   for(let i=0;i<soa.highWater;i++)if(soa.active[i]&&roadAgents.has(soa.agentId[i]))
    freeVehicleSlot(soa,rt.pool,rt.getNet(),i);
  }
  for(const [k,r] of rests){
   if(!gone.has(r.home)&&!gone.has(r.at))continue;
   const color=lots.get(r.at)?.bayColors[r.bay];
   if(takeParked(r.at,r.bay)&&!gone.has(r.home))returns.push([r.home,color]);
   rests.delete(k);
  }
  // Cancel all reservations first, including those holding a returning car's home bay.
  for(const [home,color] of returns)if(!restoreColor(lots.get(home),color))lost++;
  for(const id of gone){
   const f=lots.get(id);if(!f)continue;
   exitGrants.delete(id);exitWait.delete(id);dailyIssued.delete(id);
   unregisterParkingFacility(mgr,id);lots.delete(id);departures.delete(id);
  }
  updateBarriers();
 }
 function rebase(f){if(f.plot){f.bays=buildBays(f.plot,rt.getNet());return;}const q=geometry(f.id);if(Math.hypot(q.x-f.x,q.y-f.y)<.001&&Math.abs(q.heading-f.heading)<.001)return;const d=q.heading-f.heading,cs=Math.cos(d),sn=Math.sin(d);for(const b of f.bays){const x=b.x-f.x,y=b.y-f.y;b.x=q.x+cs*x-sn*y;b.y=q.y+sn*x+cs*y;b.angle+=d;}f.x=q.x;f.y=q.y;f.heading=q.heading;}
 // Reconcile purchased upgrades with the live trip and its existing reservation.
 function syncFleet(people){
  const s=rt?.soa;if(!s)return;
  const slots=new Map();
  for(let i=0;i<s.highWater;i++)if(s.active[i]&&s.phase[i]===PHASE.DRIVING)slots.set(s.agentId[i],i);
  for(const t of trips.values()){
   const r=t.resident;if(!r||r.tourist||r.gateEntry||r.gateOut)continue;
   const tech=people.get(r.cityId)?.tech;
   if(!F1_COLORS[tech]||t.state==='air'||t.state==='parking')continue;
   const air=tech==='warp'||tech==='fly',i=slots.get(t.agent);
   if(t.state==='road'&&i==null)continue;
   if(air){
    if(t.state==='departing'){t.pendingAir=tech;continue;}
    const src=lots.get(t.from),dst=lots.get(t.to),net=rt.getNet();
    if(!src||!dst?.bays[mgr.resBayIdx[t.destSlot]]||dst.bayOwnerSlot[mgr.resBayIdx[t.destSlot]]!==t.destSlot)continue;
    let origin=null,path=[];
    if(t.state==='queued'){
     const q=departures.get(t.from),idx=q?.indexOf(t)??-1;
     if(idx<0)continue;
     if(tech==='fly'){
      const a=bound(t.from),b=bound(t.to);
      if(!a||!b||!(path=intel.route(a,b,t.agent,false)))continue;
     }
     q.splice(idx,1);claimed.delete(key(t.from,t.fromBay));
    }else if(t.state==='road'){
     const lane=net.lanes[s.laneId[i]];if(!lane?.curve)continue;
     if(tech==='fly'){
      if(!bound(t.to)||!s.groupPaths[i])continue;
      path=s.groupPaths[i].slice(s.groupPathIdx[i]);
      if(!Array.from(path).every(g=>net.nodes.has(net.edgeGroups[g]?.toNodeId)))continue;
     }
     origin=evalCurve(lane.curve,s.s[i],{dx:1,dy:0});
     freeVehicleSlot(s,rt.pool,net,i);
    }else continue;
    r.tech=tech;t.colorRGBA=F1_COLORS[tech];delete t.pendingAir;
    takeOff(t,src,dst,path,origin);
   }else{
    r.tech=tech;t.colorRGBA=F1_COLORS[tech];
    if(t.state==='road'){s.speedMul[i]=3;s.canOvertake[i]=tech==='smart'?1:0;s.colorRGBA[i]=t.colorRGBA;}
    if(t.state==='queued')lots.get(t.from).bayColors[t.fromBay]=t.colorRGBA;
   }
  }
 }
 function startDepartures(){
  for(const [id,q] of departures){const f=lots.get(id);if(!q.length)continue;
   const candidates=q.slice(0,12).map((t,i)=>({i,bay:t.fromBay,d:f.bays[t.fromBay]?.outbound?.length??Infinity}));
   if(f.parallelExit)candidates.sort((a,b)=>a.d-b.d||a.i-b.i);
   const index=candidates.find(t=>canStartParkingExit(mgr,f,t.bay))?.i??-1;if(index<0)continue;
   const t=q[index],from=bound(id),to=bound(t.to);
   if(!from||!to||!intel.route(from,to,t.agent,!!t.resident?.tourist)){failure(t,'no_route');continue;}
   const s=alloc();if(s<0)continue;
   if(!claimOccupiedBay(mgr,id,t.fromBay,s,gen[s])||!requestParkingExit(mgr,id,s)){cancelParkingVehicle(mgr,s,gen[s]);recycle(s);failure(t,'source_bay_invalid');continue;}
   q.splice(index,1);t.sourceSlot=s;t.state='departing';travel.begin(t);sourceBySlot.set(s,t);event('LEAVING BAY',t);
  }
 }
 const failed=[],pendingLift=new Map();
 const plugin={
  onNetworkRebuilt(net,old,r){rt=r;
   for(const t of trips.values()){
    const leaving=t.state==='queued'||t.state==='departing';
    if((leaving||t.state==='parking')&&(!bound(t.to)||(leaving&&!bound(t.from))))failure(t,'portal_disconnected');
   }
   for(const f of lots.values())if(bound(f.id)){
    if(f.plot)f.plot={...f.plot,edge:bound(f.id).access?.edge??f.plot.edge};
    rebase(f);
   }
   exitGrants.clear();exitWait.clear();barriers.clear();const prev=r.hooks.limitSpeed,prevLane=r.hooks.allowLaneChange;r.hooks.allowLaneChange=(i,target,now)=>allowParkingLaneChange(i,target)&&(!prevLane||prevLane(i,target,now));r.hooks.canApproachArrival=canArrive;r.hooks.canArrive=canArrive;r.hooks.smoothPortalApproach=()=>daily;r.hooks.anticipateArrival=id=>!departures.get(id)?.length&&!(lots.get(id)&&exitCandidate(lots.get(id)));r.hooks.limitPosition=cap;r.hooks.limitSpeed=(i,v,dt)=>{let z=prev?prev(i,v,dt):v;
    const person=trips.get(r.soa.agentId[i])?.resident;
    if(person&&!person.tech)z=residentSpeedLimit(person,z,r.getNet().lanes[r.soa.laneId[i]],r.soa.speedMul[i]);
    const list=barriers.get(r.soa.laneId[i]);if(list)for(const b of list){const pos=r.soa.s[i];if(applies(i,b,pos))z=Math.min(z,getMaxBrakingSpeed(BASE_BRAKING*Math.max(.1,r.soa.speedMul[i]||1),Math.max(0,b.stopS-pos),0,dt+.25));}return z;};},
  onPreStep(dt,frame,now,r,motionDt=dt){
   rt=r;
   if(pendingLift.size){syncFleet(pendingLift);pendingLift.clear();}
   commute(dt);if(airborne.size)for(const t of airborne)if(elapsed>=t.air.start+t.air.duration)land(t);startDepartures();updateExitGrants();updateBarriers();
   stepParkingMicroSim(mgr,motionDt,{
    getTripGen:s=>gen[s],canApproachExit:(s,id)=>canMerge(id,s),
    tryReenterRoad:(s,id)=>{
     const t=sourceBySlot.get(s);if(!t)return true;if(!canMerge(id,s))return false;
     const from=bound(id),to=bound(t.to),path=from&&to?intel.route(from,to,t.agent,!!t.resident?.tourist):null;if(!path){failed.push(t);return false;}
     const tech=t.resident?.tech;
     const road=r.spawnTrip({agentId:t.agent,fromPortalId:id,toPortalId:t.to,groupPath:path,colorRGBA:t.colorRGBA,
      speedMul:tech==='speed'||tech==='smart'?3:1,canOvertake:tech!=='speed'});
     if(road<0)return false;
     if(!tryExitPortal(r.soa,r.pool,r.getNet(),road)){freeVehicleSlot(r.soa,r.pool,r.getNet(),road);return false;}
     if(daily){const p=bound(id);queryNeighborsAtSBucketed(r.pool,r.getNet().bucketTable,p.exitLaneId,p.exitS+.001,neighbors);const front=neighbors.frontOcc;const gap=front<0?Infinity:r.pool.occS[front]-p.exitS-CAR_LENGTH-CAR_MIN_GAP;
      r.soa.speed[road]=Math.min(1.1,Math.max(0,mgr.lotSpeed[s]),getMaxBrakingSpeed(BASE_BRAKING,gap,front<0?0:r.soa.speed[r.pool.occVehicle[front]],.35));}
     exitGrants.delete(id);exitWait.delete(id);sourceBySlot.delete(s);claimed.delete(key(id,t.fromBay));t.sourceSlot=-1;t.state='road';if(t.pendingAir)pendingLift.set(t.resident.cityId,{tech:t.pendingAir});recycle(s);event('ROAD MERGE',t);return true;
    },
    onParked:(s,id,b)=>{const t=destBySlot.get(s);if(t){trips.delete(t.agent);destBySlot.delete(s);arrived++;lots.get(id).bayColors[b]=t.colorRGBA;
      if(t.resident){
       if(t.to===t.resident.home)returned++;
       else {const r=t.resident,step=r.step;const until=r.plan&&step?Math.max(elapsed+(step.stay||1),step.until!=null?r.plan.day*1440+step.until-DAY_START:0):elapsed+(r.stage===1?7:4);rests.set(key(id,b),{...r,at:id,bay:b,until});}
      }
      event('PARKED',t,{reason:'bay '+(b+1)});travel.finish(t);journeyResult?.(t,b);}detachParked(s);},
    onQueueTimeoutReroute:s=>{const t=destBySlot.get(s);if(t)failed.push(t);}
   });
   for(const t of failed.splice(0))failure(t,'parking_exit_or_queue_failed');
   while(pendingRecycle.length)free.push(pendingRecycle.pop());updateBarriers();
  },
  onVehicleArrived(info){
   const t=trips.get(info.agentId);if(!t)return;const p=bound(t.to),f=lots.get(t.to);
   const wrong=!p||info.laneId!==p.entryLaneId,offset=p&&Math.abs(info.s-p.entryS)>.5;if(wrong)arrivalWrong++;if(offset)arrivalOffset++;if(info.changingLane)arrivalChanging++;if(info.speed>1.5)arrivalFast++;
   if(wrong||offset||!f){failure(t,'wrong_portal');return;}
   const l=rt.getNet().lanes[info.laneId],q=evalCurve(l.curve,info.s,{dx:1,dy:0});
   const result=requestParkingAdmission(mgr,f.id,t.destSlot,gen[t.destSlot],q.x,q.y,Math.atan2(q.dy,q.dx));
   if(result.action!=='admitted'){failure(t,'parking_admission_failed');return;}
   t.state='parking';event('CURB ARRIVAL',t,info);updateBarriers();
  },
  onVehicleEvicted(info){const t=trips.get(info.agentId);if(t)failure(t,info.reason||'unknown');}
 };
 function moving(){const out=[];if(airborne.size)for(const t of airborne)out.push(airPose(t));for(const f of lots.values())for(const s of f.movingSlots){const p={};if(sampleLotVehiclePose(mgr,s,p)){const t=sourceBySlot.get(s)||destBySlot.get(s);out.push({...p,slot:s,agent:t?.agent,colorRGBA:t?.colorRGBA||initialColor(f.id,mgr.resBayIdx[s]),facility:f.id,phase:mgr.lotPhase[s],bay:mgr.resBayIdx[s]});}}return out;}
 function snapshot(msg,cache=null){
  // Delta is only a transport optimization. Full snapshots remain available for tests.
  const changed=[],removed=[];
  if(cache)for(const id of cache.keys())if(!lots.has(id)){cache.delete(id);removed.push(id);}
  function lotView(f,unchanged){
   const connected=!!bound(f.id),queued=departures.get(f.id)?.length||0,movingBays=f.movingSlots.map(s=>mgr.resBayIdx[s]),movingBay=movingBays[0]??-1,movingKey=movingBays.join(',');
   const old=cache?.get(f.id);
   if(old&&old.parked===f.occupiedCount&&old.reserved===f.reservedCount&&old.free===f.freeCount&&old.queued===queued&&old.connected===connected&&old._movingKey===movingKey&&old.x===f.x&&old.y===f.y&&old.heading===f.heading&&old._bays===f.bays&&unchanged)return;
   const view={id:f.id,capacity:f.capacity,parked:f.occupiedCount,reserved:f.reservedCount,free:f.freeCount,queued,connected,x:f.x,y:f.y,heading:f.heading,aisleLength:f.aisleLength,bays:f.plot?undefined:f.bays,states:Array.from(f.bayState),colors:Array.from(f.bayColors),movingBay,movingBays};
   changed.push(view);if(cache)cache.set(f.id,{...view,_bays:f.bays,_movingKey:movingKey});
  }
  peak=Math.max(peak,msg.count||0);
  // Every trip waiting off-road is in exactly one departure queue or
  // holds a source parking slot. Both are maintained by merge/cancellation.
  let parked=0,reserved=0,invalidLots=0,waiting=sourceBySlot.size;
  // Keep the full accounting check. Compare deltas during the same bay scan.
  for(const f of lots.values()){
   parked+=f.occupiedCount;reserved+=f.reservedCount;
   waiting+=departures.get(f.id)?.length||0;
   const old=cache?.get(f.id);
   let unchanged=!!old&&old.states.length===f.bayState.length;
   let a=0,b=0,c=0;
   for(let i=0;i<f.bayState.length;i++){
    const state=f.bayState[i];
    if(state===0)a++;else if(state===1)b++;else if(state===2)c++;
    if(unchanged&&(old.states[i]!==state||old.colors[i]!==f.bayColors[i]))unchanged=false;
   }
   if(a!==f.freeCount||b!==f.reservedCount||c!==f.occupiedCount||a+b+c!==f.capacity)invalidLots++;
   lotView(f,unchanged);
  }
  return {running,returned,issued,arrived,evicted,lost,parked,peak,arrivalWrong,arrivalChanging,arrivalOffset,arrivalFast,evictionReasons,events:events.slice(-12),lots:changed,lotsDelta:!!cache,removedLots:removed,lotCars:moving(),accounting:{activeTrips:trips.size,reserved,invalidLots},waiting:waiting+Math.max(0,(msg.active||0)-(msg.count||0))};
 }
 // Store this as one structured clone so queues, facilities and slot maps share trip identities.
 function capture(){
  return {mgr,lots,trips,departures,claimed,sourceBySlot,destBySlot,free,gen,pendingRecycle,
   serial,issued,arrived,evicted,lost,arrivalWrong,arrivalChanging,arrivalOffset,arrivalFast,peak,
   events,evictionReasons,barriers,exitGrants,exitWait,rests,running,daily,elapsed,returned,nextStart,homeCursor,dailyIssued,...travel.capture()};
 }
 function restore(s){
  Object.assign(mgr,s.mgr);
  for(const [target,source] of [[lots,s.lots],[trips,s.trips],[departures,s.departures],
    [sourceBySlot,s.sourceBySlot],[destBySlot,s.destBySlot],[rests,s.rests],
    [dailyIssued,s.dailyIssued],[barriers,s.barriers],[exitGrants,s.exitGrants],[exitWait,s.exitWait]]){
   target.clear();
   for(const [k,v] of source)target.set(k,v);
  }
  airborne.clear();for(const t of trips.values())if(t.state==='air')airborne.add(t);
  claimed.clear();for(const k of s.claimed)claimed.add(k);
  for(const [target,source] of [[free,s.free],[pendingRecycle,s.pendingRecycle],[events,s.events]]){
   target.length=0;for(const v of source)target.push(v);
  }
  gen.set(s.gen);Object.assign(evictionReasons,s.evictionReasons);
  ({serial,issued,arrived,evicted,lost,arrivalWrong,arrivalChanging,arrivalOffset,arrivalFast,peak,
   running,daily,elapsed,returned,nextStart,homeCursor}=s);
  for(const t of airborne){
   const a=t.air;
   if(t.resident?.tech!=='fly'||!a||a.flightSpeed===FLIGHT_SPEED)continue;
   const progress=(elapsed-a.start)/a.duration;
   a.duration=flightTime(a.points.at(-1).s);a.start=elapsed-progress*a.duration;a.flightSpeed=FLIGHT_SPEED;
  }
  travel.restore(s);
 }
 function paintBay(id,bay,tech,cityId){
  const f=lots.get(id);if(!f||f.bayState[bay]!==BAY_STATE.OCCUPIED||claimed.has(key(id,bay)))return;
  if(F1_COLORS[tech])f.bayColors[bay]=F1_COLORS[tech];
  else if(Number.isSafeInteger(cityId))f.bayColors[bay]=residentPaint(cityId);
  else if(!f.bayColors[bay]||vehicleVisualKind(f.bayColors[bay])===2)f.bayColors[bay]=initialColor(id,bay);
 }
 function roadPath(a,b){
  const from=bound(a),to=bound(b);
  if(!from||!to)return null;
  const path=intel.route(from,to,1);
  if(!path)return null;
  const net=rt.getNet(),lanes=[];
  let lane=net.lanes[from.exitLaneId];
  for(let i=1;i<path.length;i++){
   const next=path[i];
   if(!lane.outgoingByTargetGroup.has(next)){
    const id=net.edgeGroups[path[i-1]].lanes.find(id=>net.lanes[id].outgoingByTargetGroup.has(next));
    if(id==null)return null;
    lane=net.lanes[id];
   }
   const turn=net.lanes[lane.outgoingByTargetGroup.get(next)];
   lanes.push(lane,turn);
   lane=net.lanes[turn.nextLaneId];
  }
  lanes.push(lane);
  return {lanes,from:from.exitS,to:to.entryS,length:Math.max(.1,lanes.slice(0,-1).reduce((s,l)=>s+l.length,0)+to.entryS-from.exitS)};
 }
 function relocate(id){
  const f=lots.get(id);
  Object.assign(f,geometry(id));
  exitGrants.delete(id);exitWait.delete(id);
  updateBarriers();
  for(const t of airborne){
   if(t.to!==id||t.resident.tech!=='fly')continue;
   const pos=airPose(t),bay=f.bays[mgr.resBayIdx[t.destSlot]];
   const d=Math.max(.001,Math.hypot(bay.x-pos.x,bay.y-pos.y));
   t.air={points:[{x:pos.x,y:pos.y,s:0},{x:bay.x,y:bay.y,s:d}],
    start:elapsed-FLIGHT_LIFT*pos.altitude,segment:1,flightSpeed:FLIGHT_SPEED,duration:flightTime(d)};
  }
 }
 return {syncFleet,relocate,roadPath,capture,restore,paintBay,travelReport:travel.report,setTravelOffset:travel.setOffset,setElapsed:v=>{elapsed=Math.max(0,Number(v)||0);nextStart=elapsed;},setCommute:(v,mode=false)=>{running=!!v;daily=!!mode;for(const f of lots.values())f.parallelExit=daily&&!!f.plot;},rests,mgr,lots,trips,plugin,add,remove,removeMany,dispatch,snapshot,moving};
}

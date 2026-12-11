import {FACILITY_KIND,BAY_STATE,LOT_CAR_PHASE,createParkingManager,registerParkingFacility,unregisterParkingFacility,seedOccupiedBay,claimOccupiedBay,reserveBay,requestParkingExit,requestParkingAdmission,cancelParkingVehicle,stepParkingMicroSim,sampleLotVehiclePose} from './parking-sim.js';
import {evalCurve} from './math-curves.js';
import {queryNeighborsAtSBucketed} from './perf-index.js';
import {CAR_LENGTH,CAR_MIN_GAP,BASE_BRAKING,getMaxBrakingSpeed,tryExitPortal,freeVehicleSlot,PHASE} from './traffic-kernel.js';

// Separate identity pool for physical lots, not a second traffic engine.
// A real road slot is handed off to an actual reserved bay, then returned to the road only at a safe gap.
export function createLiveParking(intel){
 const mgr=createParkingManager(32768),lots=new Map(),trips=new Map(),departures=new Map(),claimed=new Set(),sourceBySlot=new Map(),destBySlot=new Map();
 const free=Array.from({length:mgr.resFacility.length},(_,i)=>mgr.resFacility.length-i-1),gen=new Uint32Array(mgr.resFacility.length),pendingRecycle=[];
 let rt,serial=1,issued=0,arrived=0,evicted=0,lost=0,arrivalWrong=0,arrivalChanging=0,arrivalOffset=0,arrivalFast=0,peak=0;
 const events=[],evictionReasons={},neighbors={frontOcc:-1,rearOcc:-1},barriers=new Map();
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
  const fac=registerParkingFacility(mgr,{id:spec.id,portalId:spec.id,kind:FACILITY_KIND.SURFACE_LOT,capacity:Math.max(1,Math.min(500,spec.capacity|0)),...geometry(spec.id)});
  lots.set(spec.id,fac);departures.set(spec.id,[]);
  for(let i=0;i<Math.min(fac.capacity,Math.max(0,spec.parked|0));i++)seedOccupiedBay(fac);
 }
 function releaseDest(t){if(destBySlot.get(t.destSlot)===t){cancelParkingVehicle(mgr,t.destSlot,gen[t.destSlot]);destBySlot.delete(t.destSlot);recycle(t.destSlot);}}
 // Move an arrived identity into static inventory without freeing its occupied bay.
 function detachParked(s){
  const f=lots.get(mgr.resFacility[s]),b=mgr.resBayIdx[s];
  if(f&&b>=0&&f.bayState[b]===BAY_STATE.OCCUPIED){f.bayOwnerSlot[b]=-1;f.bayOwnerToken[b]=0;}
  mgr.resFacility[s]=-1;mgr.resBayIdx[s]=-1;mgr.resToken[s]=0;mgr.resTripGen[s]=0;mgr.lotPhase[s]=LOT_CAR_PHASE.NONE;mgr.lotFacility[s]=-1;mgr.lotTripGen[s]=0;recycle(s);
 }
 function failure(t,reason,restore=true){
  if(!trips.has(t.agent))return;trips.delete(t.agent);releaseDest(t);
  const q=departures.get(t.from);if(q){const i=q.indexOf(t);if(i>=0)q.splice(i,1);}
  claimed.delete(key(t.from,t.fromBay));
  if(t.sourceSlot>=0&&sourceBySlot.get(t.sourceSlot)===t){
   const s=t.sourceSlot,fac=lots.get(t.from);sourceBySlot.delete(s);
   // Roll back departure to the original bay, never fabricate a free bay.
   cancelParkingVehicle(mgr,s,gen[s]);recycle(s);
   if(restore&&fac){if(seedOccupiedBay(fac)<0)lost++;}else if(restore)lost++;
  }else if(restore&&t.state==='road'){const fac=lots.get(t.from);if(!fac||seedOccupiedBay(fac)<0)lost++;}
  else if(restore&&t.state==='parking'){const fac=lots.get(t.from);if(!fac||seedOccupiedBay(fac)<0)lost++;}
  evicted++;evictionReasons[reason]=(evictionReasons[reason]||0)+1;event('EVICTED',t,{reason});
 }
 function availableBay(f){for(let b=0;b<f.capacity;b++)if(f.bayState[b]===BAY_STATE.OCCUPIED&&!claimed.has(key(f.id,b)))return b;return -1;}
 function dispatch(count,fromId,toId){
  let done=0;const all=[...lots.values()].filter(f=>bound(f.id));
  if(all.length<2)return 0;
  for(let i=0;i<count;i++){
   let src=fromId?lots.get(fromId):null,dst=toId?lots.get(toId):null;
   if(!fromId){const start=(serial*17+i*7)%all.length;for(let j=0;j<all.length;j++){const f=all[(start+j)%all.length];if(f.id!==toId&&availableBay(f)>=0){src=f;break;}}}
   if(!src||!bound(src.id))break;const bay=availableBay(src);if(bay<0)break;
   if(!toId){const start=(serial*31+i*11)%all.length;for(let j=0;j<all.length;j++){const f=all[(start+j)%all.length];if(f.id!==src.id&&f.freeCount>0){dst=f;break;}}}
   if(!dst||!bound(dst.id)||src.id===dst.id)break;
   if(dst.freeCount<=0){
    // Overflow is a real alternate facility with a free bay and reachable route.
    const other=all.filter(f=>f.id!==src.id&&f.id!==dst.id&&f.freeCount>0).sort((a,b)=>Math.hypot(a.x-dst.x,a.y-dst.y)-Math.hypot(b.x-dst.x,b.y-dst.y)).find(f=>intel.route(bound(src.id),bound(f.id),serial));
    if(!other)break;const old=dst.id;dst=other;event('PARKING OVERFLOW',{agent:serial,to:dst.id},{reason:'full P'+old+' → P'+dst.id});
   }
   const agent=serial++,s=alloc();if(s<0)break;
   if(!reserveBay(mgr,dst.id,s,gen[s]).ok){recycle(s);break;}
   const t={agent,from:src.id,to:dst.id,fromBay:bay,destSlot:s,sourceSlot:-1,state:'queued'};
   trips.set(agent,t);destBySlot.set(s,t);claimed.add(key(src.id,bay));departures.get(src.id).push(t);issued++;done++;
  }return done;
 }
 function canMerge(id){
  const p=bound(id);if(!p||rt.soa.freeTop<=0)return false;
  queryNeighborsAtSBucketed(rt.pool,rt.getNet().bucketTable,p.exitLaneId,p.exitS,neighbors);
  const gap=CAR_LENGTH+CAR_MIN_GAP+.35;
  return (neighbors.frontOcc<0||rt.pool.occS[neighbors.frontOcc]-p.exitS>=gap)&&(neighbors.rearOcc<0||p.exitS-rt.pool.occS[neighbors.rearOcc]>=gap);
 }
 function canArrive(i,p){const t=trips.get(rt.soa.agentId[i]);if(!t)return true;const fac=lots.get(t.to);return !!fac&&fac.movingSlot<0&&mgr.resFacility[t.destSlot]===fac.id;}
 function updateBarriers(){
  barriers.clear();for(const f of lots.values()){const s=f.movingSlot,p=bound(f.id);if(s<0||!p)continue;const ph=mgr.lotPhase[s],a=mgr.lotAisleS[s];if((ph===LOT_CAR_PHASE.AISLE_IN&&a<1.35)||(ph===LOT_CAR_PHASE.AISLE_OUT&&a<2.0)||ph===LOT_CAR_PHASE.EXIT_QUEUE){
   const l=p.entryLaneId;if(!barriers.has(l))barriers.set(l,[]);barriers.get(l).push(p.entryS);
  }}
 }
 function cap(i,s){const list=barriers.get(rt.soa.laneId[i]);if(!list)return s;const pos=rt.soa.s[i];for(const stop of list)if(pos<stop-.02&&s>stop-1.15)s=Math.min(s,Math.max(pos,stop-1.15));return s;}
 function remove(id){
  const f=lots.get(id);if(!f)return;
  for(const t of [...trips.values()])if(t.from===id&&t.state==='queued'||t.from===id&&t.state==='departing'||t.to===id){
   if(t.state==='road'){const soa=rt.soa;for(let i=0;i<soa.highWater;i++)if(soa.active[i]&&soa.agentId[i]===t.agent){freeVehicleSlot(soa,rt.pool,rt.getNet(),i);break;}}
   failure(t,'parking_demolished',t.from!==id);
  }
  lost+=f.occupiedCount;unregisterParkingFacility(mgr,id);lots.delete(id);departures.delete(id);
 }
 function rebase(f){const q=geometry(f.id);if(Math.hypot(q.x-f.x,q.y-f.y)<.001&&Math.abs(q.heading-f.heading)<.001)return;const d=q.heading-f.heading,cs=Math.cos(d),sn=Math.sin(d);for(const b of f.bays){const x=b.x-f.x,y=b.y-f.y;b.x=q.x+cs*x-sn*y;b.y=q.y+sn*x+cs*y;b.angle+=d;}f.x=q.x;f.y=q.y;f.heading=q.heading;}
 function startDepartures(){
  for(const [id,q] of departures){const f=lots.get(id);if(!q.length||f.movingSlot>=0)continue;const t=q[0],from=bound(id),to=bound(t.to);
   if(!from||!to||!intel.route(from,to,t.agent)){failure(t,'no_route');continue;}
   const s=alloc();if(s<0)continue;
   if(!claimOccupiedBay(mgr,id,t.fromBay,s,gen[s])||!requestParkingExit(mgr,id,s)){cancelParkingVehicle(mgr,s,gen[s]);recycle(s);failure(t,'source_bay_invalid');continue;}
   q.shift();t.sourceSlot=s;t.state='departing';sourceBySlot.set(s,t);event('LEAVING BAY',t);
  }
 }
 const failed=[];
 const plugin={
  onNetworkRebuilt(net,old,r){rt=r;for(const f of lots.values())if(bound(f.id))rebase(f);const prev=r.hooks.limitSpeed;r.hooks.canArrive=canArrive;r.hooks.limitPosition=cap;r.hooks.limitSpeed=(i,v,dt)=>{let z=prev?prev(i,v,dt):v;const list=barriers.get(r.soa.laneId[i]);if(list)for(const stop of list){const d=stop-1.15-r.soa.s[i];if(stop>r.soa.s[i]+.02)z=Math.min(z,getMaxBrakingSpeed(BASE_BRAKING,Math.max(0,d),0,dt+.25));}return z;};},
  onPreStep(dt,frame,now,r){
   rt=r;for(const t of [...trips.values()])if((t.state==='queued'||t.state==='departing'||t.state==='parking')&&(!bound(t.to)||((t.state==='queued'||t.state==='departing')&&!bound(t.from))))failure(t,'portal_disconnected');
   startDepartures();updateBarriers();
   stepParkingMicroSim(mgr,dt,{
    getTripGen:s=>gen[s],canApproachExit:(s,id)=>canMerge(id),
    tryReenterRoad:(s,id)=>{
     const t=sourceBySlot.get(s);if(!t)return true;if(!canMerge(id))return false;
     const from=bound(id),to=bound(t.to),path=from&&to?intel.route(from,to,t.agent):null;if(!path){failed.push(t);return false;}
     const road=r.spawnTrip({agentId:t.agent,fromPortalId:id,toPortalId:t.to,groupPath:path});
     if(road<0)return false;
     if(!tryExitPortal(r.soa,r.pool,r.getNet(),road)){freeVehicleSlot(r.soa,r.pool,r.getNet(),road);return false;}
     sourceBySlot.delete(s);claimed.delete(key(id,t.fromBay));t.sourceSlot=-1;t.state='road';recycle(s);event('ROAD MERGE',t);return true;
    },
    onParked:(s,id,b)=>{const t=destBySlot.get(s);if(t){trips.delete(t.agent);destBySlot.delete(s);arrived++;event('PARKED',t,{reason:'bay '+(b+1)});}detachParked(s);},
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
 function moving(){const out=[];for(const f of lots.values()){const s=f.movingSlot;if(s<0)continue;const p={};if(sampleLotVehiclePose(mgr,s,p)){const t=sourceBySlot.get(s)||destBySlot.get(s);out.push({...p,slot:s,agent:t?.agent,facility:f.id,phase:mgr.lotPhase[s],bay:mgr.resBayIdx[s]});}}return out;}
 function snapshot(msg){
  peak=Math.max(peak,msg.count||0);const fs=[...lots.values()];const parked=fs.reduce((n,f)=>n+f.occupiedCount,0),reserved=fs.reduce((n,f)=>n+f.reservedCount,0);
  let invalidLots=0;for(const f of fs){let a=0,b=0,c=0;for(const state of f.bayState){if(state===0)a++;else if(state===1)b++;else if(state===2)c++;}if(a!==f.freeCount||b!==f.reservedCount||c!==f.occupiedCount||a+b+c!==f.capacity)invalidLots++;}
  return {issued,arrived,evicted,lost,parked,peak,arrivalWrong,arrivalChanging,arrivalOffset,arrivalFast,evictionReasons,events:events.slice(-12),lots:fs.map(f=>({id:f.id,capacity:f.capacity,parked:f.occupiedCount,reserved:f.reservedCount,free:f.freeCount,queued:departures.get(f.id)?.length||0,connected:!!bound(f.id),x:f.x,y:f.y,heading:f.heading,aisleLength:f.aisleLength,bays:f.bays,states:Array.from(f.bayState),movingBay:f.movingSlot>=0?mgr.resBayIdx[f.movingSlot]:-1})),lotCars:moving(),accounting:{activeTrips:trips.size,reserved,invalidLots},waiting:[...trips.values()].filter(t=>t.state==='queued'||t.state==='departing').length+Math.max(0,(msg.active||0)-(msg.count||0))};
 }
 return {mgr,lots,trips,plugin,add,remove,dispatch,snapshot,moving};
}

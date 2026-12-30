import {lotPortal} from './lot-access.js?v=r44.44-joins';
import {bindDriveways,bindPortalsToCurbLanes,LANE_KIND} from '../core/road-network.js?v=r44.44-joins';
import {buildBays} from '../core/plots.js?v=r44.26';
import {LOT_CAR_PHASE} from '../core/parking-sim.js?v=r44.19';
import {findEdgeGroupRoute} from '../core/pathfinder.js?v=r44.19';
import {freeVehicleSlot,PATH_STATE} from '../core/traffic-kernel.js?v=r44.27';

// Plan on portal copies. Do not mutate the incoming snapshot until the
// backup transaction commits. Road geometry and occupancy indices stay intact.
export async function repairFrontages(save,backup){
 const {net}=save.traffic,parking=save.parking,mgr=parking.mgr;
 const changes=new Map(),entries=new Set();
 for(const lot of save.map.lots){
  const old=net.portals.get(lot.id);
  if(!old||lot.labGates||old.access?.queueVersion===2)continue;
  const p={...old,access:lotPortal(lot).access};
  if(!bindDriveways(net,p))continue;
  const entry=p.entryLaneId!==old.entryLaneId||Math.abs(p.entryS-old.entryS)>1e-5;
  const queued=parking.lots.get(lot.id).movingSlots.filter(k=>mgr.lotPhase[k]===LOT_CAR_PHASE.AISLE_OUT&&mgr.lotAisleS[k]<6);
  const compressed=queued.some((k,i)=>i>0&&mgr.lotAisleS[k]-mgr.lotAisleS[queued[i-1]]<.79);
  if(!compressed&&!entry&&p.exitLaneId===old.exitLaneId&&Math.abs(p.exitS-old.exitS)<1e-5)continue;
  if(entry)entries.add(lot.id);
  changes.set(lot.id,{lot,p});
 }
 if(!changes.size)return {changes,entries};
 await backup(save);
 for(const [id,{lot,p}] of changes){
  p.access.queueVersion=2;
  net.portals.set(id,p);
  const f=parking.lots.get(id),next=buildBays(lot,net);
  resizeAisles(mgr,f,next);
  parking.exitGrants.delete(id);
  parking.exitWait.delete(id);
 }
 // Derived again by live-parking before movement.
 parking.barriers.clear();
 return {changes,entries};
}

// Run after management installs its normal failed-trip/return-to-bay hook.
export function repairRoutes(core,entries){
 if(!entries.size)return;
 const {soa,pool,hooks}=core,net=core.getNet();
 for(let i=0;i<soa.highWater;i++){
  if(!soa.active[i]||!entries.has(soa.toPortalId[i]))continue;
  const p=net.portals.get(soa.toPortalId[i]),lane=net.lanes[soa.laneId[i]];
  const edge=lane.kind===LANE_KIND.EDGE,start=edge?lane.groupId:lane.toGroupId;
  const loop=edge&&start===p.entryGroupId&&soa.s[i]>p.entryS+.05;
  if(!loop&&soa.groupPaths[i]?.at(-1)===p.entryGroupId)continue;
  const path=findEdgeGroupRoute(net,start,p.entryGroupId,undefined,loop);
  if(!path){
   const info={slot:i,agentId:soa.agentId[i],reason:'no_route_after_edit'};
   freeVehicleSlot(soa,pool,net,i);
   hooks.onVehicleEvicted(info);
   continue;
  }
  soa.groupPaths[i]=path;
  soa.groupPathIdx[i]=edge?0:-1;
  soa.pathState[i]=PATH_STATE.READY;
  soa.waitSeconds[i]=0;
 }
}

function resizeAisles(mgr,f,next){
  let tail=-1;
  for(const slot of f.movingSlots){
   const phase=mgr.lotPhase[slot],b=mgr.resBayIdx[slot];
   if(phase===LOT_CAR_PHASE.EXIT_QUEUE)tail=0;
   const dir=phase===LOT_CAR_PHASE.AISLE_IN?'inbound':phase===LOT_CAR_PHASE.AISLE_OUT?'outbound':null;
   if(!dir)continue;
   const length=f.bays[b][dir].length;
   const span=next[b][dir].length;
   let distance=Math.min(1,mgr.lotAisleS[slot]/Math.max(.001,length))*span;
   // Outbound distances count back from a common merge. A shorter
   // driveway must not compress followers into the preceding car.
   if(dir==='outbound'&&distance<6){
    distance=Math.min(span,Math.max(distance,tail+.86));
    tail=distance;
    mgr.lotSpeed[slot]=0;
   }
   mgr.lotAisleS[slot]=distance;
  }
  f.bays=next;
}

// A relocation changes one portal only. Keep the lane graph, occupied
// slots, reservations and all unrelated vehicle positions intact.
export function relocateLot(core,parking,lot){
 const net=core.getNet(),f=parking.lots.get(lot.id),op=lotPortal(lot);
 const p={...net.portals.get(lot.id),x:op.x,y:op.y,access:op.access};
 const preview={...net,portals:new Map([[lot.id,p]])};
 bindPortalsToCurbLanes(preview);
 if(p.entryLaneId<0||p.exitLaneId<0)return false;
 const bays=buildBays(lot,preview);
 if(bays.length!==f.bays.length)return false;
 core.captureTraffic();
 net.portals.set(lot.id,p);
 f.plot={...lot};
 resizeAisles(parking.mgr,f,bays);
 parking.relocate(lot.id);
 repairRoutes(core,new Set([lot.id]));
 return true;
}

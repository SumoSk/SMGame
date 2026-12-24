import {lotPortal} from './lot-access.js?v=r44.19';
import {bindDriveways,LANE_KIND} from '../core/road-network.js?v=r44.19';
import {buildBays} from '../core/plots.js?v=r44.19';
import {LOT_CAR_PHASE} from '../core/parking-sim.js?v=r44.19';
import {findEdgeGroupRoute} from '../core/pathfinder.js?v=r44.19';
import {freeVehicleSlot,PATH_STATE} from '../core/traffic-kernel.js?v=r44.19';

// Plan on portal copies. Do not mutate the incoming snapshot until the
// backup transaction commits. Road geometry and occupancy indices stay intact.
export async function repairFrontages(save,backup){
 const {net}=save.traffic,parking=save.parking,mgr=parking.mgr;
 const changes=new Map(),entries=new Set();
 for(const lot of save.map.lots){
  const old=net.portals.get(lot.id);
  if(!old||lot.labGates||old.access?.physical)continue;
  const p={...old,access:lotPortal(lot).access};
  if(!bindDriveways(net,p))continue;
  const entry=p.entryLaneId!==old.entryLaneId||Math.abs(p.entryS-old.entryS)>1e-5;
  if(!entry&&p.exitLaneId===old.exitLaneId&&Math.abs(p.exitS-old.exitS)<1e-5)continue;
  if(entry)entries.add(lot.id);
  changes.set(lot.id,{lot,p});
 }
 if(!changes.size)return {changes,entries};
 await backup(save);
 for(const [id,{lot,p}] of changes){
  net.portals.set(id,p);
  const f=parking.lots.get(id),next=buildBays(lot,net);
  for(const slot of f.movingSlots){
   const phase=mgr.lotPhase[slot],b=mgr.resBayIdx[slot];
   const dir=phase===LOT_CAR_PHASE.AISLE_IN?'inbound':phase===LOT_CAR_PHASE.AISLE_OUT?'outbound':null;
   if(!dir)continue;
   const length=f.bays[b][dir].length;
   mgr.lotAisleS[slot]=Math.min(1,mgr.lotAisleS[slot]/Math.max(.001,length))*next[b][dir].length;
  }
  f.bays=next;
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

// Real boundary trips, using the existing protected Phuket bridge and parking engine.
// No new road nodes, no second simulation, no change to the traffic kernel.
import {addBuildingPortal,bindPortalsToCurbLanes} from '../core/road-network.js?v=r44.44-joins';
import {BAY_STATE,seedOccupiedBay} from '../core/parking-sim.js?v=r44.19';
export const GATE_IN=2147483001,GATE_OUT=2147483002,GATE_CAPACITY=8;
export const GATES=Object.freeze([{id:GATE_IN,x:197.2,y:-3,capacity:GATE_CAPACITY},{id:GATE_OUT,x:192.8,y:-3,capacity:GATE_CAPACITY}]);
export const isGate=id=>id===GATE_IN||id===GATE_OUT;
export function ensureCityGates(runtime,parking){
 const net=runtime.getNet();if(!net.nodes.has(1))return false;
 let changed=false;for(const g of GATES)if(!net.portals.has(g.id)){addBuildingPortal(net,g.id,g.x,g.y,0,g.id);changed=true;}
 if(changed)bindPortalsToCurbLanes(net);
 for(const g of GATES)if(!parking.lots.has(g.id))parking.add({...g,parked:0});
 return true;
}
function releaseBay(f,i){if(f?.bayState[i]!==BAY_STATE.OCCUPIED||f.bayOwnerSlot[i]>=0)return false;f.bayState[i]=BAY_STATE.FREE;f.bayColors[i]=0;f.occupiedCount--;f.freeCount++;return true;}
export function requestGateEntry(parking,id,home,tourist=false){
 const f=parking.lots.get(GATE_IN);if(!f?.freeCount)return false;
 const bay=seedOccupiedBay(f);if(bay<0)return false;
 if(parking.dispatch(1,GATE_IN,home,{cityId:id,home,at:GATE_IN,bay,gateEntry:true,tourist:!!tourist}))return true;
 releaseBay(f,bay);return false;
}
export function clearGateBays(parking){
 const claimed=parking.capture().claimed;
 for(const {id} of GATES){const f=parking.lots.get(id);if(!f)continue;for(let i=0;i<f.capacity;i++){
  const key=id+':'+i;if(claimed.has(key)||f.bayOwnerSlot[i]>=0)continue;
  if(releaseBay(f,i))parking.rests.delete(key);
 }}
}
export function validGateSave(v){
 const d=v.management,p=v.parking,net=v.traffic.net;
 if(d?.gateVersion!==1)return !GATES.some(g=>p.lots.has(g.id)||net.portals.has(g.id));
 if(!(d.gatePending instanceof Map)||d.gatePending.size>32)return false;
 for(const g of GATES){const f=p.lots.get(g.id),portal=net.portals.get(g.id);if(!f||f.plot||f.capacity!==g.capacity||p.mgr.facilities.get(g.id)!==f||portal?.x!==g.x||portal?.y!==g.y||portal.entryLaneId<0||portal.exitLaneId<0)return false;}
 const arrivals=new Map();
 for(const t of p.trips.values())if(t?.resident?.gateEntry){
  const id=t.resident.cityId;if(t.from!==GATE_IN||arrivals.has(id))return false;arrivals.set(id,t);
 }
 if(arrivals.size!==d.gatePending.size)return false;
 for(const [id,item] of d.gatePending){
  if(!Number.isSafeInteger(id)||id<1||id>=d.nextId||item?.id!==id||typeof item.tourist!=='boolean'||d.people?.has(id)||
     !p.lots.has(item.home)||isGate(item.home)||arrivals.get(id)?.to!==item.home)return false;
 }
 return true;
}

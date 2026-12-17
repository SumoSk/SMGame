// SM1 roadColor thresholds, using real SM2 occupied lane length and stopped time.
// Read-only, sampled on demand. No mutation of the kernel or parking state.
import {CAR_LENGTH,CAR_MIN_GAP,PHASE} from '../core/traffic-kernel.js?v=restore374v1';
export function trafficColor(wait,load){return wait>4?'#363b38':wait>1?'#e36351':load>.75?'#edaa51':load>.4?'#dbce68':'#67ab76';}
export function sampleTrafficHeat(net,s){
 const edges=new Map();
 for(const edge of net.edges.values())edges.set(edge.id,{id:edge.id,length:0,cars:0,wait:0});
 for(const l of net.lanes){const group=net.edgeGroups[l.groupId],r=group&&edges.get(group.edgeId);if(r)r.length+=l.length;}
 for(let i=0;i<s.highWater;i++){
  if(!s.active[i]||s.phase[i]!==PHASE.DRIVING)continue;
  const lane=net.lanes[s.laneId[i]],group=lane&&net.edgeGroups[lane.groupId],r=group&&edges.get(group.edgeId);
  if(!r)continue;r.cars++;r.wait=Math.max(r.wait,s.waitSeconds[i]||0);
 }
 return [...edges.values()].map(r=>({id:r.id,color:trafficColor(r.wait,r.length?r.cars*(CAR_LENGTH+CAR_MIN_GAP)/r.length:0),cars:r.cars}));
}

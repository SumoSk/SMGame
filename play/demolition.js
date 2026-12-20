import {roadAt,removalRange,planRemoveRoad} from './roads.js?v=junction-lots-2';
import {lotRect} from './lot-access.js?v=junction-lots-2';

// Use the ground footprint before the road's extra touch tolerance.
export function demolitionTarget(map,p,radius=.2){
  for(const lot of map.lots){
    const r=lotRect(lot);
    if(p.x>=r.x&&p.x<r.x+r.width&&p.y>=r.y&&p.y<r.y+r.height)return {lots:[lot]};
  }
  const edge=roadAt(map,p,radius);
  if(!edge)return {error:'แตะฐานอาคารหรือช่วงถนนที่ต้องการรื้อถอน'};
  const range=removalRange({...map,lots:[]},edge,p);
  if(range.error)return {edge,range,error:'รื้อถอนทางเข้าหลักของเกาะไม่ได้'};
  const lots=map.lots.filter(l=>{
    if(l.edge!==edge.id&&l.edgeId!==edge.id)return false;
    if(!range.bridge)return true;
    const r=lotRect(l);
    return r.y+r.height+.34>range.a.y;
  });
  return {edge,range,lots};
}

// Only compute graph edits on selection. The live map stays intact until confirmation.
export function planDemolition(map,p,radius){
  const target=demolitionTarget(map,p,radius);
  if(target.error)return target;
  const removed=new Set(target.lots.map(l=>l.id));
  const next={...map,nextLotId:Math.max(Number.isSafeInteger(map.nextLotId)?map.nextLotId:1,map.lots.reduce((max,l)=>Math.max(max,l.id),0)+1),lots:map.lots.filter(l=>!removed.has(l.id))};
  const plan=target.edge?planRemoveRoad(next,target.edge.id,p):{map:next,ops:[]};
  if(plan.error)return plan;
  const ops=target.lots.map(l=>({op:'removePortal',portalId:l.id,demolish:true}));
  return {map:plan.map,ops:ops.concat(plan.ops),target,removed};
}

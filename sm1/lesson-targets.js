// Suggestions only. Use the same snapping, terrain, lot and budget checks as play.
import {planSnappedRoad,onIsland,edgeCurve} from '../play/roads.js?v=r44.19';
import {snapStreet,planStreet} from '../play/road-drag.js?v=r44.21';
import {evalCurve,projectPointOnCurve} from '../core/math-curves.js?v=r44.19';
import {planBuilding} from '../play/buildings.js?v=r44.19';
import {lotCorners} from '../play/lot-access.js?v=r44.19';
import {roadFootprints,frontageRow} from '../play/grid.js?v=r44.19';
import {quote} from '../play/city-rules.js?v=r44.19';
import {CATALOG} from '../core/catalog.js?v=r44.19';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function nearbyEdges(map,center,roads){
 const nodes=new Map(map.nodes.map(n=>[n.id,n])),edges=[];
 for(const e of map.edges){
  if(!roads&&e.roadType==='large')continue;
  const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
  if(!a||!b||a.elevation||b.elevation)continue;
  const curve=edgeCurve(e,a,b);
  if(curve.length<3)continue;
  const q=projectPointOnCurve(curve,center.x,center.y,32);
  edges.push({e,curve,t:q.s,score:q.dist});
 }
 return edges.sort((a,b)=>a.score-b.score).slice(0,12);
}
function offsets(t,len){
 return [...new Set([t,t+3,t-3,t+6,t-6,len/2,5,len-5,t+10,t-10,t+14,t-14,8,len-8]
  .map(Math.round))].filter(x=>x>=2&&x<=len-2);
}
function street(map,data,edges,type){
 let tries=0;
 for(const {curve,t} of edges){
  for(const d of offsets(t,curve.length)){
   const p=evalCurve(curve,d,{});
   const a=map.freeRoads?snapStreet(map,p):{x:Math.round(p.x),y:Math.round(p.y)};
   if(!onIsland(a))continue;
   for(const length of [50,46,42,38])for(const side of [-1,1]){
    if(++tries>60)return null;
    const raw={x:a.x-p.dy*side*length,y:a.y+p.dx*side*length};
    const b=map.freeRoads?snapStreet(map,raw):raw;
    const plan=map.freeRoads?planStreet(map,a,b,type):planSnappedRoad(map,a,b,type);
    if(plan.error||!plan.addedLength)continue;
    const road={a:plan.start||a,b:plan.end||b,type,length:plan.addedLength,
     ...(map.freeRoads?{bend:0}:{}),...(plan.extraRoad?{extra:plan.extraRoad}:{})};
    if(!quote({road},data).error)return {points:[road.a,road.b]};
   }
  }
 }
 return null;
}
function plot(plan){
 return {points:[{x:plan.lot.x,y:plan.lot.y}],rect:plan.rect,
  corners:lotCorners(plan.lot).map(([x,y])=>({x,y}))};
}
function besideHome(map,data,center,footprints){
 const homes=map.lots.filter(l=>CATALOG[l.key]?.kind==='home')
  .sort((a,b)=>dist(a,center)-dist(b,center)).slice(0,3);
 for(const h of homes){
  const half=(CATALOG[h.key].plotWidth+CATALOG.factory_starter.plotWidth)/2;
  for(const gap of [0,1,2])for(const sign of [1,-1]){
   const x=h.x+Math.cos(h.angle)*(half+gap)*sign,y=h.y+Math.sin(h.angle)*(half+gap)*sign;
   const plan=planBuilding(map,'factory_starter',{x,y},footprints),l=plan.lot;
   if(l&&!plan.error&&l.edge===h.edge&&dist(l,{x,y})<.5&&!quote({lot:l},data).error)return plot(plan);
  }
 }
 return null;
}
export function lessonTarget(map,data,kind,center={x:195,y:48},roadType='medium'){
 if(!map?.edges?.length||!data?.opened?.has||!Number.isFinite(data.money))return null;
 if(kind==='junction'){
  const count=new Map();
  for(const edge of map.edges)for(const id of [edge.startNodeId,edge.endNodeId])count.set(id,(count.get(id)||0)+1);
  const n=map.nodes.filter(n=>count.get(n.id)>=3).sort((a,b)=>dist(a,center)-dist(b,center))[0];
  return n?{points:[{x:n.x,y:n.y}]}:null;
 }
 // Start near the landfall even if the camera exercise ended over the sea.
 const edges=nearbyEdges(map,kind==='road'&&map.edges.length===1?{x:195,y:48}:center,kind==='road');
 if(kind==='road')return street(map,data,edges,roadType);
 const spec=CATALOG[kind];
 if(!spec||data.money<spec.cost)return null;
 const footprints=roadFootprints(map);
 if(kind==='factory_starter'){
  if(!map.lots.some(l=>CATALOG[l.key]?.kind==='home'))return null;
  const nextDoor=besideHome(map,data,center,footprints);
  if(nextDoor)return nextDoor;
 }
 // For a first district, measure from the highway even when drawn in reverse.
 // Prefer a single row of small lots, leaving the opposite frontage for the 8x8 home.
 if(map.freeRoads&&edges.length===1){
  const {curve,e}=edges[0],len=curve.length;
  const reverse=map.edges.some(r=>r.roadType==='large'&&(r.startNodeId===e.endNodeId||r.endNodeId===e.endNodeId));
  const slots={power_starter:len-4,waste_starter:len-8,water_starter:len-12,
   home_starter:6,factory_starter:9,restaurant_starter:12,mall_starter:16,park_starter:20,pub_starter:24,home_large:11};
  const at=slots[kind];
  if(at!=null&&at>0&&at<len){
   const depth=frontageRow(e.roadType)+spec.plotHeight/2;
   const q=evalCurve(curve,reverse?len-at:at,{});
   for(const sign of [1,-1]){
    const side=sign*(reverse?-1:1)*(kind==='home_large'?-1:1);
    const plan=planBuilding(map,kind,{x:q.x-q.dy*depth*side,y:q.y+q.dx*depth*side},footprints);
    if(plan.lot&&!plan.error&&plan.lot.edge===e.id&&!quote({lot:plan.lot},data).error)return plot(plan);
   }
  }
  edges[0].t=reverse?(spec.utility?5:len-7):(spec.utility?len-5:7);
 }
 let tries=0;
 for(const {e,curve,t} of edges){
  const depth=frontageRow(e.roadType)+spec.plotHeight/2;
  for(const d of offsets(t,curve.length)){
   const q=evalCurve(curve,d,{});
   for(const side of [1,-1]){
    if(++tries>72)return null;
    const p={x:q.x-q.dy*depth*side,y:q.y+q.dx*depth*side};
    const plan=planBuilding(map,kind,p,footprints);
    if(plan.lot&&!plan.error&&plan.lot.edge===e.id&&!quote({lot:plan.lot},data).error)return plot(plan);
   }
  }
 }
 return null;
}

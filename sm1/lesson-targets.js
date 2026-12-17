// Read-only tutorial suggestions. Reuse the very same construction planners and
// budget/ownership checks as gameplay; never commit a road or building here.
import {planSnappedRoad} from '../play/roads.js?v=r17';
import {planBuilding} from '../play/buildings.js?v=r17';
import {roadFootprints,frontageRow} from '../play/grid.js?v=r17';
import {quote} from '../play/city-rules.js?v=r19';
import {CATALOG} from '../core/catalog.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function nearbyEdges(map,center){
 const nodes=new Map(map.nodes.map(n=>[n.id,n]));
 return map.edges.map(e=>{const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);if(!a||!b)return null;const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(!len||dx&&dy)return null;
 const u={x:dx/len,y:dy/len},t=Math.max(0,Math.min(len,(center.x-a.x)*u.x+(center.y-a.y)*u.y));return {e,a,b,u,len,t,score:dist(center,{x:a.x+t*u.x,y:a.y+t*u.y})};}).filter(Boolean).sort((a,b)=>a.score-b.score).slice(0,12);
}
// Find an adjacent, same-side plot on the residential street, never on an arterial.
function factoryBesideHome(map,data,center,footprints=roadFootprints(map)){
 const localRoads=new Set(map.edges.filter(e=>e.roadType==='small'||e.roadType==='medium').map(e=>e.id));
 const homes=map.lots.filter(l=>CATALOG[l.key]?.kind==='home'&&localRoads.has(l.edge)).sort((a,b)=>dist(a,center)-dist(b,center));
 for(const h of homes){const home=CATALOG[h.key],factory=CATALOG.factory_starter;
  const half=(home.plotWidth+factory.plotWidth)/2,ux=Math.cos(h.angle),uy=Math.sin(h.angle);
  for(const gap of [0,1,2])for(const sign of [1,-1]){
   const x=h.x+ux*(half+gap)*sign,y=h.y+uy*(half+gap)*sign;
   const plan=planBuilding(map,'factory_starter',{x,y},footprints),l=plan.lot;
   if(!l||plan.error||l.edge!==h.edge||l.angle!==h.angle||Math.hypot(l.x-x,l.y-y)>.25)continue;
   if(!quote({lot:l},data).error)return {points:[{x:l.x,y:l.y}],rect:plan.rect};
  }
  if(fallback)return fallback;
 }
 return null;
}
function offsets(t,len){return [...new Set([Math.round(t),Math.round(t+5),Math.round(t-5),Math.round(t+10),Math.round(t-10),Math.round(len/2),4,Math.round(len-4)])].filter(x=>x>=2&&x<=len-2);}
export function lessonTarget(map,data,kind,center={x:195,y:34},roadType='medium'){
 if(!map?.edges?.length||!data?.opened?.has||!Number.isFinite(data.money))return null;
 const edges=nearbyEdges(map,center);
 if(kind==='junction'){
  const counts=new Map();for(const e of map.edges)for(const id of [e.startNodeId,e.endNodeId])counts.set(id,(counts.get(id)||0)+1);
  const nodes=map.nodes.filter(n=>counts.get(n.id)>=3).sort((a,b)=>dist(a,center)-dist(b,center));
  return nodes.length?{points:[{x:nodes[0].x,y:nodes[0].y}]}:null;
 }
 if(kind==='road'){
  for(const {a,u,len,t} of edges)for(const d of offsets(t,len))for(const side of [1,-1]){
   const p={x:Math.round(a.x+u.x*d),y:Math.round(a.y+u.y*d)};
   for(const length of [16,14,12,10,7,4]){const end={x:p.x-u.y*side*length,y:p.y+u.x*side*length};const plan=planSnappedRoad(map,p,end,roadType);
    if(plan.error||!plan.addedLength)continue;const road={a:plan.start||p,b:plan.end||end,type:roadType,length:plan.addedLength,...(plan.extraRoad?{extra:plan.extraRoad}:{})};
    if(!quote({road},data).error)return {points:[p,end]};
   }
  }
 }else if(CATALOG[kind]){
  const t=CATALOG[kind],footprints=roadFootprints(map);
  if(kind==='factory_starter')return factoryBesideHome(map,data,center,footprints);
  let fallback=null;
  for(const {e,a,u,len,t:at} of edges)for(const d of offsets(at,len))for(const side of [1,-1]){
   if(kind==='home_starter'&&e.roadType==='large')continue;
   const depth=frontageRow(e.roadType)+t.plotHeight/2;
   const p={x:a.x+u.x*d-u.y*depth*side,y:a.y+u.y*d+u.x*depth*side};
   const plan=planBuilding(map,kind,p,footprints);
   if(plan.lot&&!plan.error&&!quote({lot:plan.lot},data).error){
    if(kind==='home_starter'&&(plan.lot.edge!==e.id||e.roadType==='large'))continue;
    const result={points:[{x:plan.lot.x,y:plan.lot.y}],rect:plan.rect};
    if(kind!=='home_starter'||factoryBesideHome(plan.map,data,plan.lot,footprints))return result;
    fallback??=result;
   }
  }
  if(fallback)return fallback;
 }
 return null;
}

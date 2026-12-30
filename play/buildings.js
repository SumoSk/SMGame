import {buildArcTable,projectPointOnCurve,evalCurve} from '../core/math-curves.js?v=r44.19';
import {homeAccess,frontageRuns} from './home-frontage.js?v=r44.43-frontage';
import {CATALOG} from '../core/catalog.js?v=r44.19';
import {halfRoad} from '../core/plots.js?v=r44.26';
import {roadFootprints,plotTouchesRoad,frontageRow} from './grid.js?v=r44.19';
import {onIsland} from './roads.js?v=r44.43-frontage';

import {lotRect,lotPortal,lotCorners,lotRoadOverlap,lotsOverlap} from './lot-access.js?v=r44.43-frontage';
export {lotRect,lotPortal,roadEditLotError} from './lot-access.js?v=r44.43-frontage';
const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
function cornerDistance([x,y],l){
 const t=CATALOG[l.key],c=Math.cos(l.angle),s=Math.sin(l.angle),dx=x-l.x,dy=y-l.y;
 return Math.hypot(Math.max(0,Math.abs(dx*c+dy*s)-t.plotWidth/2),Math.max(0,Math.abs(dy*c-dx*s)-t.plotHeight/2));
}
export function zoningError(l,others){
 const t=CATALOG[l.key];
 if(!t?.utility&&t?.kind!=='home')return;
 for(const b of others){
  if(!b||b.id===l.id)continue;
  const u=CATALOG[b.key],rule=t.utility&&u.kind==='home'?t:t.kind==='home'&&u.utility?u:null;
  if(!rule||Math.hypot(l.x-b.x,l.y-b.y)>rule.clearance+Math.hypot(t.plotWidth,t.plotHeight)/2+Math.hypot(u.plotWidth,u.plotHeight)/2)continue;
  if(lotsOverlap(l,b)||[...lotCorners(l).map(p=>cornerDistance(p,b)),...lotCorners(b).map(p=>cornerDistance(p,l))].some(d=>d<rule.clearance-1e-6))
   return rule.name+' ต้องห่างจากบ้านอย่างน้อย '+rule.clearance+' ช่อง';
 }
}
export function planBuilding(map,key,p,footprints=roadFootprints(map),moving=null){
 const t=CATALOG[key];if(!t)return {error:'เลือกอาคารก่อน'};
 if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return {error:'ตำแหน่งอาคารไม่ถูกต้อง'};
 if(moving&&!map.lots.some(l=>l.id===moving.id&&l.key===key))return {error:'ไม่พบอาคารเดิม'};
 const nodes=new Map(map.nodes.map(n=>[n.id,n])), candidates=[];
 const maxId=map.lots.reduce((max,l)=>Math.max(max,l.id),0);
 const id=moving?.id??Math.max(maxId+1,Number.isSafeInteger(map.nextLotId)?map.nextLotId:1);
 if(id>=2147483001)return {error:'จำนวนรหัสอาคารเกินขีดจำกัด'};
 const roadBounds=new Map(footprints.filter(f=>f.edgeId!==null).map(f=>[f.edgeId,f]));
 const runs=frontageRuns(map.edges,nodes);
 // Record which side of a junction is paved. The open side of a T
 // must still accept a building centred across the junction.
 const arms=new Map();
 for(const e of map.edges){
  const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
  const dx=Math.sign(b.x-a.x),dy=Math.sign(b.y-a.y),row=frontageRow(e.roadType);
  arms.set(a.id+'/'+dx+'/'+dy,row);
  arms.set(b.id+'/'+(-dx)+'/'+(-dy),row);
 }
 for(const e of map.edges){
  const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  const bounds=roadBounds.get(e.id);
  const run=runs.get(e.id);if(!run)continue;
  if(run.curved){
   if(!(map.roadLab||map.freeRoads))continue;
   const cp=e.controlPoints,c=buildArcTable(a.x,a.y,cp.c1x,cp.c1y,cp.c2x,cp.c2y,b.x,b.y,64),raw=projectPointOnCurve(c,p.x,p.y,64),half=t.plotWidth/2;
   if(c.length<t.plotWidth)continue;
   const q=evalCurve(c,Math.max(half,Math.min(c.length-half,raw.s)),{});
   for(const side of [-1,1]){
    const nx=q.dy*side,ny=-q.dx*side,angle=Math.atan2(q.dy*side,q.dx*side);
    if((p.x-q.x)*nx+(p.y-q.y)*ny<0)continue;
    for(let gap=0;gap<=1.26;gap+=.125){
     const row=frontageRow(e.roadType)+gap,depth=row+t.plotHeight/2,x=q.x+nx*depth,y=q.y+ny*depth,score=Math.hypot(p.x-x,p.y-y);
     if(score>Math.max(4,t.plotHeight/2+2))continue;
     const lot={id,key,x,y,angle,edge:e.id,capacity:t.parkingCapacity,parked:t.kind==='home'?Math.min(t.parkingCapacity,t.residents||0):0,frontageGap:row-halfRoad(e.roadType),portalGap:.35};
     const bound=homeAccess(lot,t,e,nodes,run,id=>(id===a.id?bounds?.startTrim:bounds?.endTrim)||0);
     if(bound&&!lotRoadOverlap(bound,footprints)){candidates.push({lot:bound,rect:lotRect(bound),score});break;}
    }
   }continue;
  }
  if(run.diagonal){
   if(!(map.roadLab||map.freeRoads)||len<t.plotWidth)continue;
   const ux=dx/len,uy=dy/len,row=frontageRow(e.roadType),depth=row+t.plotHeight/2,raw=(p.x-a.x)*ux+(p.y-a.y)*uy;
   const along=Math.max(t.plotWidth/2,Math.min(len-t.plotWidth/2,Math.round(raw*8)/8));
   for(const side of [-1,1]){
    const angle=Math.atan2(uy*side,ux*side),nx=uy*side,ny=-ux*side;
    if((p.x-a.x)*nx+(p.y-a.y)*ny<0)continue;
    const x=a.x+ux*along+nx*depth,y=a.y+uy*along+ny*depth,score=Math.hypot(p.x-x,p.y-y);
    if(score>Math.max(4,t.plotHeight/2+2))continue;
    const lot={id,key,x,y,angle,edge:e.id,capacity:t.parkingCapacity,parked:t.kind==='home'?Math.min(t.parkingCapacity,t.residents||0):0,frontageGap:row-halfRoad(e.roadType),portalGap:.35};
    const bound=homeAccess(lot,t,e,nodes,run,id=>(id===a.id?bounds?.startTrim:bounds?.endTrim)||0);
    if(bound)candidates.push({lot:bound,rect:lotRect(bound),score});
   }continue;
  }const forward=a[run.axis]<b[run.axis];
  const lo=Math.max(0,t.plotWidth/2-(forward?run.lo-run.start:run.end-run.hi));
  const hi=len-Math.max(0,t.plotWidth/2-(forward?run.end-run.hi:run.lo-run.start));
  if(hi<lo||Math.abs(dx)>1e-8&&Math.abs(dy)>1e-8)continue;
  for(const side of [-1,1]){
   const angle=Math.atan2(dy*side,dx*side),turn=Math.round(angle/(Math.PI/2));
   const ux=Math.cos(angle),uy=Math.sin(angle),nx=uy,ny=-ux;
   if((p.x-a.x)*nx+(p.y-a.y)*ny<0)continue;
   const row=frontageRow(e.roadType),depth=row+t.plotHeight/2;
   // Quantize within the legal interval, instead of rounding a clamped
   // center outside it (common on odd-width plots at a road endpoint).
   const phase=(t.plotWidth%2)/2,min=Math.ceil(lo-phase-1e-7)+phase,max=Math.floor(hi-phase+1e-7)+phase;
   if(min>max)continue;
   const raw=((p.x-a.x)*dx+(p.y-a.y)*dy)/len;
   const grid=Math.max(min,Math.min(max,Math.round(raw-phase)+phase));
   const direction='/'+Math.round(nx)+'/'+Math.round(ny);
   const start=arms.get(a.id+direction),end=arms.get(b.id+direction);
   const positions=[grid];
   // Curb rows use eighths of a cell. Integer snapping alone either
   // overlaps the perpendicular road or wastes space next to it.
   if(start)positions.push(start+t.plotWidth/2);
   if(end)positions.push(len-end-t.plotWidth/2);
   for(const along of new Set(positions)){
    if(along!==grid&&Math.abs(along-raw)>1.125)continue;
    const centerX=a.x+dx/len*along+nx*depth,centerY=a.y+dy/len*along+ny*depth;
    // Both edges of the lot use the same precision as the curb rows.
    const vertical=Math.abs(dy)>1e-8,width=vertical?t.plotHeight:t.plotWidth,height=vertical?t.plotWidth:t.plotHeight;
    const quantize=n=>Math.round(n*8)/8;
    const rect={x:quantize(centerX-width/2),y:quantize(centerY-height/2),width,height,centerX:quantize(centerX),centerY:quantize(centerY),angle:((turn%4+4)%4)*Math.PI/2};
    const score=Math.hypot(p.x-rect.centerX,p.y-rect.centerY);
    if(score>Math.max(4,t.plotHeight/2+2))continue;
    const alongSnap=((rect.centerX-a.x)*dx+(rect.centerY-a.y)*dy)/len;
    if(alongSnap<lo-1e-7||alongSnap>hi+1e-7)continue;
    const lot={id,key,x:rect.centerX,y:rect.centerY,angle:rect.angle,edge:e.id,capacity:t.parkingCapacity,
      parked:t.kind==='home'?Math.min(t.parkingCapacity,t.residents||0):0,frontageGap:row-halfRoad(e.roadType),portalGap:.35};
    const bound=homeAccess(lot,t,e,nodes,run,id=>(id===a.id?bounds?.startTrim:bounds?.endTrim)||0);
    if(bound)candidates.push({lot:bound,rect,score});
   }
  }
 }
 candidates.sort((a,b)=>a.score-b.score);
 if(!candidates.length)return {error:'เลือกพื้นที่ริมถนนที่ยาวพอสำหรับอาคาร'};
 // An invalid snap on one street must not hide the free corner on
 // the other street. Keep alternatives near the pointer.
 let firstError;
 for(const {lot,rect,score} of candidates){
  if(score>candidates[0].score+1.125)break;
  let error;
  if((map.roadLab||map.freeRoads)?lotRoadOverlap(lot,footprints):plotTouchesRoad(rect.x,rect.y,rect.width,rect.height,footprints))error='พื้นที่อาคารทับถนน';
  else if(map.lots.some(l=>l.id!==moving?.id&&((map.roadLab||map.freeRoads)?lotsOverlap(lot,l):overlap(rect,lotRect(l)))))error='พื้นที่อาคารทับอาคารเดิม';
  else if((map.roadLab||map.freeRoads)){if(lotCorners(lot).some(([x,y])=>!onIsland({x,y})))error='พื้นที่อาคารต้องอยู่บนเกาะ';}
  else {
   outer:for(let x=0;x<=rect.width;x++)for(let y=0;y<=rect.height;y++){
    if(!onIsland({x:rect.x+x,y:rect.y+y})){error='พื้นที่อาคารต้องอยู่บนเกาะ';break outer;}
   }
  }
  if(!error&&!map.roadLab)error=zoningError(lot,map.lots);
  if(error){firstError??={error,rect,candidate:lot};continue;}
  if(moving){
   if(lot.x===moving.x&&lot.y===moving.y&&lot.angle===moving.angle&&lot.edge===moving.edge)
    return {error:'อาคารอยู่ตำแหน่งนี้แล้ว',rect};
   const next={...moving,...lot,parked:moving.parked};
   return {lot:next,rect,op:lotPortal(next),map:{...map,lots:map.lots.map(l=>l.id===id?next:l)}};
  }
  return {lot,rect,op:lotPortal(lot),map:{...map,nextLotId:id+1,lots:[...map.lots,lot]}};
 }
 return firstError;
}

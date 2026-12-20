import {homeAccess,frontageRuns} from './home-frontage.js';
import {CATALOG} from '../core/catalog.js';
import {halfRoad} from '../core/plots.js?v=gw4ghost';
import {roadFootprints,plotTouchesRoad,frontageRow} from './grid.js?v=r17';
import {onIsland} from './roads.js?v=junction-home-1';

import {lotRect,lotPortal} from './lot-access.js?v=junction-home-1';
export {lotRect,lotPortal,roadEditLotError} from './lot-access.js?v=junction-home-1';
const overlap=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
export function planBuilding(map,key,p,footprints=roadFootprints(map),moving=null){
 const t=CATALOG[key];if(!t)return {error:'เลือกอาคารก่อน'};
 if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return {error:'ตำแหน่งอาคารไม่ถูกต้อง'};
 if(moving&&!map.lots.some(l=>l.id===moving.id&&l.key===key))return {error:'ไม่พบอาคารเดิม'};
 const nodes=new Map(map.nodes.map(n=>[n.id,n])), candidates=[];
 const maxId=map.lots.reduce((max,l)=>Math.max(max,l.id),0);
 const id=moving?.id??Math.max(maxId+1,Number.isSafeInteger(map.nextLotId)?map.nextLotId:1);
 if(id>=2147483001)return {error:'จำนวนรหัสอาคารเกินขีดจำกัด'};
 const roadBounds=new Map(footprints.filter(f=>f.edgeId!==null).map(f=>[f.edgeId,f]));
 const runs=t.kind==='home'?frontageRuns(map.edges,nodes):null;
 for(const e of map.edges){
  const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId),dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  const bounds=roadBounds.get(e.id);
  const startMargin=Math.max(1,(bounds?.startTrim||0)+.62),endMargin=Math.max(1,(bounds?.endTrim||0)+.62);
  let lo=t.plotWidth/2+startMargin,hi=len-t.plotWidth/2-endMargin;
  const run=runs?.get(e.id);
  if(run){
   const forward=a[run.axis]<b[run.axis];
   lo=Math.max(0,t.plotWidth/2-(forward?run.lo-run.start:run.end-run.hi));
   hi=len-Math.max(0,t.plotWidth/2-(forward?run.end-run.hi:run.lo-run.start));
  }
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
   const along=Math.max(min,Math.min(max,Math.round(raw-phase)+phase));
   const centerX=a.x+dx/len*along+nx*depth,centerY=a.y+dy/len*along+ny*depth;
   // Along-road cells stay on the integer grid. Across the road, the
   // whole plot is snapped to its road-local row rather than rounded back
   // to a whole-world-cell boundary.
   const vertical=Math.abs(dy)>1e-8,width=vertical?t.plotHeight:t.plotWidth,height=vertical?t.plotWidth:t.plotHeight;
   const quantize=n=>Math.round(n*8)/8;
   const rect={x:quantize(centerX-width/2),y:quantize(centerY-height/2),width,height,centerX:quantize(centerX),centerY:quantize(centerY),angle:((turn%4+4)%4)*Math.PI/2};
   const score=Math.hypot(p.x-rect.centerX,p.y-rect.centerY);
   if(score>Math.max(4,t.plotHeight/2+2))continue;
   const alongSnap=((rect.centerX-a.x)*dx+(rect.centerY-a.y)*dy)/len;
   if(alongSnap<lo-1e-7||alongSnap>hi+1e-7)continue;
   const lot={id,key,x:rect.centerX,y:rect.centerY,angle:rect.angle,edge:e.id,capacity:t.parkingCapacity,
     parked:t.kind==='home'?Math.min(t.parkingCapacity,t.residents||0):0,frontageGap:row-halfRoad(e.roadType),portalGap:.35};
   const bound=run?homeAccess(lot,t,e,nodes,run,id=>(id===a.id?bounds?.startTrim:bounds?.endTrim)||0):lot;
   if(bound)candidates.push({lot:bound,rect,score});
  }
 }
 candidates.sort((a,b)=>a.score-b.score);
 if(!candidates.length)return {error:'เลือกพื้นที่ริมถนนที่ยาวพอสำหรับอาคาร'};
 const {lot,rect}=candidates[0];
 // Grid-aligned footprint: sample all vertices including the final edge.
 const xs=Array.from({length:Math.ceil(rect.width)+1},(_,i)=>rect.x+Math.min(i,rect.width));
 const ys=Array.from({length:Math.ceil(rect.height)+1},(_,i)=>rect.y+Math.min(i,rect.height));
 for(const x of xs)for(const y of ys)if(!onIsland({x,y}))return {error:'พื้นที่อาคารต้องอยู่บนเกาะ',rect};
 if(plotTouchesRoad(rect.x,rect.y,rect.width,rect.height,footprints))return {error:'พื้นที่อาคารทับถนน',rect};
 if(map.lots.some(l=>l.id!==moving?.id&&overlap(rect,lotRect(l))))return {error:'พื้นที่อาคารทับอาคารเดิม',rect};
 // The access strip remains private to the host road.
 const op=lotPortal(lot);
 if(moving){if(lot.x===moving.x&&lot.y===moving.y&&lot.angle===moving.angle&&lot.edge===moving.edge)return {error:'อาคารอยู่ตำแหน่งนี้แล้ว',rect};const next={...moving,...lot,parked:moving.parked};return {lot:next,rect,op:lotPortal(next),map:{...map,lots:map.lots.map(l=>l.id===id?next:l)}};}
 return {lot,rect,op,map:{...map,nextLotId:id+1,lots:[...map.lots,lot]}};
}

import {CATALOG} from '../core/catalog.js';
import {gates} from '../core/plots.js?v=gw4ghost';
import {roadFootprints,plotTouchesRoad} from './grid.js?v=r17';

export function lotRect(l){
 const t=CATALOG[l.key],turn=Math.round(l.angle/(Math.PI/2));
 const vertical=Math.abs(turn)%2===1,width=vertical?t.plotHeight:t.plotWidth,height=vertical?t.plotWidth:t.plotHeight;
 // Use the actual saved center. Rounding it would move the collision box
 // away from the model, and would invalidate existing offset frontages.
 return {x:l.x-width/2,y:l.y-height/2,width,height,centerX:l.x,centerY:l.y,angle:((turn%4+4)%4)*Math.PI/2};
}
export function lotPortal(l){
 const g=gates(l),d=l.frontageGap-l.portalGap,dx=-Math.sin(l.angle)*d,dy=Math.cos(l.angle)*d;
 const shift=p=>({x:p.x+dx,y:p.y+dy});
 const entry=shift(g.entry);
 return {op:'addPortal',id:l.id,buildingId:l.id,x:entry.x,y:entry.y,access:{exit:shift(g.exit),edge:l.edge}};
}
export function roadEditLotError(before,after,geometry=null){
 if(!before.lots.length)return '';
 const ids=new Set(after.edges.map(e=>e.id)),fp=geometry??roadFootprints(after);
 for(const l of after.lots){
  if(!ids.has(l.edge))return 'ถนนนี้เชื่อมกับอาคารอยู่ · เว้นจุดเชื่อมหน้าอาคาร';
  const r=lotRect(l);
  if(plotTouchesRoad(r.x,r.y,r.width,r.height,fp))return 'ถนนทับพื้นที่อาคาร';
  // Protect the driveway corridor against a separate road; host is permitted.
  const g=gates(l),n={x:-Math.sin(l.angle),y:Math.cos(l.angle)};
  for(const p of Object.values(g)){
   const q={x:p.x+n.x*l.frontageGap,y:p.y+n.y*l.frontageGap};
   if(plotTouchesRoad(Math.min(p.x,q.x)-.30,Math.min(p.y,q.y)-.30,Math.abs(p.x-q.x)+.60,Math.abs(p.y-q.y)+.60,fp,l.edge))return 'ถนนทับทางเข้าออกอาคาร';
  }
 }
 return '';
}

// Rebind both gates to the same final edge, including joins drawn in
// reverse. Leave .30 for the driveway and .04 beyond the painted trim.
export function rebindFrontages(lots,splits,nodes,extent=()=>2.26){
 const updated=[],ops=[];
 for(const lot of lots){
  const children=splits.get(lot.edge);
  if(!children){updated.push(lot);continue;}
  const half=CATALOG[lot.key].plotWidth/2;
  const host=children.find(e=>{
   const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
   const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
   const offset=((lot.x-a.x)*dx+(lot.y-a.y)*dy)/len;
   return offset>=half+extent(a.id,e)+.34-1e-7 && offset<=len-half-extent(b.id,e)-.34+1e-7;
  });
  if(!host)return {error:'ทางแยกใกล้หน้าอาคารเกินไป · เลื่อนจุดเชื่อมอีกนิด'};
  const bound={...lot,edge:host.id};
  updated.push(bound);ops.push(lotPortal(bound));
 }
 return {lots:updated,ops};
}

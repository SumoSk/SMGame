import {homeAccess} from './home-frontage.js?v=r44.44-joins';
import {CATALOG} from '../core/catalog.js?v=r44.19';
import {gates} from '../core/plots.js?v=r44.26';
import {roadFootprints,plotTouchesRoad} from './grid.js?v=r44.44-joins';

export function lotCorners(l){
 const t=CATALOG[l.key],c=Math.cos(l.angle),s=Math.sin(l.angle),w=t.plotWidth/2,h=t.plotHeight/2;
 return [[-w,-h],[w,-h],[w,h],[-w,h]].map(([u,v])=>[l.x+c*u-s*v,l.y+s*u+c*v]);
}
export function lotRoadOverlap(l,fp){
 const t=CATALOG[l.key],c=Math.cos(l.angle),s=Math.sin(l.angle);
 // Reject distant polygons before rotating their vertices into lot space.
 const w=(Math.abs(c)*t.plotWidth+Math.abs(s)*t.plotHeight)/2;
 const h=(Math.abs(s)*t.plotWidth+Math.abs(c)*t.plotHeight)/2;
 const local=fp.filter(f=>!(f.right<l.x-w||f.left>l.x+w||f.bottom<l.y-h||f.top>l.y+h)).map(f=>{const points=f.points.map(([x,y])=>[(x-l.x)*c+(y-l.y)*s,-(x-l.x)*s+(y-l.y)*c]);return {...f,points,left:Math.min(...points.map(p=>p[0])),right:Math.max(...points.map(p=>p[0])),top:Math.min(...points.map(p=>p[1])),bottom:Math.max(...points.map(p=>p[1]))};});
 return plotTouchesRoad(-t.plotWidth/2,-t.plotHeight/2,t.plotWidth,t.plotHeight,local);
}
export function lotsOverlap(a,b){
 const p=lotCorners(a),q=lotCorners(b);
 for(const angle of [a.angle,a.angle+Math.PI/2,b.angle,b.angle+Math.PI/2]){
  const x=Math.cos(angle),y=Math.sin(angle),u=p.map(v=>v[0]*x+v[1]*y),v=q.map(v=>v[0]*x+v[1]*y);
  if(Math.max(...u)<=Math.min(...v)+1e-7||Math.max(...v)<=Math.min(...u)+1e-7)return false;
 }return true;
}
export function lotRect(l){
 const t=CATALOG[l.key],turn=Math.round(l.angle/(Math.PI/2));
 if(Math.abs(l.angle-turn*Math.PI/2)>1e-7){const p=lotCorners(l),x=Math.min(...p.map(v=>v[0])),y=Math.min(...p.map(v=>v[1]));return {x,y,width:Math.max(...p.map(v=>v[0]))-x,height:Math.max(...p.map(v=>v[1]))-y,centerX:l.x,centerY:l.y,angle:l.angle};}
 const vertical=Math.abs(turn)%2===1,width=vertical?t.plotHeight:t.plotWidth,height=vertical?t.plotWidth:t.plotHeight;
 // Use the actual saved center. Rounding it would move the collision box
 // away from the model, and would invalidate existing offset frontages.
 return {x:l.x-width/2,y:l.y-height/2,width,height,centerX:l.x,centerY:l.y,angle:((turn%4+4)%4)*Math.PI/2};
}
function curbGates(l){
 if(!Number.isFinite(l.curbEntry)||!Number.isFinite(l.curbExit))return gates(l);
 const t=CATALOG[l.key],c=Math.cos(l.angle),s=Math.sin(l.angle);
 const at=u=>({x:l.x+c*u-s*t.plotHeight/2,y:l.y+s*u+c*t.plotHeight/2});
 return {entry:at(l.curbEntry),exit:at(l.curbExit)};
}
export function lotPortal(l){
 if(l.labGates)return {op:'addPortal',id:l.id,buildingId:l.id,x:l.labGates.entry.x,y:l.labGates.entry.y,access:{exit:l.labGates.exit,edge:l.edge,...(l.labGates.exitEdge!=null?{exitEdge:l.labGates.exitEdge}:{})}};
 const g=curbGates(l),d=l.frontageGap-l.portalGap,dx=-Math.sin(l.angle)*d,dy=Math.cos(l.angle)*d;
 const shift=p=>({x:p.x+dx,y:p.y+dy});
 const entry=shift(g.entry),model=gates(l);
 const physical={entry:shift(model.entry),exit:shift(model.exit),dx:Math.cos(l.angle),dy:Math.sin(l.angle)};
 return {op:'addPortal',id:l.id,buildingId:l.id,x:entry.x,y:entry.y,access:{exit:shift(g.exit),edge:l.edge,physical}};
}
export function roadEditLotError(before,after,geometry=null){
 if(!before.lots.length)return '';
 const ids=new Set(after.edges.map(e=>e.id)),fp=geometry??roadFootprints(after);
 for(const l of after.lots){
  if(!ids.has(l.edge)||(l.labGates?.exitEdge!=null&&!ids.has(l.labGates.exitEdge)))return 'ถนนนี้เชื่อมกับอาคารอยู่ · เว้นจุดเชื่อมหน้าอาคาร';
  const r=lotRect(l);
  if((after.roadLab||after.freeRoads)?lotRoadOverlap(l,fp):plotTouchesRoad(r.x,r.y,r.width,r.height,fp))return 'ถนนทับพื้นที่อาคาร';
  // Only Road Lab reserves driveway buffers. In the main game the
  // host edge and actual lot footprint above are the collision limits.
  if(!after.roadLab)continue;
  const g=curbGates(l),n={x:-Math.sin(l.angle),y:Math.cos(l.angle)};
  for(const [key,p] of Object.entries(g)){
   const q=l.labGates?.[key]??{x:p.x+n.x*l.frontageGap,y:p.y+n.y*l.frontageGap};
   if(plotTouchesRoad(Math.min(p.x,q.x)-.30,Math.min(p.y,q.y)-.30,Math.abs(p.x-q.x)+.60,Math.abs(p.y-q.y)+.60,fp,key==='exit'?(l.labGates?.exitEdge??l.edge):l.edge))return 'ถนนทับทางเข้าออกอาคาร';
  }
 }
 return '';
}

// Rebind gates to the final frontage, including joins drawn in
// reverse. Leave .30 for the driveway and .04 beyond the painted trim.
export function rebindFrontages(lots,splits,nodes,extent=()=>2.26,runs=null,retained=null){
 const updated=[],ops=[];
 for(const lot of lots){
  const children=splits.get(lot.edge);
  const unchanged=retained?.has(lot.edge);
  if(!children||unchanged&&lot.curbEntry===undefined){updated.push(lot);continue;}
  const type=CATALOG[lot.key];
  if(runs){
   const options=children.map(e=>homeAccess(lot,type,e,nodes,runs.get(e.id),extent)).filter(Boolean);
   const cost=l=>Math.abs(l.curbEntry)+Math.abs(l.curbExit);
   const bound=options.sort((a,b)=>cost(a)-cost(b))[0];
   if(!bound)return {error:'ไม่มีช่วงถนนสำหรับทางเข้าออกอาคาร'};
   if(unchanged&&lot.curbEntry===bound.curbEntry&&lot.curbExit===bound.curbExit&&JSON.stringify(lot.labGates)===JSON.stringify(bound.labGates))updated.push(lot);
   else {updated.push(bound);ops.push(lotPortal(bound));}
   continue;
  }
  const half=type.plotWidth/2;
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

import {buildArcTable,projectPointOnCurve,evalCurve} from '../core/math-curves.js?v=r44.19';
import {halfRoad} from '../core/plots.js?v=r44.19';
// Straight, continuous frontage can cross a T node. Only the two curb
// connections need to be on the same usable lane, not the entire plot.
export function frontageRuns(edges,nodes){
 const runs=new Map(),byStart=new Map(),incident=new Map(),curvesAt=new Map();
 for(const edge of edges){
  const a=nodes.get(edge.startNodeId),b=nodes.get(edge.endNodeId);
  if((a.elevation||0)!==0||(b.elevation||0)!==0)continue;
  if(edge.controlPoints){
   for(const id of [a.id,b.id]){
    if(!curvesAt.has(id))curvesAt.set(id,[]);
    curvesAt.get(id).push(edge);
   }
   runs.set(edge.id,{diagonal:true,curved:true,curvesAt});continue;
  }
  if(a.x!==b.x&&a.y!==b.y){
   // A split changes edge IDs but the straight curb continues through the T.
   for(const id of [a.id,b.id]){
    if(!incident.has(id))incident.set(id,[]);
    incident.get(id).push(edge);
   }
   runs.set(edge.id,{diagonal:true,curved:false,incident});continue;
  }
  const axis=a.x===b.x?'y':'x',lo=Math.min(a[axis],b[axis]),hi=Math.max(a[axis],b[axis]);
  const key=axis+':'+a[axis==='x'?'y':'x']+':'+edge.roadType+':'+(edge.roadType==='oneway'?Math.sign(b[axis]-a[axis])+':':'');
  const run={lo,hi,axis,start:lo,end:hi,key};
  runs.set(edge.id,run);byStart.set(key+lo,run);
 }
 const ordered=[...runs.values()].filter(r=>!r.diagonal).sort((a,b)=>a.lo-b.lo);
 for(const r of ordered){
  const next=byStart.get(r.key+r.hi);
  if(next){next.start=r.start;r.next=next;}
 }
 for(const r of ordered.reverse())if(r.next)r.end=r.next.end;
 return runs;
}
// Follow the original tangent only as far as the lot extends past this edge.
// Connected node IDs exclude parallel roads and gaps, including after demolition.
function covers(run,nodes,edge,node,ux,uy,required){
 if(required<=1e-7)return true;
 const fromStart=node.id===edge.startNodeId;
 let current=node;
 while(true){
  let next;
  for(const e of run.incident?.get(current.id)??[]){
   if(e.roadType!==edge.roadType)continue;
   const forward=e.startNodeId===current.id;
   if(e.roadType==='oneway'&&forward===fromStart)continue;
   const n=nodes.get(forward?e.endNodeId:e.startNodeId);
   const dx=n.x-current.x,dy=n.y-current.y;
   if(dx*ux+dy*uy>1e-7&&Math.abs(dx*uy-dy*ux)<1e-7){next=n;break;}
  }
  if(!next)return false;
  if((next.x-node.x)*ux+(next.y-node.y)*uy>=required-1e-7)return true;
  current=next;
 }
}
// A junction can split a curved frontage between the painted openings.
// Only use a tangent-continuous neighbour on the same side of the street.
// Store the physical curb positions; lane binding moves the merge clear of the stop line.
function splitCurve(lot,t,e,nodes,run,extent,c,entry,exit){
 const ux=Math.cos(lot.angle),uy=Math.sin(lot.angle),r=halfRoad(e.roadType)+.35;
 function project(curve,u){
  const x=lot.x+ux*u-uy*t.plotHeight/2,y=lot.y+uy*u+ux*t.plotHeight/2;
  const p=projectPointOnCurve(curve,x,y,96),side=Math.sign((x-p.x)*p.dy-(y-p.y)*p.dx);
  if(!side||Math.abs(p.dist-r)>1.2||side*(p.dx*ux+p.dy*uy)<.9)return null;
  if(side<0&&e.roadType==='oneway')return null;
  // Projection clamped beyond a piece's endpoint is not on its curb.
  if(Math.abs((x-p.x)*p.dx+(y-p.y)*p.dy)>.04)return null;
  return {s:p.s,side,point:{x:p.x+p.dy*side*r,y:p.y-p.dx*side*r}};
 }
 const g=project(c,entry);
 if(!g)return null;
 const forward=g.side>0,node=forward?e.endNodeId:e.startNodeId;
 const incoming=evalCurve(c,forward?c.length:0,{});
 const usable=(road,len)=>len-extent(road.startNodeId,road)-extent(road.endNodeId,road);
 if(usable(e,c.length)<2.2)return null;
 for(const other of run.curvesAt.get(node)||[]){
  if(other.id===e.id||other.roadType!==e.roadType||
    (forward?other.startNodeId:other.endNodeId)!==node)continue;
  const a=nodes.get(other.startNodeId),b=nodes.get(other.endNodeId),cp=other.controlPoints;
  const next=buildArcTable(a.x,a.y,cp.c1x,cp.c1y,cp.c2x,cp.c2y,b.x,b.y,64);
  if(usable(other,next.length)<2.2)continue;
  const outgoing=evalCurve(next,forward?0:next.length,{});
  if(incoming.dx*outgoing.dx+incoming.dy*outgoing.dy<.9999)continue;
  const h=project(next,exit);
  if(!h||h.side!==g.side)continue;
  const before=forward?c.length-g.s:g.s,after=forward?h.s:next.length-h.s;
  if(before+after<1||before+after>t.plotWidth+1)continue;
  if(extent(node,e)-before>4||extent(node,other)-after>4)continue;
  return {...lot,edge:e.id,curbEntry:entry,curbExit:exit,
    labGates:{entry:g.point,exit:h.point,exitEdge:other.id}};
 }
 return null;
}
export function homeAccess(lot,t,e,nodes,run,extent){
 const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);if(!run)return null;
 if((a.elevation||0)!==0||(b.elevation||0)!==0)return null;
 // Only the left curb of a forward-only road has a usable traffic lane.
 if(e.roadType==='oneway'&&!run.curved&&Math.cos(lot.angle)*(b.x-a.x)+Math.sin(lot.angle)*(b.y-a.y)<=0)return null;
 if(run.curved){
  const cp=e.controlPoints,c=buildArcTable(a.x,a.y,cp.c1x,cp.c1y,cp.c2x,cp.c2y,b.x,b.y,64),ux=Math.cos(lot.angle),uy=Math.sin(lot.angle),nx=-uy,ny=ux,half=t.plotWidth/2;
  const entry=t.frontageEntranceU-half,exit=t.frontageExitU-half;
  const gate=u=>{const x=lot.x+ux*u+nx*t.plotHeight/2,y=lot.y+uy*u+ny*t.plotHeight/2,p=projectPointOnCurve(c,x,y,96);const side=Math.sign((x-p.x)*p.dy-(y-p.y)*p.dx),r=halfRoad(e.roadType)+.35;
   if(!side||p.s<extent(a.id,e)+.36||p.s>c.length-extent(b.id,e)-.36||Math.abs(p.dist-r)>1.2)return null;
   return {s:p.s,side,x:p.x+p.dy*side*r,y:p.y-p.dx*side*r};};
  const g=gate(entry),h=gate(exit);
  if(!g||!h||g.side!==h.side||Math.abs(g.s-h.s)<1||e.roadType==='oneway'&&g.side<0)
   return lot.labGates&&run.curvesAt?splitCurve(lot,t,e,nodes,run,extent,c,entry,exit):null;
  return {...lot,edge:e.id,curbEntry:entry,curbExit:exit,labGates:{entry:{x:g.x,y:g.y},exit:{x:h.x,y:h.y}}};
 }
 if(run.diagonal){const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len,center=(lot.x-a.x)*ux+(lot.y-a.y)*uy,half=t.plotWidth/2;
  if(!covers(run,nodes,e,a,-ux,-uy,half-center)||!covers(run,nodes,e,b,ux,uy,center+half-len))return null;
  const sign=Math.cos(lot.angle)*ux+Math.sin(lot.angle)*uy>0?1:-1,low=extent(a.id,e)+.36,high=len-extent(b.id,e)-.36;
  let lo=sign>0?low-center:center-high,hi=sign>0?high-center:center-low;
  // A neighbouring child can host both gates when the centre sits on
  // the shorter side of the split. Keep them on this building's frontage.
  if(center<0||center>len){lo=Math.max(lo,-half);hi=Math.min(hi,half);}
  if(hi-lo<1)return null;
  const u=Math.max(lo,Math.min(hi-1,t.frontageEntranceU-half)),v=Math.min(hi,Math.max(u+1,t.frontageExitU-half));return {...lot,edge:e.id,curbEntry:u,curbExit:v,labGates:undefined};
 }
 const axis=run.axis;
 const center=lot[axis],half=t.plotWidth/2;
 if(center-half<run.start||center+half>run.end)return null;
 const sign=Math.round(axis==='x'?Math.cos(lot.angle):Math.sin(lot.angle));
 const inset=id=>extent(id,e)+.36;
 const low=run.lo+inset(a[axis]<b[axis]?a.id:b.id);
 const high=run.hi-inset(a[axis]<b[axis]?b.id:a.id);
 let lo=sign>0?low-center:center-high,hi=sign>0?high-center:center-low;
 if(center<run.lo||center>run.hi){lo=Math.max(lo,-half);hi=Math.min(hi,half);}
 if(hi-lo<1)return null;
 const entry=t.frontageEntranceU-half,exit=t.frontageExitU-half;
 const u=Math.max(lo,Math.min(hi-1,entry)),v=Math.min(hi,Math.max(u+1,exit));
 return {...lot,edge:e.id,curbEntry:u,curbExit:v};
}
